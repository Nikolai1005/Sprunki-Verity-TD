import {TradeError} from './direct-trade-model.mjs';

const ENROLLMENT_ACTIONS = new Set(['enrollmentMine', 'enrollmentSubmit', 'enrollmentQueue', 'enrollmentDecide']);
const STARTERS = ['verity', 'lovity'];
const MAX_UNITS = 64;
const MAX_PENDING = 128;
const KEEP_DECISIONS_MS = 30 * 24 * 60 * 60_000;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const UNIT_ID = /^[a-z0-9_-]{1,64}$/;
const GAME_NICK = /^[0-9A-Za-zА-Яа-яЁё_-]{3,14}$/u;

function safeKey(value, pattern) {
  return typeof value === 'string' && pattern.test(value) &&
    !Object.hasOwn(Object.prototype, value) && value !== 'prototype';
}

function own(map, key) {
  return map && Object.hasOwn(map, key) ? map[key] : undefined;
}

function isEnrollmentAction(action) {
  return ENROLLMENT_ACTIONS.has(action);
}

function project(request, administrator = false) {
  if (!request) return null;
  const {id, uid, name, units, version, status, createdAt, updatedAt, approvedUnits} = request;
  return {
    id, name, version, status, createdAt, updatedAt, units:[...units],
    ...(approvedUnits ? {approvedUnits:[...approvedUnits]} : {}),
    ...(administrator ? {uid} : {})
  };
}

function limitsFor(state, allowedUnits) {
  const blocked = [...new Set([...STARTERS, ...(state.blocked || [])])];
  const allowed = allowedUnits === null ? null : [...new Set(allowedUnits)].filter(unit =>
    safeKey(unit, UNIT_ID) && !blocked.includes(unit)).sort();
  return {maxUnits:MAX_UNITS, blocked, allowed};
}

function pickUnits(units, limits) {
  if (!Array.isArray(units) || !units.length || units.length > limits.maxUnits ||
      !units.every(unit => safeKey(unit, UNIT_ID)) || new Set(units).size !== units.length) {
    throw new TradeError(400, 'Выбери разных Верити из своей коллекции.');
  }
  if (units.some(unit => limits.blocked.includes(unit) || (limits.allowed && !limits.allowed.includes(unit)))) {
    throw new TradeError(409, 'В списке есть Верити, которых нельзя зарегистрировать для обмена.');
  }
  return [...units].sort();
}

function asPlayer(state, uid, limits) {
  return {enrolled:Boolean(own(state.profiles, uid)), request:project(own(state.enrollments, uid)), limits};
}

function pruneDecisions(requests, now) {
  for (const [uid, request] of Object.entries(requests)) {
    if (request.status !== 'pending' && now - request.updatedAt >= KEEP_DECISIONS_MS) delete requests[uid];
  }
}

function submit(state, uid, command, now, limits) {
  if (own(state.profiles, uid)) throw new TradeError(409, 'Этот аккаунт уже подключён к обменам.');
  const name = typeof command.name === 'string' ? command.name.trim() : '';
  if (!GAME_NICK.test(name)) throw new TradeError(400, 'Укажи свой игровой ник.');
  const units = pickUnits(command.units, limits);
  const previous = own(state.enrollments, uid);
  const pending = previous?.status === 'pending';
  if (pending && previous.name === name && JSON.stringify(previous.units) === JSON.stringify(units)) {
    return asPlayer(state, uid, limits);
  }
  state.enrollments ??= {};
  if (!pending && queued(state).length >= MAX_PENDING) {
    throw new TradeError(429, 'Очередь заявок заполнена. Попробуй позже.');
  }
  pruneDecisions(state.enrollments, now);
  state.enrollments[uid] = {
    id:pending ? previous.id : crypto.randomUUID(), uid, name, units,
    version:pending ? previous.version + 1 : 1, status:'pending',
    createdAt:pending ? previous.createdAt : now, updatedAt:now
  };
  return asPlayer(state, uid, limits);
}

function decide(state, reviewerUid, command, now, limits) {
  if (!safeKey(command.id, ID) || !Number.isSafeInteger(command.version) || command.version < 1 ||
      (command.decision !== 'approve' && command.decision !== 'decline')) {
    throw new TradeError(400, 'Не удалось прочитать решение по заявке.');
  }
  const request = Object.values(state.enrollments || {}).find(item => item.id === command.id);
  if (!request) throw new TradeError(404, 'Заявка не найдена.');
  if (request.status !== 'pending' || request.version !== command.version) {
    throw new TradeError(409, 'Заявка изменилась. Открой её заново перед проверкой.');
  }

  const reviewed = {...request, updatedAt:now, reviewedBy:reviewerUid};
  if (command.decision === 'approve') {
    if (request.uid === reviewerUid) throw new TradeError(403, 'Свою заявку должен проверить другой администратор.');
    if (own(state.profiles, request.uid) || Object.values(state.trades || {}).some(trade =>
      (trade.from === request.uid || trade.to === request.uid) &&
      (trade.status === 'countdown' || (trade.status === 'open' && now < trade.expiresAt)))) {
      throw new TradeError(409, 'Этот аккаунт уже подключён к обменам.');
    }
    if (limits.allowed === null) throw new TradeError(503, 'Список доступных для регистрации Верити ещё не настроен.');
    const approvedUnits = pickUnits(command.units, limits);
    if (approvedUnits.some(unit => !request.units.includes(unit))) {
      throw new TradeError(400, 'Подтверждать можно только Верити из этой заявки.');
    }
    state.profiles ??= {};
    state.profiles[request.uid] = {
      name:request.name, owned:Object.fromEntries(approvedUnits.map(unit => [unit, 1])),
      registered:[...approvedUnits], revision:0, changes:[]
    };
    reviewed.status = 'approved';
    reviewed.approvedUnits = approvedUnits;
  } else {
    reviewed.status = 'declined';
  }
  state.enrollments[request.uid] = reviewed;
  return {request:project(reviewed, true)};
}

function queued(state) {
  return Object.values(state.enrollments || {}).filter(request =>
    request.status === 'pending' && !own(state.profiles, request.uid));
}

function applyEnrollment(state, uid, command, now, isAdmin, allowedUnits = null) {
  if (!safeKey(uid, ID)) throw new TradeError(401, 'Войди в онлайн-аккаунт.');
  const action = command?.action;
  if (!isEnrollmentAction(action)) throw new TradeError(400, 'Неизвестное действие с заявкой.');
  if ((action === 'enrollmentQueue' || action === 'enrollmentDecide') && isAdmin !== true) {
    throw new TradeError(403, 'Заявки проверяет администратор игры.');
  }
  const limits = limitsFor(state, allowedUnits);
  if (action === 'enrollmentMine') return asPlayer(state, uid, limits);
  if (action === 'enrollmentSubmit') return submit(state, uid, command, now, limits);
  if (action === 'enrollmentDecide') return decide(state, uid, command, now, limits);

  const requests = queued(state);
  return {requests:requests.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    .map(request => project(request, true))};
}

export {applyEnrollment, isEnrollmentAction};
