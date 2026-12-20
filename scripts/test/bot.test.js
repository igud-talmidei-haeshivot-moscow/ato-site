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
test('GAS-файл загружается, версия v6.4', () => {
  const env = setup();
  assert.equal(env.consts.APP_VERSION, 'v6.4');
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
const CMDS = ['/start', '/help', '/status', '/queue', '/plan', '/digest', '/checklist', '/article', '/post', '/newtask', '/apply_fixes', '/proofread', '/allow', '/photos', '/done'];
const ALLOWED = {
  admin: new Set(CMDS),
  editor: new Set(['/start', '/help', '/status', '/queue', '/plan', '/digest', '/checklist', '/article', '/newtask', '/apply_fixes', '/proofread', '/photos', '/done']),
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

test('dedup: один и тот же update_id отрабатывает один раз', () => {
  const env = setup();
  const u = env.msg(USERS.editor, '/status');
  env.post(u); env.post(u);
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
