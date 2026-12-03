const enrollmentPublicKey = Object.freeze({
  kty:'EC', crv:'P-256',
  x:'0ckgGgzxzzLMXRohlJzlUnpbdvxBhIPF27TLMUworrA',
  y:'1gMu6c-ShDMc3zMxzf8uzJFSRBZ_-IA2lhAH-omUHHg'
});

const purpose = 'svtd:trade-enrollment:1';
const algorithm = {name:'ECDSA', hash:'SHA-256'};
const curve = {name:'ECDSA', namedCurve:'P-256'};
const identity = /^[A-Za-z0-9_-]{1,128}$/;
const unitKey = /^[a-z0-9_-]{1,64}$/;
const rawSignature = /^[A-Za-z0-9_-]{85}[AQgw]$/;
const maxFutureMs = 90_000;
const encoder = new TextEncoder();
let verifiedKey;

function safeKey(value, pattern) {
  return typeof value === 'string' && pattern.test(value) &&
    value !== 'prototype' && !Object.hasOwn(Object.prototype, value);
}

function tradeAdminMessage(uid, body, expiresAt) {
  if (!safeKey(uid, identity) || !Number.isSafeInteger(expiresAt) || expiresAt <= 0) return null;
  if (body?.action === 'enrollmentQueue') return JSON.stringify([purpose, uid, body.action, expiresAt]);

  if (body?.action !== 'enrollmentDecide' || !safeKey(body.id, identity) ||
      !Number.isSafeInteger(body.version) || body.version < 1 ||
      (body.decision !== 'approve' && body.decision !== 'decline')) return null;
  const units = body.decision === 'approve' ? body.units : [];
  if (!Array.isArray(units) || units.length > 64 || (body.decision === 'approve' && !units.length) ||
      !units.every(unit => safeKey(unit, unitKey)) || new Set(units).size !== units.length) return null;
  return JSON.stringify([purpose, uid, body.action, body.id, body.version, body.decision, [...units].sort(), expiresAt]);
}

async function verifyTradeAdminProof(proof, uid, body, now = Date.now(), publicKey = enrollmentPublicKey) {
  const {expiresAt, signature} = proof || {};
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(expiresAt) || expiresAt <= now ||
      expiresAt - now > maxFutureMs || typeof signature !== 'string' || !rawSignature.test(signature)) return false;
  const message = tradeAdminMessage(uid, body, expiresAt);
  if (message === null) return false;

  try {
    const importKey = () => crypto.subtle.importKey('jwk', publicKey, curve, false, ['verify']);
    const key = await (publicKey === enrollmentPublicKey ? (verifiedKey ??= importKey()) : importKey());
    const bytes = Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
    return await crypto.subtle.verify(algorithm, key, bytes, encoder.encode(message));
  } catch {
    return false;
  }
}

export {tradeAdminMessage, verifyTradeAdminProof};
