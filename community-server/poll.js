export const POLL_OPTIONS = [
  {id: 'legacy-verity', label: 'Переработка старых Верити'},
  {id: 'new-modes', label: 'Новые режимы'},
  {id: 'winter-event', label: 'Зимний ивент'},
  {id: 'trading', label: 'Улучшение торговли'},
  {id: 'new-bosses', label: 'Новые боссы'}
];

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const moscowOffset = 3 * hour;

export function weekAt(now) {
  const local = new Date(now + moscowOffset);
  local.setUTCHours(0, 0, 0, 0);
  local.setUTCDate(local.getUTCDate() - (local.getUTCDay() + 6) % 7);
  return {weekId: local.toISOString().slice(0, 10), endsAt: local.getTime() + 7 * day - moscowOffset};
}
