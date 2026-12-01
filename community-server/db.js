import {POLL_OPTIONS, weekAt} from './poll.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SEND_WINDOW = 23 * HOUR;
const LEASE_TIME = 5 * MINUTE;
const ACCOUNT_LIMIT = 3;
const GLOBAL_LIMIT = 50;
const OPTION_IDS = POLL_OPTIONS.map(({id}) => id);
const databaseTime = "(unixepoch('now') * 1000)";

export async function pollSnapshot(db, week, uidHash) {
  const {results} = await db.prepare(`
    SELECT option_id, COUNT(*) AS count, MAX(uid_hash = ?) AS own_vote
    FROM community_votes
    WHERE week_id = ?
    GROUP BY option_id
  `).bind(uidHash, week.weekId).all();
  const totals = Object.fromEntries(OPTION_IDS.map(id => [id, 0]));
  let vote = null;
  let total = 0;
  for (const row of results) {
    if (!Object.hasOwn(totals, row.option_id)) continue;
    totals[row.option_id] = row.count;
    total += row.count;
    if (row.own_vote) vote = row.option_id;
  }
  return {weekId: week.weekId, endsAt: week.endsAt, vote, total, totals};
}

export async function saveVote(db, week, uidHash, optionId) {
  // Use database time in the same write as the ballot. An earlier request can
  // otherwise finish after the deadline and disagree with the mailed result.
  const row = await db.prepare(`
    INSERT INTO community_votes (week_id, uid_hash, option_id)
    SELECT ?, ?, ?
    WHERE ${databaseTime} < ?
      AND NOT EXISTS (SELECT 1 FROM community_mail WHERE mail_key = ?)
    ON CONFLICT (week_id, uid_hash) DO UPDATE SET option_id = excluded.option_id
    RETURNING option_id
  `).bind(week.weekId, uidHash, optionId, week.endsAt, 'weekly/' + week.weekId).first();
  return row ? pollSnapshot(db, week, uidHash) : null;
}

