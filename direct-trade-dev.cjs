'use strict';

const {createHash, randomBytes} = require('node:crypto');
const {mkdirSync, mkdtempSync, realpathSync, rmSync} = require('node:fs');
const {readFile} = require('node:fs/promises');
const {createServer} = require('node:http');
const {tmpdir} = require('node:os');
const {extname, join} = require('node:path');
const {tradePath, openTradeStore, createTradeHandler} = require('./direct-trade-server.cjs');
const {progressPath, openProgressStore, createProgressHandler} = require('./cloud-progress-server.cjs');

const fixtures = {
  alice: {name: 'Алиса', owned: {verity: 1, lovity: 1, sadity: 1, galaxity: 1}},
  bob: {name: 'Боб', owned: {verity: 1, lovity: 1, falsity: 1, moggity: 1}}
};
const applicant = {name:'Чарли', owned:{cruelity:1, demonity:1}};
const players = Object.entries({...fixtures, charlie:applicant}).map(([uid, {name}]) => ({uid, name}));
const tokens = new Map(players.map(({uid}) => [uid, randomBytes(32).toString('base64url')]));
const previewDirectory = process.env.SVTD_PREVIEW_DB_DIR;
if (previewDirectory) mkdirSync(previewDirectory, {recursive: true, mode: 0o700});
const dataDir = previewDirectory ? realpathSync(previewDirectory) : mkdtempSync(join(tmpdir(), 'svtd-trade-preview-'));
const saveSlot = createHash('sha256').update(dataDir).digest('hex').slice(0, 16);
const store = openTradeStore(join(dataDir, 'trades.sqlite'), {profiles: fixtures, blocked: []});
const progressStore = openProgressStore(join(dataDir, 'progress.sqlite'));
const authenticate = token => [...tokens].find(([, candidate]) => candidate === token)?.[0] ?? null;
const trade = createTradeHandler({store, authenticate, admins:['alice'],
  eligibleUnits:['sadity','galaxity','falsity','moggity','cruelity','demonity']});
const progress = createProgressHandler({store: progressStore, authenticate});
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};
const picker = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Тест онлайн-обмена</title>
<style>body{background:#171829;color:#f6f1ff;font:18px system-ui;padding:clamp(20px,7vw,80px)}main{max-width:640px}a{display:inline-block;margin:8px 8px 0 0;padding:12px 20px;border:1px solid #bcb2ff;border-radius:12px;color:#f6f1ff;background:#382c69}p{line-height:1.55}</style>
<main><h1>Тест онлайн-обмена</h1><p>Открой Алису и Боба в отдельных вкладках для обмена. За Чарли можно подать заявку, а за Алису — рассмотреть её.</p>
<a href="/?profile=alice" target="_blank" rel="noopener">Играть за Алису</a><a href="/?profile=bob" target="_blank" rel="noopener">Играть за Боба</a>
<a href="/?profile=charlie" target="_blank" rel="noopener">Подать заявку за Чарли</a></main></html>`;

function reply(response, code, content, type = 'text/plain; charset=utf-8') {
  response.writeHead(code, {'Content-Type': type});
  response.end(content);
}

async function serve(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Security-Policy', "connect-src 'self'; frame-ancestors 'none'");
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  const {port} = server.address();
  const host = '127.0.0.1:' + port;
  if (request.headers.host !== host) return reply(response, 403, 'Use the loopback preview address.');
  const url = new URL(request.url, 'http://' + host);
  if (url.pathname === tradePath) return trade(request, response);
  if (url.pathname === progressPath) return progress(request, response);
  if (request.method !== 'GET') return reply(response, 405, 'Method not allowed.');

  const uid = url.searchParams.get('profile');
  if (url.pathname === '/direct-trade-dev-config.js') {
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return reply(response, 403, 'Invalid source.');
    if (!tokens.has(uid)) return reply(response, 404, 'Profile not found.');
    const config = {endpoint: tradePath, test: {uid, name:players.find(player => player.uid === uid).name,
      token:tokens.get(uid), players, saveSlot, admin:uid === 'alice', localOwned:uid === 'charlie' ? applicant.owned : undefined}};
    const scripts = 'window.SVTD_DIRECT_TRADE=' + JSON.stringify(config) + ';' +
      'window.SVTD_CLOUD_PROGRESS=' + JSON.stringify({endpoint: progressPath}) + ';';
    return reply(response, 200, scripts, mime['.js']);
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    if (!tokens.has(uid)) return reply(response, 200, picker, mime['.html']);
    const game = await readFile(join(__dirname, 'index.html'), 'utf8');
    const configScript = '<script src="/direct-trade-dev-config.js?profile=' + uid + '"></script>';
    return reply(response, 200, game.replace(/<head\s*>/i, '$&' + configScript), mime['.html']);
  }

  const name = url.pathname.slice(1);
  const type = mime[extname(name)];
  if (!type || !/^[a-z0-9][a-z0-9.-]*$/i.test(name)) return reply(response, 404, 'File not found.');
  try { return reply(response, 200, await readFile(join(__dirname, name)), type); }
  catch { return reply(response, 404, 'File not found.'); }
}

const server = createServer({requestTimeout: 15_000}, (request, response) => {
  serve(request, response).catch(() => {
    if (!response.headersSent) reply(response, 500, 'Trade preview could not serve the page.');
    else response.end();
  });
});
server.once('close', () => {
  store.close();
  progressStore.close();
  if (!previewDirectory) rmSync(dataDir, {recursive: true, force: true});
});
server.once('error', error => {
  console.error(error.message);
  server.close();
  process.exitCode = 1;
});
server.listen(Number(process.env.PORT ?? 4317), '127.0.0.1', () => {
  console.log('Trade preview: http://127.0.0.1:' + server.address().port);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
