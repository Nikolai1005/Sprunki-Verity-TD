const jwkEndpoint = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const rsa = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'};
const base64url = /^[A-Za-z0-9_-]+$/;
const keyId = /^[A-Za-z0-9_-]{1,128}$/;
const clockSkew = 30;
const keyCaches = new WeakMap();

function decode(segment) {
  const encoded = segment.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
}

function parsePart(segment) {
  return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(decode(segment)));
}

function validClaims(claims, projectId, now) {
  if (
    claims?.aud !== projectId || claims.iss !== 'https://securetoken.google.com/' + projectId ||
    typeof claims.sub !== 'string' || !claims.sub.trim() || claims.sub.length > 128
  ) return false;

  const {exp, iat, auth_time: authTime} = claims;
  const seconds = Math.floor(now / 1000);
  return [exp, iat, authTime].every(time => Number.isSafeInteger(time) && time >= 0) &&
    exp > seconds && iat < exp && iat <= seconds + clockSkew && authTime <= iat + clockSkew;
}

async function fetchKeys(cache, fetcher, now) {
  if (cache.pending) return cache.pending;
  cache.pending = (async () => {
    try {
      const response = await fetcher(jwkEndpoint, {signal: AbortSignal.timeout(6000)});
      if (!response.ok) throw new Error('Public key request failed');
      const {keys} = await response.json();
      if (!Array.isArray(keys) || keys.length > 32) throw new Error('Unexpected public key set');

      const usable = new Map();
      for (const key of keys) {
        if (key?.kty !== 'RSA' || !keyId.test(key.kid ?? '') || key.alg && key.alg !== 'RS256' ||
          key.use && key.use !== 'sig' || typeof key.n !== 'string' || typeof key.e !== 'string' ||
          !base64url.test(key.n) || key.n.length < 342 || key.n.length > 700 ||
          !base64url.test(key.e) || key.e.length > 12) continue;
        usable.set(key.kid, {jwk: key});
      }
      if (!usable.size) throw new Error('No usable public keys');

      const header = response.headers.get('cache-control') || '';
      const maxAge = header.match(/(?:^|[,\s])max-age=(\d+)/i);
      const age = Math.max(0, Number(response.headers.get('age')) || 0);
      cache.keys = usable;
      cache.expires = now + Math.max(0, Math.min(Number(maxAge?.[1] ?? 300) - age, 86400)) * 1000;
      cache.retryAfter = 0;
    } catch (error) {
      cache.retryAfter = now + 10_000;
      throw new Error('Firebase public keys unavailable', {cause: error});
    }
  })();
  try {
    await cache.pending;
  } finally {
    cache.pending = null;
  }
}

async function publicKey(kid, fetcher, now) {
  let cache = keyCaches.get(fetcher);
  if (!cache) {
    cache = {keys: new Map(), expires: 0, pending: null, retryAfter: 0, nextMissRefresh: 0};
    keyCaches.set(fetcher, cache);
  }
  if (cache.expires <= now) {
    if (cache.retryAfter > now) throw new Error('Firebase public keys unavailable');
    await fetchKeys(cache, fetcher, now);
  } else if (!cache.keys.has(kid)) {
    if (cache.pending) await cache.pending;
    else if (cache.nextMissRefresh <= now && cache.retryAfter <= now) {
      cache.nextMissRefresh = now + 60_000;
      await fetchKeys(cache, fetcher, now);
    }
  }
  const entry = cache.keys.get(kid);
  if (!entry) return null;
  entry.imported ??= crypto.subtle.importKey('jwk', entry.jwk, rsa, false, ['verify']);
  return entry.imported;
}

export async function verifyFirebaseToken(token, projectId, {fetcher = fetch, now = Date.now()} = {}) {
  if (typeof projectId !== 'string' || !projectId.trim()) throw new Error('Firebase project is missing');
  if (typeof token !== 'string' || token.length > 8192) return null;

  const segments = token.split('.');
  if (segments.length !== 3 || !segments.every(part => base64url.test(part) && part.length % 4 !== 1)) return null;
  const [encodedHeader, encodedClaims, encodedSignature] = segments;
  let header, claims, signature;
  try {
    header = parsePart(encodedHeader);
    claims = parsePart(encodedClaims);
    signature = decode(encodedSignature);
  } catch {
    return null;
  }
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !keyId.test(header.kid) ||
    !validClaims(claims, projectId, now)) return null;

  const key = await publicKey(header.kid, fetcher, now);
  if (!key) return null;
  const signingInput = new TextEncoder().encode(encodedHeader + '.' + encodedClaims);
  const valid = await crypto.subtle.verify(rsa, key, signature, signingInput);
  return valid ? {uid: claims.sub} : null;
}

export async function isGameAdmin(token, uid, databaseUrl, fetcher = fetch) {
  if (typeof databaseUrl !== 'string' || !databaseUrl) throw new Error('Game role provider is missing');
  const url = new URL(databaseUrl);
  const firebaseHost = /\.(firebaseio\.com|firebasedatabase\.app)$/i;
  if (url.protocol !== 'https:' || !firebaseHost.test(url.hostname) || url.port || url.username ||
      url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Invalid game role provider');
  }
  // Existing game mail already checks this field with the signed-in user's ID token.
  url.pathname = '/admins/' + encodeURIComponent(uid) + '.json';
  url.searchParams.set('auth', token);
  const result = await fetcher(url.href, {redirect:'error', signal:AbortSignal.timeout(6000)});
  if (result.status === 401 || result.status === 403) return false;
  if (!result.ok) throw new Error('Game admin role unavailable');
  return await result.json() === true;
}
