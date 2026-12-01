import {POLL_OPTIONS} from './poll.js';

const endpoint = 'https://api.resend.com/emails';
const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', dateStyle: 'medium', timeStyle: 'short'
});

function buildMessage(job) {
  const note = job.payload;
  if (job.kind === 'feedback') {
    const kind = note.type === 'bug' ? 'Жалоба / ошибка' : 'Идея';
    return {
      subject: 'SVTD · ' + kind,
      text: [
        note.title, '', note.body, '',
        'Получено ' + dateFormat.format(note.createdAt) + ' МСК',
        'Номер сообщения: ' + note.id
      ].join('\n')
    };
  }
  if (job.kind !== 'weekly') throw new TypeError('Unknown mail type');
  const count = (id) => note.totals[id] || 0;
  const max = Math.max(0, ...POLL_OPTIONS.map(({id}) => count(id)));
  const leaders = POLL_OPTIONS.filter(({id}) => max > 0 && count(id) === max).map(({label}) => label);
  const outcome = leaders.length > 1 ? 'Ничья: ' + leaders.join(', ') : leaders[0] || 'За эту неделю голосов нет.';
  return {
    subject: 'SVTD · Итоги голосования за неделю с ' + note.weekId,
    text: [
      'Какое обновление вы хотите увидеть следующим?',
      'Голосование закрыто ' + dateFormat.format(note.endsAt) + ' МСК.',
      'Всего голосов: ' + note.total, '',
      ...POLL_OPTIONS.map(({id,label}) => label + ' — ' + count(id)), '', outcome
    ].join('\n')
  };
}

export function mailConfigured(env) {
  return [env.MAIL_API_KEY, env.MAIL_FROM, env.ADMIN_EMAIL].every(value => typeof value === 'string' && value.trim());
}

export async function sendMail(env, job, fetcher = fetch) {
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + env.MAIL_API_KEY,
      'content-type': 'application/json',
      'idempotency-key': 'svtd/' + job.key
    },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({from: env.MAIL_FROM, to: [env.ADMIN_EMAIL], ...buildMessage(job)})
  });
  if (response.ok) return 'sent';
  // Retry transport and provider throttling with the same provider idempotency key.
  if ([401, 403, 408, 409, 425, 429].includes(response.status) || response.status >= 500) return 'retry';
  return 'failed';
}
