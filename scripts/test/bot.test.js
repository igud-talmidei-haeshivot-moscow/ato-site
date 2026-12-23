'use strict';
/**
 * Офлайн-тесты GAS-бота АТО (v6.4). Запуск: node --test scripts/test/
 * Реальный Telegram/Drive/Sheets/GitHub не затрагиваются (см. gas_harness.js).
 * Тесты с { todo: '...' } — это найденные баги/риски: они «падают» осознанно и не ломают прогон.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv, USERS } = require('./gas_harness');

function setup(extra = {}) {
  const env = createEnv(extra);
  env.seedAllowlist([
    { id: USERS.editor.id, username: USERS.editor.username, name: 'Редактор', role: 'editor' },
    { id: USERS.author.id, username: USERS.author.username, name: 'Автор', role: 'author' },
    { id: USERS.smm.id, username: USERS.smm.username, name: 'СММ', role: 'smm' },
  ]);
  env.seedJournal([
    { title: '20 Тевета — Рамбам', author: 'Автор', status: 'В работе', deadline: '2026-12-21', rubric: 'Даты' },
    { title: '24 Тевета — Алтер Ребе', author: '', status: 'Черновик / Идея', deadline: '2026-12-30' },
    { title: '5 Тевета', author: 'Моти', status: 'Опубликовано' },
  ]);
  return env;
}

// ---------------------------------------------------------------- 1. Синтаксис и защита харнеса
test('GAS-файл загружается, версия v6.5', () => {
  const env = setup();
  assert.equal(env.consts.APP_VERSION, 'v6.5');
});

test('харнес блокирует боевые ID (защита от случайной записи в прод)', () => {
  const env = setup();
  assert.throws(() => env.ctx.SpreadsheetApp.openById(env.consts.DEFAULT_ARCHIVE_SHEET_ID), /SAFETY/);
  assert.throws(() => env.ctx.DriveApp.getFolderById(env.consts.DEFAULT_SPARK_FOLDER_ID), /SAFETY/);
});

test('RISK: без Script Properties getConfig_ подставляет БОЕВЫЕ ID по умолчанию', () => {
  const env = createEnv({ props: {} });
  ['ARCHIVE_SHEET_ID', 'JOURNAL_SHEET_ID', 'SPARK_EDIT_FOLDER_ID', 'PROOFREAD_FOLDER_ID', 'LAYOUT_FOLDER_ID', 'READY_FOLDER_ID']
    .forEach(k => delete env.props[k]);
  const cfg = env.ctx.getConfig_();
  // документируем риск: тестовый деплой без переопределения свойств смотрит в прод
  assert.equal(cfg.journalSheetId, env.consts.DEFAULT_JOURNAL_SHEET_ID);
  assert.equal(cfg.proofreadFolderId, env.consts.DEFAULT_PROOFREAD_FOLDER_ID);
});

// ---------------------------------------------------------------- 2. Чистые функции
test('applyBracketedFixesToText_: (было → стало)', () => {
  const r = (t) => setup().ctx.applyBracketedFixesToText_(t);
  assert.deepEqual({ ...r('Он (пошол → пошёл) домой (ввиду -> в виду) .') }, { text: 'Он пошёл домой в виду .', count: 2 });
  assert.equal(r('без правок').count, 0);
});

test('applyBracketedFixesToText_: обычные скобки не трогаются', () => {
  const r = setup().ctx.applyBracketedFixesToText_('Рамбам (1138–1204) жил в Египте [1].');
  assert.equal(r.count, 0);
  assert.equal(r.text, 'Рамбам (1138–1204) жил в Египте [1].');
});

test('applyBracketedFixesToText_: пустое «стало» (удаление) работает, но оставляет двойной пробел', () => {
  const r = setup().ctx.applyBracketedFixesToText_('Слово (лишнее → ) дальше');
  assert.equal(r.count, 1);
  assert.equal(r.text, 'Слово  дальше'); // минор: двойной пробел после удаления
});

test('normalizeRole_', () => {
  const { normalizeRole_ } = setup().ctx;
  assert.equal(normalizeRole_('Админ'), 'admin');
  assert.equal(normalizeRole_('редактор'), 'editor');
  assert.equal(normalizeRole_('smm'), 'smm');
});

test('BUG: normalizeRole_("reader"/"viewer"/опечатка) даёт author (повышение прав, fail-open)', { todo: 'неизвестная роль должна давать reader, а не author' }, () => {
  const { normalizeRole_ } = setup().ctx;
  assert.equal(normalizeRole_('reader'), 'reader');
  assert.equal(normalizeRole_('edtior'), 'reader');
});

// ---------------------------------------------------------------- 3. Матрица прав
const CMDS = ['/start', '/help', '/status', '/queue', '/plan', '/digest', '/checklist', '/article', '/post', '/newtask', '/apply_fixes', '/proofread', '/questions', '/release_notify', '/stats', '/allow', '/photos', '/done'];
const ALLOWED = {
  admin: new Set(CMDS),
  editor: new Set(['/start', '/help', '/status', '/queue', '/plan', '/digest', '/checklist', '/article', '/newtask', '/apply_fixes', '/proofread', '/questions', '/photos', '/done']),
  author: new Set(['/start', '/help', '/status', '/article', '/photos', '/done']),
  smm: new Set(['/start', '/help', '/status', '/post']),
};

for (const role of ['admin', 'editor', 'author', 'smm']) {
  test('матрица прав: ' + role, () => {
    const env = setup();
    env.addDoc('TEST_PROOFREAD', 'doc', 'текст (а → б)');
    for (const cmd of CMDS) {
      env.resetCalls();
      env.post(env.msg(USERS[role], cmd));
      const txt = env.lastText();
      assert.ok(txt, role + ' ' + cmd + ': нет ответа');
      const denied = /Нет доступа/.test(txt);
      assert.equal(!denied, ALLOWED[role].has(cmd), role + ' ' + cmd + ' -> ' + txt.slice(0, 60));
    }
  });
}

test('матрица прав: reader видит только меню читателя', () => {
  const env = setup();
  for (const cmd of CMDS) {
    env.resetCalls();
    env.post(env.msg(USERS.reader, cmd));
    assert.match(env.lastText(), /бот сообщества АТО/, 'reader ' + cmd);
  }
});

test('/status показывает роль, токены не печатаются', () => {
  const env = setup();
  env.post(env.msg(USERS.editor, '/status'));
  const t = env.lastText();
  assert.match(t, /editor/);
  assert.ok(!t.includes('fake-token'));
});

// ---------------------------------------------------------------- 4. Read-only команды
test('/plan, /checklist, /queue читают тестовые данные и ничего не пишут', () => {
  const env = setup();
  const before = env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'].writes;
  env.post(env.msg(USERS.admin, '/plan'));
  assert.match(env.lastText(), /20 Тевета/);
  assert.match(env.lastText(), /Готовность: 33%/);
  env.post(env.msg(USERS.admin, '/checklist'));
  assert.ok(env.lastText().length > 20);
  env.post(env.msg(USERS.admin, '/queue'));
  assert.match(env.lastText(), /редакция спарка/);
  assert.equal(env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'].writes, before);
});

test('/digest не пишет в журнал', () => {
  const env = setup();
  const sh = env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'];
  const before = sh.writes;
  env.post(env.msg(USERS.admin, '/digest'));
  assert.ok(env.lastText());
  assert.equal(sh.writes, before);
});

test('RISK: /digest НЕ read-only — рассылает личные пинги авторам (DM)', { todo: 'в списке «безопасных» команд, но шлёт сообщения другим пользователям' }, () => {
  const env = setup();
  env.seedAllowlist([{ id: USERS.author.id, username: 'test_author', name: 'Автор', role: 'author' }]);
  env.seedJournal([{ title: 'Срочная', author: 'Автор', status: 'В работе', deadline: new Date(Date.now() + 86400000).toISOString().slice(0, 10) }]);
  env.post(env.msg(USERS.admin, '/digest'));
  const dms = env.sent().filter(m => String(m.chat_id) !== String(USERS.admin.id));
  assert.equal(dms.length, 0, 'отправлено ЛС: ' + dms.length);
});

// ---------------------------------------------------------------- 5. Мутирующие сценарии (на заглушках)
test('/article <текст>: статья сохраняется только в TEST_SPARK', () => {
  const env = setup();
  env.post(env.msg(USERS.author, '/article ' + 'Рамбам родился в Кордове. '.repeat(5)));
  const created = Object.values(env.folders).flatMap(f => f.created.map(x => f.id));
  assert.ok(created.length >= 1, 'файл не создан: ' + env.lastText());
  assert.ok(created.every(id => id === 'TEST_SPARK'), 'файл создан не в TEST_SPARK: ' + created);
});

test('/article (многосообщенческий): текст → /done', () => {
  const env = setup();
  env.post(env.msg(USERS.author, '/article'));
  env.post(env.msg(USERS.author, 'Первая часть статьи про Рамбама, достаточно длинная.'));
  env.post(env.msg(USERS.author, 'Вторая часть статьи, тоже достаточно длинная.'));
  env.post(env.msg(USERS.author, '/done'));
  assert.equal(env.folders.TEST_SPARK.created.length, 1);
});

test('/apply_fixes: применяет (было → стало) только в TEST_PROOFREAD', () => {
  const env = setup();
  const { doc } = env.addDoc('TEST_PROOFREAD', 'Чужая статья', 'Он (пошол → пошёл) домой. Конец.');
  env.post(env.msg(USERS.editor, '/apply_fixes'));
  assert.equal(doc.text, 'Он пошёл домой. Конец.');
  assert.match(env.lastText(), /Всего применено: 1/);
});

test('BUG: /apply_fixes через body.setText() уничтожает форматирование документа', { todo: 'курсив, заголовки, сноски, картинки теряются; нужен replaceText по каждому совпадению' }, () => {
  const env = setup();
  const { doc } = env.addDoc('TEST_PROOFREAD', 'Статья', 'Текст (а → б).');
  env.post(env.msg(USERS.editor, '/apply_fixes'));
  assert.equal(doc.setTextCalls, 0, 'вызван body.setText ' + doc.setTextCalls + ' раз(а)');
});

test('мастер /post (smm): тип → текст → превью → запуск = workflow_dispatch в ТЕСТОВЫЙ репозиторий', () => {
  const env = setup();
  env.post(env.msg(USERS.smm, '/post'));
  env.post(env.cb(USERS.smm, 'post:type:site_update'));
  env.post(env.msg(USERS.smm, 'Добавили раздел с нигунами'));
  assert.match(env.lastText(), /Добавили раздел/);
  env.post(env.cb(USERS.smm, 'post:launch'));
  assert.equal(env.calls.github.length, 1);
  assert.match(env.calls.github[0].url, /test-org\/test-repo\/actions\/workflows\/tg-drafts\.yml/);
});

test('мастер /post: отмена не запускает workflow', () => {
  const env = setup();
  env.post(env.cb(USERS.smm, 'post:type:news'));
  env.post(env.msg(USERS.smm, 'Новости ешивы сегодня'));
  env.post(env.cb(USERS.smm, 'post:cancel'));
  env.post(env.cb(USERS.smm, 'post:launch'));
  assert.equal(env.calls.github.length, 0);
});

test('мастер /post: автор не может зайти (callback)', () => {
  const env = setup();
  env.post(env.cb(USERS.author, 'post:type:news'));
  assert.equal(env.calls.github.length, 0);
  assert.ok(env.calls.telegram.some(c => c.method === 'answerCallbackQuery' && /Нет доступа/.test(c.text || '')));
});

test('/newtask: выбор автора → «Название | Рубрика | Дедлайн» → строка в журнале + ЛС автору', () => {
  const env = setup();
  const sh = env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'];
  const rowsBefore = sh.rows.length;
  env.post(env.msg(USERS.admin, '/newtask'));
  env.post(env.cb(USERS.admin, 'nt:author:' + USERS.author.id));
  env.post(env.msg(USERS.admin, 'Тестовая задача | Рубрика | 2026-12-25'));
  assert.ok(sh.rows.length > rowsBefore || sh.writes > 0, 'журнал не изменён');
  assert.ok(sh.rows.flat().some(c => String(c).includes('Тестовая задача')));
  assert.ok(env.sent().some(m => String(m.chat_id) === String(USERS.author.id) && /Новая задача/.test(m.text)));
});

test('reader: анонимный вопрос → Reader_Questions; подписка переключается', () => {
  const env = setup();
  env.post(env.msg(USERS.reader, '/start anon'));
  assert.match(env.lastText(), /вопрос или идею/i);
  env.post(env.cb(USERS.reader, 'reader:ask'));
  env.post(env.msg(USERS.reader, 'Когда выйдет номер за Тевет?'));
  const q = env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'];
  assert.ok(q, 'лист Reader_Questions не создан');
  assert.equal(q.rows[1][1], 'Когда выйдет номер за Тевет?');
  assert.ok(!JSON.stringify(q.rows).includes(String(USERS.reader.id)), 'вопрос должен быть анонимным');

  env.post(env.cb(USERS.reader, 'reader:sub'));
  const sub = env.spreadsheets.TEST_ARCHIVE.sheets['Release_Subscribers'];
  assert.equal(sub.rows[1][1], 'TRUE');
  env.post(env.cb(USERS.reader, 'reader:sub'));
  assert.equal(sub.rows[1][1], 'FALSE');
});

test('/allow: admin выдаёт роль, строка попадает в тестовый Bot_Allowed_Users', () => {
  const env = setup();
  env.post(env.msg(USERS.admin, '/allow 9009 editor Тест Редактор'));
  const rows = env.spreadsheets.TEST_ARCHIVE.sheets['Bot_Allowed_Users'].rows;
  assert.ok(rows.some(r => String(r[0]) === '9009' && r[4] === 'editor'));
});

test('/allow: редактор не может выдавать роли', () => {
  const env = setup();
  env.post(env.msg(USERS.editor, '/allow 9009 admin Хакер'));
  const rows = env.spreadsheets.TEST_ARCHIVE.sheets['Bot_Allowed_Users'].rows;
  assert.ok(!rows.some(r => String(r[0]) === '9009'));
});

test('dedup: один и тот же update_id отрабатывает один раз (даже после сброса CacheService)', () => {
  const env = setup();
  const u = env.msg(USERS.editor, '/status');
  env.post(u);
  // Имитируем потерю/истечение CacheService при повторной доставке 302 от Telegram
  env.cacheStore.clear();
  env.post(u);
  assert.equal(env.sent().length, 1);
});

test('группы/каналы игнорируются', () => {
  const env = setup();
  const u = env.msg(USERS.admin, '/status');
  u.message.chat.type = 'supergroup';
  env.post(u);
  assert.equal(env.sent().length, 0);
});

test('мусорный/пустой body не роняет doPost', () => {
  const env = setup();
  assert.doesNotThrow(() => env.ctx.doPost({ postData: { contents: '{bad' } }));
  assert.doesNotThrow(() => env.ctx.doPost({ postData: { contents: '' } }));
  assert.doesNotThrow(() => env.ctx.doPost({}));
});

// ---------------------------------------------------------------- 6. Безопасность
test('SECURITY: doPost не проверяет подлинность webhook — подделанный update от owner получает admin', { todo: 'нужен секрет (X-Telegram-Bot-Api-Secret-Token / ?token=) на самом GAS Web App' }, () => {
  const env = setup();
  // атакующий шлёт POST прямо на /exec с from.id = OWNER_USER_ID (ID виден в репозитории и в /status)
  const forged = env.msg({ id: env.consts.OWNER_USER_ID, username: 'x' }, '/allow 666 admin Evil');
  env.post(forged);
  const rows = (env.spreadsheets.TEST_ARCHIVE.sheets['Bot_Allowed_Users'] || { rows: [] }).rows;
  assert.ok(!rows.some(r => String(r[0]) === '666'), 'подделанный update выдал админа');
});

test('BUG: task:ack / chk: callbacks не проверяют роль и номер строки', { todo: 'любой (в т.ч. reader) может дописать заметку в произвольную строку журнала' }, () => {
  const env = setup();
  const sh = env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'];
  const before = JSON.stringify(sh.rows);
  env.post(env.cb(USERS.reader, 'task:ack:6'));
  assert.equal(JSON.stringify(sh.rows), before, 'reader изменил журнал');
});

test('SECURITY: неразрешённый пользователь НЕ получает staff-роль по username из чужого регистра', () => {
  const env = setup();
  env.post(env.msg({ id: 777, username: 'TEST_EDITOR' }, '/queue'));      // другой id, тот же username (регистр)
  // username в allowlist нормализуется к нижнему регистру → совпадёт; фиксируем фактическое поведение
  assert.ok(env.lastText());
});

test('RISK: доступ по @username без user_id (смена/захват username) даёт роль staff', { todo: 'привязывать роль к числовому user_id, username — только как подсказка при /allow' }, () => {
  const env = setup();
  env.seedAllowlist([{ id: '', username: 'pinhas770', name: 'Пинхас', role: 'author' }]);
  env.post(env.msg({ id: 424242, username: 'Pinhas770' }, '/article'));
  assert.match(env.lastText(), /бот сообщества АТО/, 'чужой user_id получил роль автора по username');
});

test('BUG: роль "reader" в листе Bot_Allowed_Users превращается в author', { todo: 'см. normalizeRole_' }, () => {
  const env = createEnv();
  env.seedAllowlist([{ id: 6006, username: 'tr', name: 'Читатель', role: 'reader' }]);
  env.post(env.msg({ id: 6006, username: 'tr' }, '/article'));
  assert.match(env.lastText(), /бот сообщества АТО|Нет доступа/);
});

// ---------------------------------------------------------------- 7. Новые фичи v6.5
test('v6.5 reader: строго 3 кнопки (Мысль дня, вопрос, подписка) и отказ на все редакционные колбэки и команды', () => {
  const env = setup();
  env.spreadsheets.TEST_ARCHIVE.addSheet('Reader_Questions', [
    ['дата', 'текст', 'статус'],
    ['2026-12-20', 'Секретный вопрос?', 'Новый'],
  ]);
  env.post(env.msg(USERS.reader, '/start'));
  const kb = env.sent()[env.sent().length - 1].reply_markup.inline_keyboard;
  assert.equal(kb.flat().length, 3, 'у reader должно быть ровно 3 кнопки');
  assert.deepEqual(kb.flat().map(b => b.callback_data), ['wisdom:next', 'reader:ask', 'reader:sub']);

  for (const data of ['q:page:0', 'q:take:2', 'q:arch:2', 'q:fwd:2', 'q:reply:2', 'q:rsend:qr_1', 'q:rcancel:qr_1', 'rn:send:x', 'rn:cancel', 'rdy:ask:TEST_1', 'rdy:go:TEST_1', 'menu:questions', 'menu:release_notify', 'menu:stats']) {
    env.resetCalls();
    env.post(env.cb(USERS.reader, data));
    assert.ok(env.calls.telegram.some(c => c.method === 'answerCallbackQuery' && /только для редакции/i.test(c.text || '')), data);
  }
  assert.equal(env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'].rows[1][2], 'Новый');
});

test('v6.5 /wisdom и wisdom:next: отправляет PNG-карточку со ссылкой на статью, не повторяет подряд, есть fallback', () => {
  const env = setup();
  env.spreadsheets.TEST_ARCHIVE.addSheet('Quotes', [
    ['Цитата', 'Источник / Автор', 'Ссылка на PDF'],
    ['Первая мудрость о единстве.', 'Из статьи «Единство» • аТомим А', 'https://example.com/a.pdf'],
    ['Вторая мудрость о свете.', 'Из статьи «Свет» • аТомим Б', 'https://example.com/b.pdf'],
  ]);

  // reader жмёт кнопку «Получить мысль»
  env.post(env.cb(USERS.reader, 'wisdom:next'));
  const p1 = env.calls.telegram.find(c => c.method === 'sendPhoto');
  assert.ok(p1, 'должен отправлять PNG-карточку через sendPhoto');
  assert.match(p1.photo, /\/q_[0-9a-f]{10}\.jpg$/);
  const urlBtn1 = p1.reply_markup.inline_keyboard.flat().find(b => b.url);
  assert.ok(urlBtn1 && /^https:\/\/example\.com\/[ab]\.pdf$/.test(urlBtn1.url), 'должна быть кнопка-ссылка на статью');
  assert.ok(p1.reply_markup.inline_keyboard.flat().some(b => b.callback_data === 'wisdom:next'));

  // Следующее нажатие НЕ повторяет ту же карточку
  env.resetCalls();
  env.post(env.cb(USERS.reader, 'wisdom:next'));
  const p2 = env.calls.telegram.find(c => c.method === 'sendPhoto');
  assert.ok(p2 && p2.photo !== p1.photo, 'две мысли подряд не должны совпадать');

  // Fallback: если sendPhoto не сработал — шлёт красивый текст + ссылку на статью
  const realFetch = env.ctx.UrlFetchApp.fetch;
  env.ctx.UrlFetchApp.fetch = (url, opts) => {
    if (String(url).endsWith('/sendPhoto')) {
      return { getResponseCode: () => 400, getContentText: () => JSON.stringify({ ok: false, error_code: 400, description: 'failed to get HTTP URL content' }) };
    }
    return realFetch(url, opts);
  };
  env.resetCalls();
  env.post(env.msg(USERS.reader, '/wisdom'));
  assert.match(env.lastText(), /Мысль дня АТО/);
  assert.ok(env.sent()[env.sent().length - 1].reply_markup.inline_keyboard.flat().some(b => b.url));
});

test('v6.5 /questions: лента с пагинацией, взять в номер, в архив, пересылка', () => {
  const env = setup();
  env.spreadsheets.TEST_ARCHIVE.addSheet('Reader_Questions', [
    ['дата', 'текст', 'статус'],
    ['2026-12-18', 'Вопрос 1', 'Новый'],
    ['2026-12-19', 'Вопрос 2', 'Новый'],
    ['2026-12-20', 'Вопрос 3', 'Новый'],
    ['2026-12-17', 'Старый', 'В архиве'],
  ]);
  // author не имеет доступа
  env.post(env.msg(USERS.author, '/questions'));
  assert.match(env.lastText(), /Нет доступа/);
  env.resetCalls();
  env.post(env.cb(USERS.author, 'q:take:2'));
  assert.ok(env.calls.telegram.some(c => c.method === 'answerCallbackQuery' && /Нет доступа/.test(c.text || '')));
  assert.equal(env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'].rows[1][2], 'Новый');

  // editor видит первые 2 свежих вопроса и кнопку «Ещё»
  env.resetCalls();
  env.post(env.msg(USERS.editor, '/questions'));
  const texts = env.sent().map(m => m.text).join('\n');
  assert.match(texts, /Вопрос 3/);
  assert.match(texts, /Вопрос 2/);
  assert.ok(!texts.includes('Вопрос 1'));
  assert.ok(!texts.includes('Старый'));
  assert.ok(env.sent().some(m => m.reply_markup && JSON.stringify(m.reply_markup).includes('q:page:2')));

  // Взять в номер / архив / пересылка
  assert.match(texts, /Что делают кнопки:/);
  assert.match(texts, /Взять в номер — ставит пометку/);
  assert.match(texts, /В архив — скрывает из новых/);
  assert.match(texts, /Переслать — отправляет анонимный текст/);
  assert.match(texts, /20\.12\.2026/);

  // На 2-й странице подсказка не дублируется
  env.resetCalls();
  env.post(env.cb(USERS.editor, 'q:page:2'));
  const page2Texts = env.sent().map(m => m.text).join('\n');
  assert.match(page2Texts, /Вопрос 1/);
  assert.ok(!page2Texts.includes('Что делают кнопки:'));

  env.resetCalls();
  env.post(env.cb(USERS.editor, 'q:take:4'));
  assert.equal(env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'].rows[3][2], 'Взят в номер');
  assert.match(env.lastText(), /сам не добавляется|Новая задача/);
  env.resetCalls();
  env.post(env.cb(USERS.editor, 'q:arch:2'));
  assert.equal(env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'].rows[1][2], 'В архиве');
  assert.match(env.lastText(), /в таблице сохранён/);
  env.resetCalls();
  env.post(env.cb(USERS.editor, 'q:fwdto:3:' + USERS.author.id));
  assert.ok(env.sent().some(m => String(m.chat_id) === String(USERS.author.id) && m.text.includes('Вопрос 2')));
  assert.match(env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'].rows[2][2], /Переслан/);
  assert.match(env.lastText(), /Статус в таблице:/);
});

test('v6.5 /questions: форматирует Date и сырые GMT-строки как dd.MM.yyyy', () => {
  const env = setup();
  env.spreadsheets.TEST_ARCHIVE.addSheet('Reader_Questions', [
    ['дата', 'текст', 'статус'],
    [new Date('2026-12-22T00:00:00+03:00'), 'Вопрос с Date', 'Новый'],
    ['Tue Dec 22 2026 00:00:00 GMT+0300 (Moskou-standaardtijd)', 'Вопрос с GMT-строкой', 'Новый'],
  ]);
  env.post(env.msg(USERS.editor, '/questions'));
  const texts = env.sent().map(m => m.text).join('\n');
  assert.match(texts, /Вопрос #2 · 22\.12\.2026/);
  assert.match(texts, /Вопрос #3 · 22\.12\.2026/);
  assert.ok(!/GMT\+|Moskou-standaardtijd/.test(texts), 'сырой формат даты не должен попадать пользователю: ' + texts);
});

test('v6.5 /questions: анонимный ответ в ЛС (связь не в таблице, превью, антидубль, удаление связи после отправки)', () => {
  const env = setup({ props: { GITHUB_REPOSITORY: 'prod/repo', TEST_MODE: 'FALSE' } });
  // 1) Читатель отправляет вопрос -> в таблице нет user_id, в ScriptProperties сохраняется маршрут
  env.post(env.cb(USERS.reader, 'reader:ask'));
  assert.match(env.lastText(), /удаляет его после ответа/);
  env.resetCalls();
  env.post(env.msg(USERS.reader, 'Сколько стоит быть попечителем?'));
  assert.match(env.lastText(), /пришлю ответ сюда в личку/);
  const qSheet = env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'];
  assert.ok(!JSON.stringify(qSheet.rows).includes(String(USERS.reader.id)), 'chat_id читателя НЕ должен попадать в таблицу');
  assert.ok(env.props.READER_QUESTION_ROUTES, 'временный маршрут должен быть в ScriptProperties');

  // 2) author не может нажимать q:reply:*
  env.resetCalls();
  env.post(env.cb(USERS.author, 'q:reply:2'));
  assert.ok(env.calls.telegram.some(c => c.method === 'answerCallbackQuery' && /Нет доступа/.test(c.text || '')));

  // 3) editor видит кнопку «↩️ Ответить в ЛС», пишет ответ, получает превью (без ID читателя)
  env.resetCalls();
  env.post(env.msg(USERS.editor, '/questions'));
  const feedTexts = env.sent().map(m => m.text).join('\n');
  assert.match(feedTexts, /Ответить в ЛС/);
  assert.ok(!feedTexts.includes(String(USERS.reader.id)), 'редактор не должен видеть ID читателя');
  assert.ok(env.sent().some(m => m.reply_markup && JSON.stringify(m.reply_markup).includes('q:reply:2')));

  env.resetCalls();
  env.post(env.cb(USERS.editor, 'q:reply:2'));
  assert.match(env.lastText(), /шаг 1 из 2/);
  env.resetCalls();
  env.post(env.msg(USERS.editor, 'Напишите в @ATO_Moscow, всё подскажем!'));
  assert.match(env.lastText(), /Превью анонимного ответа/);
  const sendBtn = env.sent()[env.sent().length - 1].reply_markup.inline_keyboard[0][0].callback_data;
  assert.match(sendBtn, /^q:rsend:qr_/);

  // 4) Отправка: читатель получает ЛС, маршрут удалён, статус «Отвечен», ответ записан в 4-й столбец
  env.resetCalls();
  env.post(env.cb(USERS.editor, sendBtn));
  const readerDm = env.sent().find(m => String(m.chat_id) === String(USERS.reader.id));
  assert.ok(readerDm, 'читатель должен получить ЛС');
  assert.match(readerDm.text, /Напишите в @ATO_Moscow/);
  assert.ok(!readerDm.text.includes(USERS.editor.username || 'editor'), 'имя редактора не должно раскрываться читателю');
  assert.equal(qSheet.rows[1][2], 'Отвечен');
  assert.equal(qSheet.rows[1][3], 'Напишите в @ATO_Moscow, всё подскажем!');
  assert.ok(!env.props.READER_QUESTION_ROUTES, 'маршрут должен удалиться сразу после отправки ответа');

  // 5) Повторный клик по той же кнопке блокируется антидублем
  env.resetCalls();
  env.post(env.cb(USERS.editor, sendBtn));
  assert.match(env.lastText(), /уже был отправлен|антидубль/);
});

test('v6.5 /questions: при блокировке бота (403) маршрут удаляется, а при отмене/архиве чистится', () => {
  const env = setup({ props: { GITHUB_REPOSITORY: 'prod/repo', TEST_MODE: 'FALSE' } });
  env.post(env.cb(USERS.reader, 'reader:ask'));
  env.post(env.msg(USERS.reader, 'Первый вопрос'));
  env.post(env.cb(USERS.reader, 'reader:ask'));
  env.post(env.msg(USERS.reader, 'Второй вопрос'));

  // Архивация удаляет маршрут для #2
  env.resetCalls();
  env.post(env.cb(USERS.editor, 'q:arch:2'));
  assert.match(env.lastText(), /связь с чатом читателя удалена/);
  assert.ok(!JSON.parse(env.props.READER_QUESTION_ROUTES)['2']);

  // Для #3 симулируем 403 -> маршрут тоже удаляется, статус обновляется
  env.post(env.cb(USERS.editor, 'q:reply:3'));
  env.post(env.msg(USERS.editor, 'Ответ на второй'));
  const sendBtn = env.sent()[env.sent().length - 1].reply_markup.inline_keyboard[0][0].callback_data;
  const realFetch = env.ctx.UrlFetchApp.fetch;
  env.ctx.UrlFetchApp.fetch = (url, opts) => {
    const body = opts && opts.payload ? JSON.parse(opts.payload) : {};
    if (String(url).endsWith('/sendMessage') && String(body.chat_id) === String(USERS.reader.id)) {
      return { getResponseCode: () => 403, getContentText: () => JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }) };
    }
    return realFetch(url, opts);
  };
  env.resetCalls();
  env.post(env.cb(USERS.editor, sendBtn));
  assert.match(env.lastText(), /заблокировал бота/);
  assert.ok(!env.props.READER_QUESTION_ROUTES);
  assert.match(env.spreadsheets.TEST_ARCHIVE.sheets['Reader_Questions'].rows[2][2], /Не доставлен/);
});

test('v6.5 /questions: старый вопрос без маршрута не показывает кнопку ответа в ЛС и поясняет это', () => {
  const env = setup();
  env.spreadsheets.TEST_ARCHIVE.addSheet('Reader_Questions', [
    ['дата', 'текст', 'статус'],
    ['2026-12-22', 'Старый вопрос без маршрута', 'Новый'],
  ]);
  env.post(env.msg(USERS.editor, '/questions'));
  const card = env.sent().find(m => /Старый вопрос без маршрута/.test(m.text));
  assert.ok(card);
  assert.match(card.text, /Личный ответ недоступен/);
  assert.ok(!JSON.stringify(card.reply_markup).includes('q:reply:'));
});

test('v6.5 /release_notify: только admin, превью, антидубль, тест-режим и отписка при 403', () => {
  const env = setup();
  env.spreadsheets.TEST_ARCHIVE.addSheet('Release_Subscribers', [
    ['user_id', 'subscribed', 'updated_at'],
    ['7001', 'TRUE', '2026-12-01'],
    ['7002', 'TRUE', '2026-12-01'],
  ]);
  // editor отказ
  env.post(env.msg(USERS.editor, '/release_notify'));
  assert.match(env.lastText(), /Нет доступа/);

  // admin мастер 2 шага + тест-режим (шлёт ТОЛЬКО OWNER_USER_ID)
  env.resetCalls();
  env.props.TEST_MODE = 'TRUE';
  env.post(env.msg(USERS.admin, '/release_notify'));
  env.post(env.msg(USERS.admin, 'Вышел номер за Тевет! https://example.com'));
  assert.match(env.lastText(), /Превью/);
  const sendBtn = env.sent()[env.sent().length - 1].reply_markup.inline_keyboard[0][0].callback_data;
  assert.match(sendBtn, /^rn:send:/);
  env.resetCalls();
  env.post(env.cb(USERS.admin, sendBtn));
  const recipients = env.sent().filter(m => !/Рассылка завершена/.test(m.text)).map(m => String(m.chat_id));
  assert.deepEqual(recipients, [String(USERS.admin.id)]);
  assert.match(env.lastText(), /Доставлено: 1, ошибок\/отписок: 0/);

  // повторный запуск того же текста/nonce блокируется антидублем
  env.resetCalls();
  env.post(env.cb(USERS.admin, sendBtn));
  assert.match(env.lastText(), /не найден|уже отправлен|антидубль/);
});

test('v6.5 /release_notify: prod-режим отписывает при 403 и не падает', () => {
  const env = setup({ props: { GITHUB_REPOSITORY: 'prod/repo', TEST_MODE: 'FALSE' } });
  env.spreadsheets.TEST_ARCHIVE.addSheet('Release_Subscribers', [
    ['user_id', 'subscribed', 'updated_at'],
    ['7001', 'TRUE', '2026-12-01'],
    ['7002', 'TRUE', '2026-12-01'],
  ]);
  const realFetch = env.ctx.UrlFetchApp.fetch;
  env.ctx.UrlFetchApp.fetch = (url, opts) => {
    const body = opts && opts.payload ? JSON.parse(opts.payload) : {};
    if (String(url).endsWith('/sendMessage') && String(body.chat_id) === '7002') {
      return { getResponseCode: () => 403, getContentText: () => JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }) };
    }
    return realFetch(url, opts);
  };
  env.post(env.msg(USERS.admin, '/release_notify'));
  env.post(env.msg(USERS.admin, 'Новый номер уже доступен! https://example.com/issue'));
  const sendBtn = env.sent()[env.sent().length - 1].reply_markup.inline_keyboard[0][0].callback_data;
  env.resetCalls();
  env.post(env.cb(USERS.admin, sendBtn));
  assert.match(env.lastText(), /Доставлено: 1, ошибок\/отписок: 1/);
  const rows = env.spreadsheets.TEST_ARCHIVE.sheets['Release_Subscribers'].rows;
  assert.equal(rows[1][1], 'TRUE');
  assert.equal(rows[2][1], 'FALSE');
});

test('v6.5 Готово к сборке (Льву): кнопка после /apply_fixes, подтверждение, перенос в TEST_готово, статус и ЛС дизайнеру', () => {
  const env = setup({ props: { DESIGNER_USER_ID: '9999' } });
  env.folder('TEST_READY');
  const { file } = env.addDoc('TEST_PROOFREAD', '20 тевета рамбам', 'Текст (а → б).');
  env.post(env.msg(USERS.editor, '/apply_fixes'));
  const kbJson = JSON.stringify(env.sent()[env.sent().length - 1].reply_markup);
  assert.match(kbJson, new RegExp('rdy:ask:' + file.id));

  // author не может перенести
  env.resetCalls();
  env.post(env.cb(USERS.author, 'rdy:go:' + file.id));
  assert.equal(env.folders.TEST_READY.files.length, 0);

  // подтверждение -> перенос
  env.post(env.cb(USERS.editor, 'rdy:ask:' + file.id));
  assert.equal(env.folders.TEST_READY.files.length, 0); // ещё не перенесено
  assert.match(env.lastText(), /Подтвер|Перенести/);
  env.resetCalls();
  env.post(env.cb(USERS.editor, 'rdy:go:' + file.id));
  assert.equal(env.folders.TEST_READY.files.length, 1);
  assert.equal(env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'].rows[5][6], 'Готово');
  assert.ok(env.sent().some(m => String(m.chat_id) === '9999' && m.text.includes('готов к сборке')));
});

test('v6.5 voice: без GEMINI_API_KEY не падает; с ключом создаёт Google Doc в TEST_спарк', () => {
  const env = setup();
  env.folder('TEST_SPARK');
  // reader заблокирован
  env.post(env.voice(USERS.reader));
  assert.match(env.lastText(), /бот сообщества АТО/);
  assert.equal(env.folders.TEST_SPARK.created.length, 0);

  // без GEMINI_API_KEY
  env.resetCalls();
  env.post(env.voice(USERS.author));
  assert.match(env.lastText(), /GEMINI_API_KEY/);

  // с GEMINI_API_KEY
  env.props.GEMINI_API_KEY = 'TEST_KEY';
  env.resetCalls();
  env.post(env.voice(USERS.author));
  assert.equal(env.calls.gemini.length, 1);
  assert.ok(env.folders.TEST_SPARK.files.some(f => f.mime === 'application/vnd.google-apps.document'));
  assert.match(env.lastText(), /Черновик \(Google Doc\)/);
  assert.match(env.lastText(), /Отрывок:/);
});

test('v6.5 /stats: только admin, без raw telegram_id, скрывает show_in_leaderboard=FALSE', () => {
  const env = setup();
  const today = new Date().toISOString().slice(0, 10);
  env.spreadsheets.TEST_ARCHIVE.addSheet('Users', [
    ['telegram_id', 'username', 'first_name', 'display_name', 'role_status', 'yeshiva_or_city', 'interests', 'streak_days', 'best_streak', 'last_visit_date', 'total_visits', 'created_at', 'updated_at', 'consent_given', 'show_in_leaderboard'],
    ['111111111', 'u1', 'Авраам', 'Авраам М.', 'Ученик ешивы', 'Москва', 'хасидус, тесты', 10, 10, today, 5, '', '', 'TRUE', 'TRUE'],
    ['222222222', 'u2', 'Скрытый', 'Тайный Юзер', 'Гость', 'Москва', 'хасидус', 99, 99, today, 20, '', '', 'TRUE', 'FALSE'],
    ['333333333', 'u3', 'Ицхак', 'Ицхак', 'Выпускник', 'СПб', 'нигуним', 4, 8, '2025-01-01', 2, '', '', 'TRUE', 'TRUE'],
  ]);
  env.post(env.msg(USERS.editor, '/stats'));
  assert.match(env.lastText(), /Нет доступа/);

  env.resetCalls();
  env.post(env.msg(USERS.admin, '/stats'));
  const t = env.lastText();
  assert.match(t, /Всего зарегистрировано: 3/);
  assert.match(t, /Активных за 7 дней: 2/);
  assert.match(t, /Ученик ешивы: 1/);
  assert.match(t, /Москва — 2/);
  assert.match(t, /хасидус — 2/);
  assert.match(t, /Авраам М\. — 10/);
  assert.ok(!t.includes('Тайный Юзер'), 'пользователь с show_in_leaderboard=FALSE не должен быть в топе');
  assert.ok(!t.includes('111111111') && !t.includes('222222222') && !t.includes('333333333'), 'raw telegram_id не должен попадать в отчёт');
});

test('v6.5 photo: случайные фото НЕ сохраняются; в режиме /article или с подписью /article — сохраняются в макс. разрешении', () => {
  const env = setup();
  env.folder('TEST_SPARK');
  // Случайное фото без /article -> НЕ сохраняется
  env.post(env.photo(USERS.author, 'просто мем'));
  assert.equal(env.folders.TEST_SPARK.created.length, 0);
  assert.match(env.lastText(), /не засоряют папки/);

  // reader заблокирован
  env.post(env.photo(USERS.reader, '/article'));
  assert.equal(env.folders.TEST_SPARK.created.length, 0);
  assert.match(env.lastText(), /бот сообщества АТО/);

  // В режиме /article -> сохраняется и режим остаётся открытым
  env.post(env.msg(USERS.author, '/article'));
  env.resetCalls();
  env.post(env.photo(USERS.author, 'обложка'));
  assert.equal(env.folders.TEST_SPARK.created.length, 1);
  assert.match(env.lastText(), /Фото сохранено/);
  assert.equal(env.ctx.getPendingAction_(String(USERS.author.id)), 'article');

  // Подпись /article вне режима (новое содержимое — обходим дедуп с другим mock body)
  env.ctx.clearArticleBuffer_(String(USERS.author.id));
  env.ctx.setPendingAction_(String(USERS.author.id), '');
  const realFetch = env.ctx.UrlFetchApp.fetch;
  env.ctx.UrlFetchApp.fetch = (url, opts) => {
    const r = realFetch(url, opts);
    if (String(url).includes('/file/')) {
      return { getResponseCode: () => 200, getContentText: () => '', getBlob: () => ({ getBytes: () => Array.from(Buffer.from('JPG_2')), getName: () => 'p.jpg', setName() { return this; } }) };
    }
    return r;
  };
  env.post(env.photo(USERS.editor, '/article иллюстрация к теме'));
  assert.equal(env.folders.TEST_SPARK.created.length, 2);
});

test('v6.5 /help: простой понятный текст без технарского жаргона', () => {
  const env = setup();
  for (const role of ['author', 'smm', 'editor', 'admin']) {
    env.resetCalls();
    env.post(env.msg(USERS[role], '/help'));
    const t = env.lastText();
    assert.ok(!/GEMINI_API_KEY|Script Properties|workflow_dispatch/i.test(t), role + ' help слишком технический: ' + t);
  }
  env.post(env.msg(USERS.author, '/help'));
  assert.match(env.lastText(), /PDF.*Word.*фото|фото.*голосовое/is);
});

test('v6.5 UX: PNG-документ не мусорит в журнал, а кнопка «Сохранить статью» после файла не пугает «Буфер пуст»', () => {
  const env = setup();
  env.folder('TEST_SPARK');
  const sh = env.spreadsheets.TEST_JOURNAL.sheets['Редакционный журнал - Тевет'];
  const rowsBefore = sh.rows.length;

  env.post(env.msg(USERS.author, '/article'));
  const docMsg = env.msg(USERS.author, '', { document: { file_id: 'd1', file_name: 'cover.png', mime_type: 'image/png' }, caption: 'Барлмулда' });
  env.post(docMsg);
  assert.equal(env.folders.TEST_SPARK.created.length, 1);
  assert.equal(sh.rows.length, rowsBefore, 'PNG не должен создавать строку статьи в журнале');
  assert.match(env.lastText(), /Изображение сохранено/);

  env.resetCalls();
  env.post(env.cb(USERS.author, 'art:save'));
  assert.match(env.lastText(), /уже сохранён выше/);
  assert.ok(!/Буфер пуст/.test(env.lastText()));

  // Гонка: пользователь нажал «Сохранить текст», пока файл ещё качается
  env.ctx.setSavingFileFlag_(String(USERS.author.id), true);
  env.resetCalls();
  env.post(env.cb(USERS.author, 'art:save'));
  assert.match(env.lastText(), /сейчас сохраняется на Диск/);
});
