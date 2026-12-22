'use strict';
/**
 * Живой смоук на ТЕСТОВОМ боте. Читает .env.test (в .gitignore).
 *   node scripts/test/live_smoke.js              # read-only команды
 *   node scripts/test/live_smoke.js --mutating   # + /article, /newtask, /post (нужен TEST_MODE_CONFIRMED=yes)
 * Скрипт НЕ печатает токен и отказывается работать с боевым ботом.
 */
const fs = require('fs');
const path = require('path');

const PROD_BOT_USERNAMES = ['tg_token_atobot', 'ato_moscow_bot'];
let envPath = path.join(__dirname, '..', '..', '.env.test');
if (!fs.existsSync(envPath)) envPath = 'C:\\Users\\и\\.gemini\\antigravity\\scratch\\ato-site\\.env.test';
if (!fs.existsSync(envPath)) { console.error('Нет .env.test (скопируйте .env.test.example)'); process.exit(2); }
const env = Object.fromEntries(fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  .filter(l => l.trim() && !l.startsWith('#') && l.includes('=')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const { TEST_BOT_TOKEN, TEST_CHAT_ID, TEST_WEBAPP_URL, TEST_MODE_CONFIRMED } = env;
const mutating = process.argv.includes('--mutating');

(async () => {
  if (!TEST_BOT_TOKEN || !TEST_CHAT_ID || !TEST_WEBAPP_URL) { console.error('Заполните TEST_BOT_TOKEN, TEST_CHAT_ID, TEST_WEBAPP_URL'); process.exit(2); }
  const me = await (await fetch(`https://api.telegram.org/bot${TEST_BOT_TOKEN}/getMe`)).json();
  if (!me.ok) { console.error('getMe не прошёл: токен неверный'); process.exit(2); }
  if (PROD_BOT_USERNAMES.includes(String(me.result.username).toLowerCase())) { console.error('ОТКАЗ: это БОЕВОЙ бот'); process.exit(3); }
  if (mutating && TEST_MODE_CONFIRMED !== 'yes') { console.error('ОТКАЗ: для --mutating нужен TEST_MODE_CONFIRMED=yes'); process.exit(3); }
  console.log('Тестовый бот: @' + me.result.username);

  let uid = Date.now() % 1e9;
  const send = async (text, fromId = Number(TEST_CHAT_ID), label = '') => {
    const update = { update_id: ++uid, message: { message_id: 0, date: Math.floor(Date.now() / 1000), chat: { id: Number(TEST_CHAT_ID), type: 'private' }, from: { id: fromId, first_name: label || 'Smoke' }, text } };
    const r = await fetch(TEST_WEBAPP_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(update), redirect: 'follow' });
    console.log(String(r.status).padEnd(4), label ? `[${label}] ` : '', text);
    await new Promise(r => setTimeout(r, 1200));
  };
  const sendCb = async (data, fromId = Number(TEST_CHAT_ID), label = '') => {
    const update = { update_id: ++uid, callback_query: { id: 'smk_' + uid, from: { id: fromId, first_name: label || 'Smoke' }, data, message: { message_id: 0, chat: { id: Number(TEST_CHAT_ID), type: 'private' } } } };
    const r = await fetch(TEST_WEBAPP_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(update), redirect: 'follow' });
    console.log(String(r.status).padEnd(4), label ? `[${label}] ` : '', 'cb:' + data);
    await new Promise(r => setTimeout(r, 1200));
  };
  const readOnly = ['/start', '/help', '/status', '/queue', '/plan', '/checklist', '/questions', '/stats'];
  // /digest не read-only: шлёт ЛС авторам из Bot_Allowed_Users — только при --mutating
  for (const c of readOnly) await send(c);
  // Ролевые отказы для reader (убеждаемся, что команды и колбэки не падают и не меняют таблицы)
  const fakeReaderId = 999000111;
  for (const c of ['/questions', '/release_notify', '/stats']) await send(c, fakeReaderId, 'reader-deny');
  for (const cbData of ['q:take:2', 'rn:send:fake', 'rdy:go:fake']) await sendCb(cbData, fakeReaderId, 'reader-deny');
  if (mutating) {
    await send('/digest');
    await send('/release_notify');
    await send('/article Тестовая статья для смоука. ' + 'Текст. '.repeat(5));
    await send('/newtask');
  }
  console.log('Готово. Проверьте ответы в тестовом чате (бот отвечает в Telegram, не в консоль).');
})().catch(e => { console.error('Ошибка:', e.message); process.exit(1); });
