'use strict';
/**
 * Тесты Cloudflare Worker (scripts/cf_worker_tg_bot.js) без сети: global fetch подменён.
 * Запуск: node --test scripts/test/
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

let worker;
test.before(async () => {
  const tmp = path.join(os.tmpdir(), 'ato_worker_under_test.mjs');
  fs.copyFileSync(path.join(__dirname, '..', 'cf_worker_tg_bot.js'), tmp);
  worker = (await import(pathToFileURL(tmp).href + '?t=' + Date.now())).default;
});

function makeEnv(extra = {}) {
  return Object.assign({
    TG_BOT_TOKEN: 'TEST:fake',
    GAS_WEB_APP_URL: 'https://gas.test/exec',
    GITHUB_SYNC_PAT: 'TEST_PAT',
    GITHUB_REPOSITORY: 'test-org/test-repo',
    ADMIN_IDS: '1',
    ROLE_MAP: JSON.stringify({ 2: 'editor', 3: 'author', 4: 'smm' }),
  }, extra);
}

async function send(update, env = makeEnv(), headers = {}) {
  const calls = [];
  const realFetch = global.fetch;
  global.fetch = async (url, init = {}) => {
    const u = String(url);
    if (!/^https:\/\/(api\.telegram\.org\/botTEST:|gas\.test\/|api\.github\.com\/repos\/test-org\/)/.test(u)) {
      throw new Error('SAFETY: неожиданный URL ' + u);
    }
    calls.push({ url: u, body: init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ ok: true }), { status: u.includes('github') ? 204 : 200 });
  };
  const pending = [];
  try {
    const res = await worker.fetch(new Request('https://w.test/', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(update) }), env, { waitUntil: p => pending.push(p) });
    await Promise.all(pending);
    return { res, calls };
  } finally { global.fetch = realFetch; }
}

const m = (id, text, type = 'private') => ({ update_id: Math.floor(Math.random() * 1e9), message: { message_id: 7, chat: { id: id, type }, from: { id, username: 'u' + id }, text } });
const tg = calls => calls.filter(c => c.url.includes('api.telegram.org'));
const gas = calls => calls.filter(c => c.url.startsWith('https://gas.test'));
const gh = calls => calls.filter(c => c.url.includes('api.github.com'));

test('GET /health', async () => {
  const r = await worker.fetch(new Request('https://w.test/health'), makeEnv(), { waitUntil() {} });
  assert.equal(r.status, 200);
});

test('webhook secret: неверный заголовок → 403, верный → 200', async () => {
  const env = makeEnv({ TG_WEBHOOK_SECRET: 's3' });
  assert.equal((await send(m(1, '/status'), env, { 'X-Telegram-Bot-Api-Secret-Token': 'bad' })).res.status, 403);
  assert.equal((await send(m(1, '/status'), env, { 'X-Telegram-Bot-Api-Secret-Token': 's3' })).res.status, 200);
});

test('admin /status отвечает на edge без обращения к GAS', async () => {
  const { calls } = await send(m(1, '/status'));
  assert.equal(tg(calls).length, 1);
  assert.equal(gas(calls).length, 0);
});

test('неизвестный пользователь → пересылка в GAS (источник правды — Bot_Allowed_Users)', async () => {
  const { calls } = await send(m(999, '/start'));
  assert.equal(gas(calls).length, 1);
  assert.equal(tg(calls).length, 0);
});

test('группы игнорируются', async () => {
  const { calls } = await send(m(1, '/status', 'supergroup'));
  assert.equal(calls.length, 0);
});

test('/queue, /plan, /digest, /article, /newtask → в GAS', async () => {
  for (const c of ['/queue', '/plan', '/digest', '/article', '/newtask', '/apply_fixes', '/allow 5 author X']) {
    const { calls } = await send(m(1, c));
    assert.equal(gas(calls).length, 1, c);
  }
});

test('/photos <тема>: author/editor/admin запускают workflow, smm — нет', async () => {
  for (const [id, expected] of [[1, 1], [2, 1], [3, 1], [4, 0]]) {
    const { calls } = await send(m(id, '/photos Тест'));
    assert.equal(gh(calls).length, expected, 'id ' + id);
  }
});

test('/post article X: только admin и smm запускают workflow напрямую', async () => {
  for (const [id, expected] of [[1, 1], [4, 1], [2, 0], [3, 0]]) {
    const { calls } = await send(m(id, '/post article Тест'));
    assert.equal(gh(calls).length, expected, 'id ' + id);
    if (id === 2 || id === 3) assert.equal(gas(calls).length, 1, 'перенаправление в GAS для id ' + id);
  }
});

test('кнопка allow_help доступна только admin', async () => {
  const cbq = id => ({ update_id: 1, callback_query: { id: 'c', from: { id }, data: 'menu:allow_help', message: { message_id: 1, chat: { id, type: 'private' } } } });
  const a = await send(cbq(2));
  assert.ok(tg(a.calls).some(c => c.body && /Нет доступа/.test(c.body.text || '')));
  const b = await send(cbq(1));
  assert.ok(tg(b.calls).some(c => c.body && /allow/i.test(c.body.text || '')));
});

test('SECURITY: без TG_WEBHOOK_SECRET подделанный update от admin принимается', { todo: 'задать TG_WEBHOOK_SECRET и в setWebhook; закрыть прямой /exec GAS' }, async () => {
  const { res, calls } = await send(m(1, '/status'), makeEnv({ TG_WEBHOOK_SECRET: '' }));
  assert.equal(res.status, 403);
});

test('RISK: ROLE_MAP на edge независим от Bot_Allowed_Users — устаревшая роль продолжает действовать', { todo: 'после /allow или снятия доступа роль в ROLE_MAP не обновляется; снятый автор всё ещё запускает /photos' }, async () => {
  // пользователь 3 удалён из таблицы, но остался в ROLE_MAP → edge всё равно запускает workflow
  const { calls } = await send(m(3, '/photos Тест'));
  assert.equal(gh(calls).length, 0);
});
