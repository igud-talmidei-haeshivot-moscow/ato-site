'use strict';
/**
 * Офлайн-харнес для scripts/gas_article_intake.gs.
 * Загружает боевой код в изолированный vm и подменяет ВСЕ сервисы Google/Telegram/GitHub
 * на in-memory заглушки. Реальных сетевых запросов нет. Любое обращение к ID, который
 * не начинается с "TEST_", бросает исключение (защита от случайного контакта с боевыми данными).
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const crypto = require('crypto');

const GAS_PATH = path.join(__dirname, '..', 'gas_article_intake.gs');
const SAFE_PREFIX = 'TEST_';

function noopProxy() {
  const p = new Proxy(function () {}, {
    get: (_t, prop) => (prop === 'then' ? undefined : p),
    apply: () => p,
  });
  return p;
}

function assertSafeId(kind, id) {
  if (!String(id).startsWith(SAFE_PREFIX)) {
    throw new Error('SAFETY: попытка открыть ' + kind + ' с нетестовым ID: ' + id);
  }
}

class MockRange {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValue() { return (this.sheet.rows[this.r - 1] || [])[this.c - 1] ?? ''; }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.rows[this.r - 1 + i] || [];
      out.push(Array.from({ length: this.nc }, (_, j) => row[this.c - 1 + j] ?? ''));
    }
    return out;
  }
  setValue(v) { this.setValues([[v]]); return this; }
  setValues(vals) {
    vals.forEach((rowVals, i) => {
      const idx = this.r - 1 + i;
      while (this.sheet.rows.length <= idx) this.sheet.rows.push([]);
      rowVals.forEach((v, j) => { this.sheet.rows[idx][this.c - 1 + j] = v; });
    });
    this.sheet.writes++;
    return this;
  }
  setBackground() { return this; }
  setFontWeight() { return this; }
  setFontColor() { return this; }
  setNote() { return this; }
}

class MockSheet {
  constructor(name, rows) { this.name = name; this.rows = rows || []; this.writes = 0; }
  getName() { return this.name; }
  getDataRange() {
    const w = Math.max(1, ...this.rows.map(r => r.length));
    return new MockRange(this, 1, 1, Math.max(1, this.rows.length), w);
  }
  getRange(r, c, nr = 1, nc = 1) { return new MockRange(this, r, c, nr, nc); }
  appendRow(row) { this.rows.push(row.slice()); this.writes++; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return Math.max(1, ...this.rows.map(r => r.length)); }
  setFrozenRows() {}
  setColumnWidth() {}
  autoResizeColumns() {}
}

class MockSpreadsheet {
  constructor(id) { this.id = id; this.sheets = {}; }
  getId() { return this.id; }
  getSheetByName(n) { return this.sheets[n] || null; }
  getSheets() { return Object.values(this.sheets); }
  insertSheet(n) { const s = new MockSheet(n); this.sheets[n] = s; return s; }
  addSheet(n, rows) { const s = new MockSheet(n, rows); this.sheets[n] = s; return s; }
}

class MockFile {
  constructor(name, id, mime, content, folderRef) {
    this.name = name; this.id = id; this.mime = mime; this.content = content || '';
    this.updated = new Date('2026-12-18T12:00:00Z'); this.trashed = false;
    this._folder = folderRef || null;
  }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return 'https://docs.google.com/document/d/' + this.id; }
  getLastUpdated() { return this.updated; }
  getMimeType() { return this.mime; }
  setName(n) { this.name = n; return this; }
  setTrashed(v) { this.trashed = v; return this; }
  moveTo(destFolder) {
    if (this._folder) {
      this._folder.files = this._folder.files.filter(f => f.id !== this.id);
    }
    destFolder.files.push(this);
    this._folder = destFolder;
    return this;
  }
}

function iter(list) {
  let i = 0;
  return { hasNext: () => i < list.length, next: () => list[i++] };
}

class MockFolder {
  constructor(id, name) { this.id = id; this.name = name || id; this.files = []; this.created = []; }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; }
  getFiles() { return iter(this.files.filter(f => !f.trashed)); }
  getFilesByType(mime) { return iter(this.files.filter(f => !f.trashed && f.mime === mime)); }
  createFile(a, b, c) {
    const name = typeof a === 'string' ? a : (a.getName ? a.getName() : 'blob');
    const f = new MockFile(name, this.id + '_f' + (this.files.length + 1), c || 'text/plain', typeof b === 'string' ? b : '', this);
    this.files.push(f); this.created.push(f);
    if (this._registry) this._registry[f.id] = f;
    return f;
  }
}

function createEnv(options = {}) {
  const calls = { telegram: [], github: [], gemini: [], blocked: [], other: [] };
  const props = Object.assign({
    TG_BOT_TOKEN: 'TEST:fake-token',
    ARCHIVE_SHEET_ID: 'TEST_ARCHIVE',
    JOURNAL_SHEET_ID: 'TEST_JOURNAL',
    SPARK_EDIT_FOLDER_ID: 'TEST_SPARK',
    PROOFREAD_FOLDER_ID: 'TEST_PROOFREAD',
    LAYOUT_FOLDER_ID: 'TEST_LAYOUT',
    READY_FOLDER_ID: 'TEST_READY',
    GITHUB_SYNC_PAT: 'TEST_PAT',
    GITHUB_REPOSITORY: 'test-org/test-repo',
  }, options.props || {});
  if (options.noPropOverrides) for (const k of options.noPropOverrides) delete props[k];

  const cacheStore = new Map();
  const spreadsheets = {};
  const folders = {};
  const filesById = {};
  const docs = {};

  function ss(id) {
    assertSafeId('Spreadsheet', id);
    if (!spreadsheets[id]) spreadsheets[id] = new MockSpreadsheet(id);
    return spreadsheets[id];
  }
  function folder(id) {
    assertSafeId('Folder', id);
    if (!folders[id]) {
      const f = new MockFolder(id);
      f._registry = filesById;
      folders[id] = f;
    }
    return folders[id];
  }

  const sandbox = {
    console: { log() {}, warn() {}, info() {}, error() {} },
    Date, JSON, Math, Object, Array, String, Number, Boolean, RegExp, Set, Map, Error, Promise, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: k => { delete props[k]; },
        getProperties: () => Object.assign({}, props),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => { cacheStore.set(k, String(v)); },
        remove: k => { cacheStore.delete(k); },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {}, tryLock: () => true }) },
    Logger: { log() {} },
    ContentService: {
      MimeType: { TEXT: 'TEXT', JSON: 'JSON' },
      createTextOutput: t => ({ text: t, setMimeType() { return this; }, getContent() { return t; } }),
    },
    MimeType: { GOOGLE_DOCS: 'application/vnd.google-apps.document', PDF: 'application/pdf', PLAIN_TEXT: 'text/plain' },
    SpreadsheetApp: { openById: ss, getActive: () => { throw new Error('SAFETY: getActive'); } },
    DriveApp: {
      getFolderById: folder,
      getFileById: id => {
        assertSafeId('File', id);
        if (!filesById[id]) throw new Error('SAFETY: файл не зарегистрирован в харнесе: ' + id);
        return filesById[id];
      },
    },
    DocumentApp: {
      openById: id => {
        const d = docs[id];
        if (!d) throw new Error('SAFETY: документ не зарегистрирован в харнесе: ' + id);
        return d;
      },
      create: name => {
        const id = 'TEST_CREATED_DOC_' + (Object.keys(docs).length + 1);
        const f = new MockFile(name, id, 'application/vnd.google-apps.document', '', null);
        filesById[id] = f;
        const doc = { text: '', setTextCalls: 0, saved: 0, getId: () => id };
        doc.getBody = () => ({ getText: () => doc.text, setText: t => { doc.text = t; doc.setTextCalls++; } });
        doc.saveAndClose = () => { doc.saved++; };
        docs[id] = doc;
        return doc;
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256', SHA_1: 'SHA_1' },
      computeDigest: (alg, bytes) => Array.from(crypto.createHash(alg === 'SHA_1' ? 'sha1' : 'sha256').update(Buffer.from(bytes)).digest()).map(b => (b > 127 ? b - 256 : b)),
      newBlob: (data, mime, name) => ({ getBytes: () => Array.from(Buffer.from(String(data))), getName: () => name || 'blob', getContentType: () => mime || 'text/plain' }),
      formatDate: (d, _tz, fmt) => {
        const p = n => String(n).padStart(2, '0');
        return String(fmt).replace('yyyy', d.getFullYear()).replace('MM', p(d.getMonth() + 1)).replace('dd', p(d.getDate()))
          .replace('HH', p(d.getHours())).replace('mm', p(d.getMinutes()));
      },
      sleep() {},
      getUuid: () => crypto.randomUUID(),
      base64Encode: s => Buffer.from(s).toString('base64'),
    },
    Session: { getScriptTimeZone: () => 'Europe/Moscow' },
    UrlFetchApp: {
      fetch: (url, opts = {}) => {
        const u = String(url);
        let body = {};
        try { body = opts.payload ? JSON.parse(opts.payload) : {}; } catch (e) { body = { raw: opts.payload }; }
        let respBody = { ok: true, result: {} };
        if (u.startsWith('https://api.telegram.org/botTEST:') || u.startsWith('https://api.telegram.org/file/botTEST:')) {
          const method = u.split('/').pop();
          calls.telegram.push({ method, ...body });
          if (method === 'getFile') respBody = { ok: true, result: { file_path: 'x' } };
          if (method === 'sendMessage') respBody = { ok: true, result: { message_id: 1 } };
        } else if (u.startsWith('https://api.telegram.org/')) {
          calls.blocked.push({ url: u.replace(/bot[^/]+/, 'bot<TOKEN>'), reason: 'non-test telegram token' });
          throw new Error('SAFETY: запрос к Telegram с нетестовым токеном');
        } else if (u.startsWith('https://api.github.com/')) {
          calls.github.push({ url: u, body });
          return { getResponseCode: () => 204, getContentText: () => '', getBlob: () => ({}) };
        } else if (u.startsWith('https://generativelanguage.googleapis.com/')) {
          calls.gemini.push({ url: u.replace(/key=[^&]+/, 'key=<KEY>'), body });
          respBody = { candidates: [{ content: { parts: [{ text: 'ok' }] } }] };
        } else {
          calls.blocked.push({ url: u, reason: 'host not allowed' });
          throw new Error('SAFETY: заблокирован запрос к ' + u);
        }
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify(respBody), getBlob: () => ({ getBytes: () => Array.from(Buffer.from('OGG_AUDIO')), getName: () => 'voice.ogg', setName() { return this; } }) };
      },
    },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => noopProxy(), deleteTrigger() {}, getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/TEST/exec' }) },
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const src = fs.readFileSync(GAS_PATH, 'utf8');
  new vm.Script(src, { filename: 'gas_article_intake.gs' }).runInContext(ctx);
  // константы (const) не попадают в global — достаём явно
  vm.runInContext('this.__consts = { OWNER_USER_ID, APP_VERSION, VALID_ROLES, POST_WIZARD_TYPES, DEFAULT_ARCHIVE_SHEET_ID, DEFAULT_JOURNAL_SHEET_ID, DEFAULT_SPARK_FOLDER_ID, DEFAULT_PROOFREAD_FOLDER_ID, DEFAULT_LAYOUT_FOLDER_ID, DEFAULT_READY_FOLDER_ID, ALLOWLIST_SHEET_NAME, JOURNAL_SHEET_NAME };', ctx);

  const consts = ctx.__consts;
  const api = {
    ctx, calls, props, consts, cacheStore, spreadsheets, folders, docs,
    ss, folder,
    /** Лист Bot_Allowed_Users с набором тестовых пользователей. */
    seedAllowlist(users) {
      const s = ss('TEST_ARCHIVE');
      s.sheets[consts.ALLOWLIST_SHEET_NAME] = new MockSheet(consts.ALLOWLIST_SHEET_NAME,
        [['user_id', 'username', 'name', 'enabled', 'role', 'note']].concat(
          users.map(u => [u.id, u.username || '', u.name || '', u.enabled === undefined ? 'TRUE' : u.enabled, u.role, ''])));
      ctx.clearAllowlistCache_();
    },
    /** Тестовый «Редакционный журнал». */
    seedJournal(articles) {
      const s = ss('TEST_JOURNAL');
      const rows = [[], [], [], [], ['№', 'Рубрика', 'Название', 'Автор', 'Дедлайн', 'Дата выхода', 'Статус', 'Примечание', 'Ссылка на PDF']];
      articles.forEach((a, i) => rows.push([i + 1, a.rubric || '', a.title, a.author || '', a.deadline || '', '', a.status || '', '', '']));
      s.sheets[consts.JOURNAL_SHEET_NAME] = new MockSheet(consts.JOURNAL_SHEET_NAME, rows);
      return s.sheets[consts.JOURNAL_SHEET_NAME];
    },
    /** Mock Google Doc в папке. Фиксирует, сколько раз вызван setText (потеря форматирования). */
    addDoc(folderId, name, text) {
      const f = folder(folderId);
      const file = new MockFile(name, folderId + '_doc' + (f.files.length + 1), consts && ctx.MimeType.GOOGLE_DOCS, '', f);
      f.files.push(file);
      filesById[file.id] = file;
      const doc = { text, setTextCalls: 0, saved: 0 };
      doc.getBody = () => ({ getText: () => doc.text, setText: t => { doc.text = t; doc.setTextCalls++; } });
      doc.saveAndClose = () => { doc.saved++; };
      docs[file.id] = doc;
      return { file, doc };
    },
    resetCalls() { for (const k of Object.keys(calls)) calls[k].length = 0; },
    sent() { return calls.telegram.filter(c => c.method === 'sendMessage'); },
    lastText() { const s = api.sent(); return s.length ? s[s.length - 1].text : ''; },
    /** Отправить update через doPost (как реальный webhook). */
    post(update) {
      return ctx.doPost({ postData: { contents: JSON.stringify(update) } });
    },
    msg(from, text, extra = {}) {
      api._uid = (api._uid || 1000) + 1;
      return { update_id: api._uid, message: Object.assign({ message_id: api._uid, date: 1, chat: { id: from.id, type: 'private' }, from: { id: from.id, username: from.username, first_name: from.name || 'T' }, text }, extra) };
    },
    voice(from, fileId = 'v_file_1') {
      api._uid = (api._uid || 1000) + 1;
      return { update_id: api._uid, message: { message_id: api._uid, date: 1, chat: { id: from.id, type: 'private' }, from: { id: from.id, username: from.username, first_name: from.name || 'T' }, voice: { file_id: fileId, mime_type: 'audio/ogg', duration: 5 } } };
    },
    photo(from, caption = '', fileId = 'p_hi_1') {
      api._uid = (api._uid || 1000) + 1;
      return { update_id: api._uid, message: { message_id: api._uid, date: 1, chat: { id: from.id, type: 'private' }, from: { id: from.id, username: from.username, first_name: from.name || 'T' }, caption, photo: [{ file_id: 'p_lo', width: 90, height: 90 }, { file_id: fileId, width: 1280, height: 960 }] } };
    },
    cb(from, data) {
      api._uid = (api._uid || 1000) + 1;
      return { update_id: api._uid, callback_query: { id: 'cb' + api._uid, from: { id: from.id, username: from.username, first_name: from.name || 'T' }, data, message: { message_id: api._uid, chat: { id: from.id, type: 'private' } } } };
    },
  };
  return api;
}

const USERS = {
  admin: { id: 8799770197, username: 'test_admin', name: 'Админ' },
  editor: { id: 2002, username: 'test_editor', name: 'Редактор' },
  author: { id: 3003, username: 'test_author', name: 'Автор' },
  smm: { id: 4004, username: 'test_smm', name: 'СММ' },
  reader: { id: 5005, username: 'test_reader', name: 'Читатель' },
};

module.exports = { createEnv, USERS, MockSheet, GAS_PATH };
