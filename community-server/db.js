import {POLL_OPTIONS, weekAt} from './poll.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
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
  // otherwise finish after the deadline and disagree with the closed result.
  const row = await db.prepare(`
    INSERT INTO community_votes (week_id, uid_hash, option_id)
    SELECT ?, ?, ?
    WHERE ${databaseTime} < ?
      AND NOT EXISTS (SELECT 1 FROM community_inbox WHERE entry_key = ?)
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
    INSERT INTO community_inbox (entry_key, kind, uid_hash, fingerprint, payload, created_at)
    SELECT ?, 'feedback', ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM community_inbox
           WHERE kind = 'feedback' AND uid_hash = ? AND created_at > ?) < ?
      AND (SELECT COUNT(*) FROM community_inbox
           WHERE kind = 'feedback' AND created_at > ?) < ?
    ON CONFLICT (entry_key) DO NOTHING
    RETURNING entry_key
  `).bind(key, uidHash, fingerprint, payload, now,
    uidHash, cutoff, ACCOUNT_LIMIT, cutoff, GLOBAL_LIMIT).first();
  if (inserted) return {ok: true, id, status: 'received'};

  const previous = await db.prepare('SELECT fingerprint FROM community_inbox WHERE entry_key = ?').bind(key).first();
  if (previous?.fingerprint === fingerprint) return {ok: true, id, status: 'received'};
  if (previous) return {ok: false, status: 409, error: 'id_conflict',
    message: 'Эта запись уже принята. Для другого сообщения создай новый черновик.'};
  return {ok: false, status: 429, error: 'feedback_limit',
    message: 'Лимит сообщений за час исчерпан. Попробуй позже.'};
}

export async function queueWeekly(db, week, now) {
  // Freeze one aggregate for the closed week, even when nobody voted.
  const options = OPTION_IDS.map(() => '(?)').join(', ');
  const row = await db.prepare(`
    WITH options(id) AS (VALUES ${options}),
    totals AS (
      SELECT options.id, COUNT(v.uid_hash) AS count
      FROM options
      LEFT JOIN community_votes AS v ON v.week_id = ? AND v.option_id = options.id
      GROUP BY options.id
    )
    INSERT INTO community_inbox (entry_key, kind, payload, created_at)
    SELECT ?, 'weekly', json_object(
      'weekId', ?, 'endsAt', ?,
      'total', (SELECT SUM(count) FROM totals),
      'totals', json((SELECT json_group_object(id, count) FROM totals))
    ), ?
    WHERE ${databaseTime} >= ?
    ON CONFLICT (entry_key) DO NOTHING
    RETURNING entry_key
  `).bind(...OPTION_IDS, week.weekId, 'weekly/' + week.weekId, week.weekId, week.endsAt,
    now, week.endsAt).first();
  return {queued: Boolean(row)};
}

export async function listInbox(db, {before = null, limit = 20} = {}) {
  const size = Number.isSafeInteger(limit) ? Math.min(50, Math.max(1, limit)) : 20;
  const cursor = Number.isSafeInteger(before) && before > 0 ? before : null;
  const select = 'SELECT id, kind, created_at AS createdAt, payload FROM community_inbox';
  const page = cursor === null
    ? db.prepare(select + ' ORDER BY id DESC LIMIT ?').bind(size + 1)
    : db.prepare(select + ' WHERE id < ? ORDER BY id DESC LIMIT ?').bind(cursor, size + 1);
  const {results} = await page.all();
  const entries = results.slice(0, size).map(entry => ({...entry, payload: JSON.parse(entry.payload)}));
  return {entries, nextBefore: results.length > size ? entries.at(-1).id : null};
}

export async function prune(db, now) {
  // Retain weekly aggregates for history without keeping individual old ballots
  // or user-written feedback indefinitely.
  await db.batch([
    db.prepare(`
      DELETE FROM community_inbox WHERE id IN (
        SELECT id FROM community_inbox WHERE kind = 'feedback' AND created_at < ?
        ORDER BY created_at LIMIT 100
      )
    `).bind(now - 30 * DAY),
    db.prepare(`
      DELETE FROM community_votes WHERE (week_id, uid_hash) IN (
        SELECT week_id, uid_hash FROM community_votes WHERE week_id < ? ORDER BY week_id LIMIT 100
      )
    `).bind(weekAt(now - 90 * DAY).weekId)
  ]);
}