async function feedbackFingerprint(type, title, body) {
  const bytes = new TextEncoder().encode(JSON.stringify([type, title, body]));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function queueFeedback(db, {uidHash, id, type, title, body, now}) {
  const key = 'feedback/' + uidHash + '/' + id;
  const fingerprint = await feedbackFingerprint(type, title, body);
  const payload = JSON.stringify({id, type, title, body, createdAt: now});
  const cutoff = now - HOUR;
  const inserted = await db.prepare(`
    INSERT INTO community_mail (mail_key, kind, uid_hash, fingerprint, payload, created_at, next_at, expires_at)
    SELECT ?, 'feedback', ?, ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM community_mail
           WHERE kind = 'feedback' AND uid_hash = ? AND created_at > ?) < ?
      AND (SELECT COUNT(*) FROM community_mail
           WHERE kind = 'feedback' AND created_at > ?) < ?
    ON CONFLICT (mail_key) DO NOTHING
    RETURNING mail_key
  `).bind(key, uidHash, fingerprint, payload, now, now, now + SEND_WINDOW,
    uidHash, cutoff, ACCOUNT_LIMIT, cutoff, GLOBAL_LIMIT).first();
  if (inserted) return {ok: true, id, status: 'queued'};

  const previous = await db.prepare('SELECT fingerprint FROM community_mail WHERE mail_key = ?').bind(key).first();
  if (previous?.fingerprint === fingerprint) return {ok: true, id, status: 'queued'};
  if (previous) return {ok: false, status: 409, error: 'id_conflict',
    message: 'Эта запись уже принята. Для другого сообщения создай новый черновик.'};
  return {ok: false, status: 429, error: 'feedback_limit',
    message: 'Лимит сообщений за час исчерпан. Попробуй позже.'};
}

export async function queueWeekly(db, week, now) {
  // Freeze the complete result and its delivery receipt in one transaction.
  // Empty elections still generate a single email with zero votes.
  const options = OPTION_IDS.map(() => '(?)').join(', ');
  const row = await db.prepare(`
    WITH options(id) AS (VALUES ${options}),
    totals AS (
      SELECT options.id, COUNT(v.uid_hash) AS count
      FROM options
      LEFT JOIN community_votes AS v ON v.week_id = ? AND v.option_id = options.id
      GROUP BY options.id
    )
    INSERT INTO community_mail (mail_key, kind, payload, created_at, next_at, expires_at)
    SELECT ?, 'weekly', json_object(
      'weekId', ?, 'endsAt', ?,
      'total', (SELECT SUM(count) FROM totals),
      'totals', json((SELECT json_group_object(id, count) FROM totals))
    ), ?, ?, ?
    WHERE ${databaseTime} >= ?
    ON CONFLICT (mail_key) DO NOTHING
    RETURNING mail_key
  `).bind(...OPTION_IDS, week.weekId, 'weekly/' + week.weekId, week.weekId, week.endsAt,
    now, now, now + SEND_WINDOW, week.endsAt).first();
  return {queued: Boolean(row)};
}

export async function takeMail(db, now, {limit = 10} = {}) {
  const lease = crypto.randomUUID();
  const {results} = await db.prepare(`
    UPDATE community_mail
    SET lease = ?, lease_until = ?, attempts = attempts + 1
    WHERE mail_key IN (
      SELECT mail_key FROM community_mail
      WHERE state = 'pending' AND next_at <= ? AND expires_at > ?
        AND (lease_until IS NULL OR lease_until <= ?)
      ORDER BY next_at, mail_key
      LIMIT ?
    )
    RETURNING mail_key AS key, lease, kind, payload, attempts AS attempt, expires_at AS expiresAt
  `).bind(lease, now + LEASE_TIME, now, now, now, Math.min(20, Math.max(0, limit))).all();
  return results.map(job => ({...job, payload: JSON.parse(job.payload)}));
}

export async function finishMail(db, job, now) {
  await db.prepare(`
    UPDATE community_mail
    SET state = 'sent', payload = NULL, lease = NULL, lease_until = NULL, finished_at = ?
    WHERE mail_key = ? AND lease = ? AND state = 'pending'
  `).bind(now, job.key, job.lease).run();
}

export async function retryMail(db, job, now, {permanent = false} = {}) {
  const delay = Math.min(HOUR, 2 ** Math.min(10, Math.max(0, job.attempt - 1)) * MINUTE);
  const nextAt = now + delay;
  const failed = permanent || nextAt >= job.expiresAt;
  await db.prepare(`
    UPDATE community_mail
    SET state = ?, lease = NULL, lease_until = NULL, next_at = ?, finished_at = ?
    WHERE mail_key = ? AND lease = ? AND state = 'pending'
  `).bind(failed ? 'failed' : 'pending', nextAt, failed ? now : null, job.key, job.lease).run();
}

export async function prune(db, now) {
  await db.batch([
    db.prepare(`
      UPDATE community_mail SET state = 'failed', lease = NULL, lease_until = NULL, finished_at = ?
      WHERE mail_key IN (
        SELECT mail_key FROM community_mail WHERE state = 'pending' AND expires_at <= ?
        AND (lease_until IS NULL OR lease_until <= ?) ORDER BY expires_at LIMIT 100
      )
    `).bind(now, now, now),
    db.prepare(`
      DELETE FROM community_mail WHERE mail_key IN (
        SELECT mail_key FROM community_mail WHERE kind = 'feedback' AND created_at < ? AND state != 'pending'
        ORDER BY created_at LIMIT 100
      )
    `).bind(now - 30 * DAY),
    db.prepare(`
      UPDATE community_mail SET payload = NULL WHERE mail_key IN (
        SELECT mail_key FROM community_mail WHERE kind = 'weekly' AND created_at < ?
          AND state = 'failed' AND payload IS NOT NULL ORDER BY created_at LIMIT 100
      )
    `).bind(now - 30 * DAY),
    db.prepare(`
      DELETE FROM community_votes WHERE (week_id, uid_hash) IN (
        SELECT week_id, uid_hash FROM community_votes WHERE week_id < ? ORDER BY week_id LIMIT 100
      )
    `).bind(weekAt(now - 90 * DAY).weekId)
  ]);
}
