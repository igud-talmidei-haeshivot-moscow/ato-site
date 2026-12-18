/**
 * АТО БОТ (v6.2_ux) — мгновенный Telegram webhook в Google Apps Script (<1 сек).
 *
 * Возможности v6.2_ux:
 * - Ролевой доступ (RBAC) через лист Bot_Allowed_Users в АТО_Архив_Сайта:
 *   user_id | username | name | enabled | role | note
 *   • admin  (Moti, fallback admin для 8799770197) — полный доступ ко всем функциям, /allow, /post, /plan, /digest, переносам и смене статусов.
 *   • editor (Редактор) — статьи (/article, /done, /cancel), фото (/photos), очередь (/queue), план (/plan, смена статусов, переносы cb:mv:*), /digest и ℹ️ Статус (без /allow и /post).
 *   • author — только 📝 Прислать статью (/article, /done, /cancel), 🖼 Подобрать фото (/photos) и ℹ️ Статус.
 *   • smm    — только 📣 Сделать пост (/post) и ℹ️ Статус.
 *   • Динамическое меню /start и /menu показывает ТОЛЬКО кнопки, разрешённые роли.
 *   • Команда /allow <user_id_or_@username> [admin|editor|author|smm] [Имя] (по умолчанию author) с мгновенным сбросом кеша.
 * - Автоматизация редакционного журнала «Редакционный_журнал_Тевет»:
 *   • При сохранении статьи через /article в «редакция спарка» добавляет/обновляет строку со статусом «На редактуре»,
 *     именем автора из Bot_Allowed_Users и ссылкой Drive в «Примечание от автора».
 *   • При переносе кнопкой «📤 В «На вёрстку»» обновляет статус подходящей строки на «На дизайне».
 *   • При смене статуса на «Опубликовано» (если есть ссылка на PDF/Drive) синхронизирует строку в Site_Export без дубликатов.
 *   • 📊 План выпуска (/plan, admin) — статистика готовности выпуска + inline-кнопки смены статуса любой статьи.
 *   • sendDeadlineDigest() + /digest (admin) — сводка по статьям в «Черновик / Идея» и «В работе».
 * - Сохранена защита v4_final/v5_pro: пост-ответный update_id dedup (TTL 3600s, только после 2xx и не на блокировках),
 *   без перезаписи LAST_DEBUG при dedup_already_replied, SHA-256 дедуп файлов (3 часа), только ЛС по умолчанию,
 *   showLastDebug(), testSendStatusNow(), setupWebhook() с drop_pending_updates: true и setMyCommands.
 */

const APP_VERSION = 'v6.2_ux';
const OWNER_USER_ID = '8799770197';

const DEFAULT_SPARK_FOLDER_ID = '1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw';  // редакция спарка
const DEFAULT_LAYOUT_FOLDER_ID = '1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR'; // На вёрстку
const DEFAULT_READY_FOLDER_ID = '1TlOSUxcJRKatSFxNaMhJJiMG28JiQyk6';  // Готово к сборке (Льву)
const DEFAULT_ARCHIVE_SHEET_ID = '1LfdjFX7AtPS-s8mzWMTcWnDHw6ABnSsO6uHakRDrdG4'; // АТО_Архив_Сайта
const DEFAULT_JOURNAL_SHEET_ID = '1JCzB_e1glO-MkKuDXZFvrGXX_VCIRVkpNme-n6Xg_uk'; // Редакционный_журнал_Тевет
const ALLOWLIST_SHEET_NAME = 'Bot_Allowed_Users';
const ALLOWLIST_CACHE_KEY = 'tg_allowlist_sheet_v2';
const JOURNAL_SHEET_NAME = 'Редакционный журнал - Тевет';
const SITE_EXPORT_SHEET_NAME = 'Site_Export';
const ATO_SITE_URL = 'https://igud-talmidei-haeshivot-moscow.github.io/ato-site/';

const DEFAULT_GITHUB_REPO = 'igud-talmidei-haeshivot-moscow/ato-site';
const FIND_PHOTOS_WORKFLOW = 'find-photos.yml';
const TG_DRAFTS_WORKFLOW = 'tg-drafts.yml';

const BTN_ARTICLE = '📝 Прислать статью';
const BTN_PHOTOS = '🖼 Подобрать фото для статьи';
const BTN_POST = '📣 Сделать пост';
const BTN_QUEUE = '📂 Что в работе';
const BTN_PLAN = '📊 План выпуска';
const BTN_DIGEST = '⏰ Дедлайны';
const BTN_ALLOW_HELP = '👥 Добавить доступ';
const BTN_STATUS = 'ℹ️ Статус';
const BTN_HELP = '❓ Как пользоваться';

const ROLE_ADMIN = 'admin';
const ROLE_EDITOR = 'editor';
const ROLE_AUTHOR = 'author';
const ROLE_SMM = 'smm';
const VALID_ROLES = { admin: true, editor: true, author: true, smm: true };
const ROLE_LABELS = {
  admin: 'администратор',
  editor: 'редактор',
  author: 'автор',
  smm: 'SMM',
};

const JOURNAL_STATUS_CODES = [
  { code: 'd', label: 'Черновик / Идея' },
  { code: 'w', label: 'В работе' },
  { code: 'e', label: 'На редактуре' },
  { code: 'l', label: 'На дизайне' },
  { code: 'p', label: 'Опубликовано' },
];

const STATUS_BY_CODE = {
  d: 'Черновик / Идея',
  w: 'В работе',
  e: 'На редактуре',
  l: 'На дизайне',
  p: 'Опубликовано',
};

const PENDING_TTL_SECONDS = 1800;       // 30 минут
const ARTICLE_BUF_TTL_SECONDS = 1800;   // 30 минут
const DEDUP_TTL_SECONDS = 10800;        // 3 часа (SHA-256 контента)
const UPDATE_DEDUP_TTL_SECONDS = 3600;  // 1 час (пост-ответный update_id dedup)
const ALLOWLIST_CACHE_TTL_SECONDS = 60; // 60 сек кеш листа Bot_Allowed_Users
const MIN_ARTICLE_TEXT_LEN = 10;
const CHARS_PER_PRINT_PAGE = 2300;
const MAX_BUFFER_CHARS = 85000;

const ROUTING_TAGS = ['#навёрстку', '#наверстку', '#финал'];

// ============================================================================
// Точки входа Web App
// ============================================================================

function doPost(e) {
  const dbg = initDebugCtx_();
  try {
    dbg.hasPostData = Boolean(e && e.postData && e.postData.contents);
    const raw = dbg.hasPostData ? e.postData.contents : '';
    if (!raw) {
      setDebugBranch_('empty_body');
      flushDebug_();
      return okText_('ok');
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch (parseErr) {
      setDebugBranch_('invalid_json', { error: String(parseErr) });
      flushDebug_();
      return okText_('ok');
    }

    if (payload && typeof payload === 'object') {
      dbg.keys = Object.keys(payload);
    }

    // 1. Live Telegram webhook update
    if (
      payload &&
      typeof payload === 'object' &&
      payload.update_id !== undefined &&
      (payload.message || payload.callback_query)
    ) {
      const srcMsg = payload.message || (payload.callback_query && payload.callback_query.message) || {};
      const srcChat = srcMsg.chat || {};
      const srcFrom = (payload.callback_query ? payload.callback_query.from : srcMsg.from) || {};
      dbg.chatType = srcChat.type !== undefined ? String(srcChat.type) : '';
      dbg.chatId = srcChat.id !== undefined ? String(srcChat.id) : '';
      dbg.fromId = srcFrom.id !== undefined ? String(srcFrom.id) : '';
      dbg.fromUsername = srcFrom.username ? String(srcFrom.username) : '';
      dbg.text = String(
        payload.callback_query
          ? ('cb:' + (payload.callback_query.data || ''))
          : (srcMsg.text || srcMsg.caption || (srcMsg.document ? '[document]' : ''))
      ).slice(0, 60);

      if (hasProcessedUpdate_(payload.update_id)) {
        setDebugBranch_('dedup_already_replied');
        // Не перезаписываем LAST_DEBUG при dedup_already_replied, чтобы не затирать важные события.
        return okText_('ok');
      }

      handleTelegramUpdate_(payload);

      // Помечаем update_id ТОЛЬКО ПОСЛЕ успешного ответа Telegram и НЕ на блокировках/ошибках
      const skipMarkBranches = {
        ignored_group: true,
        blocked_allowlist: true,
        cb_ignored_group: true,
        cb_blocked_allowlist: true,
        dedup_already_replied: true,
        error: true,
      };
      const tgOk = dbg.tgApiCode !== null && dbg.tgApiCode >= 200 && dbg.tgApiCode < 300;
      if (tgOk && !skipMarkBranches[dbg.branch]) {
        markUpdateProcessed_(payload.update_id);
      }

      flushDebug_();
      return okText_('ok');
    }

    // 2. Legacy direct upload fallback: { fileName, contentBase64 | content, folderId }
    if (payload && typeof payload === 'object' && payload.fileName) {
      setDebugBranch_('legacy_upload');
      flushDebug_();
      return handleLegacyUpload_(payload);
    }

    setDebugBranch_('unknown_payload');
    flushDebug_();
    return okText_('ok');
  } catch (err) {
    setDebugBranch_('error', { error: (err && err.stack ? String(err.stack) : String(err)).slice(0, 500) });
    flushDebug_();
    console.error('doPost fatal error:', err);
    return okText_('ok');
  }
}

function doGet() {
  const cfg = getConfig_();
  return jsonOutput_({
    ok: true,
    version: APP_VERSION,
    service: 'ATO Telegram Webhook',
    mode: 'webhook',
    hasBotToken: Boolean(cfg.botToken),
    hasGithubToken: Boolean(cfg.ghToken),
    allowlistEnabled: cfg.allowlistEnabled,
    journalSheetId: cfg.journalSheetId,
    repo: cfg.repo,
  });
}

// ============================================================================
// Хелперы настройки и диагностики
// ============================================================================

function setupWebhook() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  if (!cfg.webAppUrl) throw new Error('Не задано свойство скрипта WEB_APP_URL');

  const whRes = tgApi_(cfg.botToken, 'setWebhook', {
    url: cfg.webAppUrl,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true,
  });
  console.log('setWebhook:', JSON.stringify(whRes));

  const cmdRes = tgApi_(cfg.botToken, 'setMyCommands', {
    commands: [
      { command: 'start', description: 'Открыть меню АТО БОТ' },
      { command: 'menu', description: 'Показать меню действий' },
      { command: 'article', description: 'Прислать статью (1 или несколько частей)' },
      { command: 'done', description: 'Сохранить собранную статью на Диск' },
      { command: 'cancel', description: 'Отменить текущее действие' },
      { command: 'photos', description: 'Подобрать фото для статьи' },
      { command: 'post', description: 'Сделать черновик поста в Telegram' },
      { command: 'queue', description: 'Что сейчас в работе (папки)' },
      { command: 'plan', description: 'План выпуска (админ)' },
      { command: 'digest', description: 'Сводка по дедлайнам (админ)' },
      { command: 'status', description: 'Статус бота, роль и Telegram ID' },
      { command: 'allow', description: 'Добавить/обновить доступ (админ)' },
    ],
  });
  console.log('setMyCommands:', JSON.stringify(cmdRes));

  return { version: APP_VERSION, webhook: whRes, commands: cmdRes };
}

function webhookInfo() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  const info = tgApi_(cfg.botToken, 'getWebhookInfo', {});
  console.log('getWebhookInfo:', JSON.stringify(info, null, 2));
  return info;
}

function removeWebhook() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  const res = tgApi_(cfg.botToken, 'deleteWebhook', { drop_pending_updates: false });
  console.log('deleteWebhook:', JSON.stringify(res));
  return res;
}

let LAST_DEBUG_CTX_ = null;

function initDebugCtx_() {
  LAST_DEBUG_CTX_ = {
    ver: APP_VERSION,
    ts: new Date().toISOString(),
    hasPostData: false,
    keys: [],
    chatType: '',
    chatId: '',
    fromId: '',
    fromUsername: '',
    text: '',
    branch: 'init',
    tgApiCode: null,
    tgApiBody: '',
    error: '',
  };
  return LAST_DEBUG_CTX_;
}

function setDebugBranch_(branch, extra) {
  if (!LAST_DEBUG_CTX_) return;
  LAST_DEBUG_CTX_.branch = branch;
  if (extra && typeof extra === 'object') {
    Object.keys(extra).forEach(function(k) {
      LAST_DEBUG_CTX_[k] = extra[k];
    });
  }
}

function flushDebug_() {
  if (!LAST_DEBUG_CTX_) return;
  if (LAST_DEBUG_CTX_.branch === 'dedup_already_replied') return;
  try {
    PropertiesService.getScriptProperties().setProperty(
      'LAST_DEBUG',
      JSON.stringify(LAST_DEBUG_CTX_).slice(0, 8000)
    );
  } catch (e) {
    console.error('flushDebug_ error:', e);
  }
}

function showLastDebug() {
  const raw = PropertiesService.getScriptProperties().getProperty('LAST_DEBUG');
  Logger.log(raw || 'LAST_DEBUG пуст.');
  return raw;
}

function testSendStatusNow() {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    Logger.log('ERROR: Не задано свойство TG_BOT_TOKEN');
    return { ok: false, error: 'missing TG_BOT_TOKEN' };
  }
  const dbg = initDebugCtx_();
  dbg.branch = 'manual_test_send';
  const res = tgSendMessage_(
    cfg,
    OWNER_USER_ID,
    '✅ Тест связи АТО БОТ (' + APP_VERSION + ') прошёл успешно!',
    null,
    buildMenuInlineKeyboard_(ROLE_ADMIN)
  );
  Logger.log('HTTP=' + dbg.tgApiCode + ' BODY=' + dbg.tgApiBody);
  flushDebug_();
  return { httpCode: dbg.tgApiCode, body: dbg.tgApiBody, result: res };
}

// ============================================================================
// Конфигурация, Allowlist и RBAC (Script Properties + Bot_Allowed_Users)
// ============================================================================

function normalizeRole_(raw) {
  const r = String(raw || '').trim().toLowerCase();
  if (r === 'admin' || r === 'админ' || r === 'владелец' || r === 'owner') return ROLE_ADMIN;
  if (r === 'editor' || r === 'редактор') return ROLE_EDITOR;
  if (r === 'smm' || r === 'смм') return ROLE_SMM;
  if (r === 'author' || r === 'автор') return ROLE_AUTHOR;
  return ROLE_AUTHOR;
}

function getRoleLabel_(role) {
  return ROLE_LABELS[role] || ROLE_LABELS[ROLE_AUTHOR];
}

function canUseAction_(role, action) {
  const r = VALID_ROLES[role] ? role : ROLE_AUTHOR;
  if (r === ROLE_ADMIN) return true;
  if (r === ROLE_EDITOR) {
    return action === 'article' || action === 'done' || action === 'cancel' || action === 'photos' || action === 'queue' || action === 'plan' || action === 'plan_status' || action === 'move' || action === 'digest' || action === 'status';
  }
  if (r === ROLE_AUTHOR) {
    return action === 'article' || action === 'done' || action === 'cancel' || action === 'photos' || action === 'status';
  }
  if (r === ROLE_SMM) {
    return action === 'post' || action === 'cancel' || action === 'status';
  }
  return false;
}

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  const getProp = function(key, fallback) {
    const val = props.getProperty(key);
    return (val !== null && val !== undefined && String(val).trim() !== '')
      ? String(val).trim()
      : (fallback || '');
  };

  const botToken = getProp('TG_BOT_TOKEN') || getProp('TELEGRAM_BOT_TOKEN');
  const ghToken = getProp('GITHUB_SYNC_PAT') || getProp('SYNC_PAT') || getProp('GH_TOKEN');
  const archiveSheetId = getProp('ARCHIVE_SHEET_ID', DEFAULT_ARCHIVE_SHEET_ID);
  const journalSheetId = getProp('JOURNAL_SHEET_ID', DEFAULT_JOURNAL_SHEET_ID);
  const envAllowed = parseAllowedUsers_(getProp('TG_ALLOWED_USERS'));
  const sheetAllowed = loadSheetAllowlist_(archiveSheetId);

  const ids = new Set();
  const usernames = new Set();
  const userRoles = {};
  const userNames = {};

  // Переносим роли и имена из Sheets (приоритет над env)
  Object.keys(sheetAllowed.userRoles || {}).forEach(function(k) {
    userRoles[k] = sheetAllowed.userRoles[k];
  });
  Object.keys(sheetAllowed.userNames || {}).forEach(function(k) {
    userNames[k] = sheetAllowed.userNames[k];
  });

  envAllowed.ids.forEach(function(x) { ids.add(x); });
  envAllowed.usernames.forEach(function(x) { usernames.add(x); });
  sheetAllowed.ids.forEach(function(x) { ids.add(x); });
  sheetAllowed.usernames.forEach(function(x) { usernames.add(x); });

  // Владелец никогда не блокируется и всегда admin
  ids.add(OWNER_USER_ID);
  userRoles['id:' + OWNER_USER_ID] = ROLE_ADMIN;

  return {
    botToken: botToken,
    webAppUrl: getProp('WEB_APP_URL'),
    ghToken: ghToken,
    repo: getProp('GITHUB_REPOSITORY', DEFAULT_GITHUB_REPO),
    sparkFolderId: getProp('SPARK_EDIT_FOLDER_ID', DEFAULT_SPARK_FOLDER_ID),
    layoutFolderId: getProp('LAYOUT_FOLDER_ID', DEFAULT_LAYOUT_FOLDER_ID),
    readyFolderId: getProp('READY_FOLDER_ID', DEFAULT_READY_FOLDER_ID),
    archiveSheetId: archiveSheetId,
    journalSheetId: journalSheetId,
    allowedChatId: getProp('TG_INTAKE_CHAT_ID'),
    allowedIds: ids,
    allowedUsernames: usernames,
    userRoles: userRoles,
    userNames: userNames,
    allowlistEnabled: (envAllowed.ids.size + envAllowed.usernames.size + sheetAllowed.ids.size + sheetAllowed.usernames.size) > 0,
    sheetAllowlistCount: sheetAllowed.count,
    sheetAllowlistOk: sheetAllowed.ok,
  };
}

function findAllowlistColumns_(headerRow) {
  const cols = {
    user_id: 0,
    username: 1,
    name: 2,
    enabled: 3,
    role: -1,
    note: 4,
  };
  if (!Array.isArray(headerRow)) return cols;
  headerRow.forEach(function(cell, idx) {
    const h = String(cell || '').trim().toLowerCase();
    if (h === 'user_id' || h === 'userid' || h === 'id') cols.user_id = idx;
    else if (h === 'username' || h === 'user') cols.username = idx;
    else if (h === 'name' || h === 'имя') cols.name = idx;
    else if (h === 'enabled' || h === 'активен') cols.enabled = idx;
    else if (h === 'role' || h === 'роль') cols.role = idx;
    else if (h === 'note' || h === 'примечание') cols.note = idx;
  });
  return cols;
}

function loadSheetAllowlist_(spreadsheetId) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(ALLOWLIST_CACHE_KEY);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      return {
        ids: new Set(parsed.ids || []),
        usernames: new Set(parsed.usernames || []),
        userRoles: parsed.userRoles || {},
        userNames: parsed.userNames || {},
        count: parsed.count || 0,
        ok: Boolean(parsed.ok),
      };
    } catch (e) {
      // ignore malformed cache
    }
  }

  const ids = new Set();
  const usernames = new Set();
  const userRoles = {};
  const userNames = {};
  let count = 0;
  let ok = false;

  try {
    if (typeof SpreadsheetApp !== 'undefined' && spreadsheetId) {
      const ss = SpreadsheetApp.openById(spreadsheetId);
      const sheet = ss.getSheetByName(ALLOWLIST_SHEET_NAME);
      if (sheet) {
        const rows = sheet.getDataRange().getValues();
        const cols = findAllowlistColumns_(rows[0] || []);
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          const uid = String(row[cols.user_id] !== undefined ? row[cols.user_id] : '').trim();
          const uname = String(row[cols.username] !== undefined ? row[cols.username] : '').trim().replace(/^@+/, '').toLowerCase();
          const displayName = String(row[cols.name] !== undefined ? row[cols.name] : '').trim();
          const enabledRaw = String(row[cols.enabled] !== undefined ? row[cols.enabled] : '').trim().toUpperCase();
          const isEnabled = enabledRaw === 'TRUE' || enabledRaw === 'YES' || enabledRaw === '1' || enabledRaw === 'ДА';
          if (!isEnabled) continue;

          const roleRaw = cols.role >= 0 ? row[cols.role] : (uid === OWNER_USER_ID ? ROLE_ADMIN : ROLE_AUTHOR);
          const role = uid === OWNER_USER_ID ? ROLE_ADMIN : normalizeRole_(roleRaw);

          if (/^-?\d+$/.test(uid)) {
            ids.add(uid);
            userRoles['id:' + uid] = role;
            if (displayName) userNames['id:' + uid] = displayName;
            count++;
          } else if (uname) {
            usernames.add(uname);
            userRoles['u:' + uname] = role;
            if (displayName) userNames['u:' + uname] = displayName;
            count++;
          }
          if (uname) {
            usernames.add(uname);
            if (!userRoles['u:' + uname]) userRoles['u:' + uname] = role;
            if (displayName && !userNames['u:' + uname]) userNames['u:' + uname] = displayName;
          }
        }
        ok = true;
      }
    }
  } catch (err) {
    console.error('loadSheetAllowlist_ error:', err);
  }

  try {
    cache.put(ALLOWLIST_CACHE_KEY, JSON.stringify({
      ids: Array.from(ids),
      usernames: Array.from(usernames),
      userRoles: userRoles,
      userNames: userNames,
      count: count,
      ok: ok,
    }), ALLOWLIST_CACHE_TTL_SECONDS);
  } catch (e) {
    // ignore cache error
  }

  return { ids: ids, usernames: usernames, userRoles: userRoles, userNames: userNames, count: count, ok: ok };
}

function clearAllowlistCache_() {
  try {
    const cache = CacheService.getScriptCache();
    cache.remove(ALLOWLIST_CACHE_KEY);
    cache.remove('tg_allowlist_sheet_v1');
  } catch (e) {
    // ignore
  }
}

function upsertAllowedUser_(cfg, targetRaw, roleArg, nameArg) {
  const token = String(targetRaw || '').trim();
  let uid = '';
  let uname = '';
  if (/^-?\d+$/.test(token)) {
    uid = token;
  } else if (token) {
    uname = '@' + token.replace(/^@+/, '');
  } else {
    throw new Error('Укажите user_id или @username');
  }
  const role = uid === OWNER_USER_ID ? ROLE_ADMIN : normalizeRole_(roleArg || ROLE_AUTHOR);
  const cleanName = String(nameArg || '').trim();

  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  let sheet = ss.getSheetByName(ALLOWLIST_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ALLOWLIST_SHEET_NAME);
    sheet.appendRow(['user_id', 'username', 'name', 'enabled', 'role', 'note']);
  }

  const rows = sheet.getDataRange().getValues();
  let cols = findAllowlistColumns_(rows[0] || []);
  // Гарантируем колонку role в заголовке (по схеме user_id | username | name | enabled | role | note)
  if (cols.role < 0) {
    const newHeader = ['user_id', 'username', 'name', 'enabled', 'role', 'note'];
    sheet.getRange(1, 1, 1, newHeader.length).setValues([newHeader]);
    cols = findAllowlistColumns_(newHeader);
  }

  const normTargetUname = uname.replace(/^@+/, '').toLowerCase();
  let matchedRowIdx = -1;
  for (let i = 1; i < rows.length; i++) {
    const rUid = String(rows[i][cols.user_id] !== undefined ? rows[i][cols.user_id] : '').trim();
    const rUname = String(rows[i][cols.username] !== undefined ? rows[i][cols.username] : '').trim().replace(/^@+/, '').toLowerCase();
    if ((uid && rUid === uid) || (normTargetUname && rUname === normTargetUname)) {
      matchedRowIdx = i + 1; // 1-based sheet row
      break;
    }
  }

  if (matchedRowIdx > 0) {
    if (uid) sheet.getRange(matchedRowIdx, cols.user_id + 1).setValue(uid);
    if (uname) sheet.getRange(matchedRowIdx, cols.username + 1).setValue(uname);
    if (cleanName) sheet.getRange(matchedRowIdx, cols.name + 1).setValue(cleanName);
    sheet.getRange(matchedRowIdx, cols.enabled + 1).setValue('TRUE');
    sheet.getRange(matchedRowIdx, cols.role + 1).setValue(role);
    clearAllowlistCache_();
    return { userId: uid, username: uname, name: cleanName, role: role, updated: true };
  }

  const newRow = ['', '', '', '', '', ''];
  newRow[cols.user_id] = uid;
  newRow[cols.username] = uname;
  newRow[cols.name] = cleanName;
  newRow[cols.enabled] = 'TRUE';
  newRow[cols.role] = role;
  newRow[cols.note >= 0 ? cols.note : 5] = 'Добавлен через /allow';
  sheet.appendRow(newRow);
  clearAllowlistCache_();
  return { userId: uid, username: uname, name: cleanName, role: role, updated: false };
}

function parseAllowedUsers_(raw) {
  const ids = new Set();
  const usernames = new Set();
  if (!raw) return { ids: ids, usernames: usernames };
  String(raw).split(/[,;\s]+/).forEach(function(part) {
    const token = part.trim();
    if (!token) return;
    if (/^-?\d+$/.test(token)) {
      ids.add(token);
    } else {
      const uname = token.replace(/^@+/, '').toLowerCase();
      if (uname) usernames.add(uname);
    }
  });
  return { ids: ids, usernames: usernames };
}

function getUserAccess_(sender, cfg) {
  if (!sender || typeof sender !== 'object') {
    return { allowed: false, role: ROLE_AUTHOR, name: '' };
  }
  const uid = sender.id !== undefined ? String(sender.id).trim() : '';
  const uname = sender.username ? String(sender.username).trim().replace(/^@+/, '').toLowerCase() : '';
  if (uid === OWNER_USER_ID) {
    const ownerName = (cfg.userNames && (cfg.userNames['id:' + uid] || (uname && cfg.userNames['u:' + uname]))) || '';
    return { allowed: true, role: ROLE_ADMIN, name: ownerName };
  }

  const allowed = !cfg.allowlistEnabled ||
    (uid && cfg.allowedIds.has(uid)) ||
    (uname && cfg.allowedUsernames.has(uname));

  if (!allowed) {
    return { allowed: false, role: ROLE_AUTHOR, name: '' };
  }

  const role = (uid && cfg.userRoles && cfg.userRoles['id:' + uid]) ||
    (uname && cfg.userRoles && cfg.userRoles['u:' + uname]) ||
    ROLE_AUTHOR;
  const name = (uid && cfg.userNames && cfg.userNames['id:' + uid]) ||
    (uname && cfg.userNames && cfg.userNames['u:' + uname]) ||
    '';
  return { allowed: true, role: role, name: name };
}

function isUserAllowed_(sender, cfg) {
  return getUserAccess_(sender, cfg).allowed;
}

function shouldProcessChat_(chat, cfg) {
  if (!chat || typeof chat !== 'object') return false;
  const chatId = chat.id !== undefined ? String(chat.id) : '';
  const chatType = chat.type ? String(chat.type) : '';
  if (cfg.allowedChatId) return chatId === cfg.allowedChatId;
  return chatType === 'private';
}

function getDisplayAuthorName_(sender, cfg) {
  const access = getUserAccess_(sender, cfg);
  if (access.name) return access.name;
  return extractAuthor_(sender);
}

// ============================================================================
// Утилиты кеша, хеширования, буфера статей и строк
// ============================================================================

function okText_(txt) {
  return ContentService.createTextOutput(txt || 'ok').setMimeType(ContentService.MimeType.TEXT);
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function hasProcessedUpdate_(updateId) {
  return Boolean(CacheService.getScriptCache().get('tg_upd_' + String(updateId)));
}

function markUpdateProcessed_(updateId) {
  CacheService.getScriptCache().put('tg_upd_' + String(updateId), '1', UPDATE_DEDUP_TTL_SECONDS);
}

function sha256Hex_(inputBytesOrString) {
  const bytes = typeof inputBytesOrString === 'string'
    ? Utilities.newBlob(inputBytesOrString).getBytes()
    : inputBytesOrString;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return digest.map(function(b) {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function isDuplicateContent_(hashHex) {
  return Boolean(CacheService.getScriptCache().get('tg_hash_' + hashHex.slice(0, 40)));
}

function markContentProcessed_(hashHex) {
  CacheService.getScriptCache().put('tg_hash_' + hashHex.slice(0, 40), '1', DEDUP_TTL_SECONDS);
}

function setPendingAction_(userKey, action) {
  const cache = CacheService.getScriptCache();
  const key = 'tg_pend_' + String(userKey);
  if (!action) cache.remove(key);
  else cache.put(key, String(action), PENDING_TTL_SECONDS);
}

function getPendingAction_(userKey) {
  return CacheService.getScriptCache().get('tg_pend_' + String(userKey)) || '';
}

function getArticleBuffer_(userKey) {
  const raw = CacheService.getScriptCache().get('tg_artbuf_' + String(userKey));
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function appendArticleBuffer_(userKey, partText) {
  const arr = getArticleBuffer_(userKey);
  arr.push(String(partText || ''));
  const serialized = JSON.stringify(arr);
  if (serialized.length > MAX_BUFFER_CHARS) {
    return { ok: false, parts: arr.length, totalChars: serialized.length };
  }
  CacheService.getScriptCache().put('tg_artbuf_' + String(userKey), serialized, ARTICLE_BUF_TTL_SECONDS);
  const joined = arr.join('\n\n');
  return { ok: true, parts: arr.length, totalChars: joined.length, words: countWords_(joined) };
}

function clearArticleBuffer_(userKey) {
  CacheService.getScriptCache().remove('tg_artbuf_' + String(userKey));
}

function countWords_(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  return s.split(/\s+/).filter(Boolean).length;
}

function formatPrintEstimate_(charCount) {
  const pages = charCount / CHARS_PER_PRINT_PAGE;
  if (pages < 0.25) return '< 0,5 полосы';
  return '~' + (Math.round(pages * 10) / 10).toString().replace('.', ',') + ' полос';
}

function normalizeButtonText_(raw) {
  const s = String(raw || '').toLowerCase();
  return s.replace(/[^A-Za-z0-9\u0400-\u04FF\u0590-\u05FF\s]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchMenuButton_(raw) {
  const norm = normalizeButtonText_(raw);
  if (!norm) return '';
  if (norm === 'прислать статью' || norm === 'статья' || norm === 'отправить статью') return 'article';
  if (norm === 'подобрать фото для статьи' || norm === 'подобрать фото' || norm === 'фото') return 'photos';
  if (norm === 'сделать пост' || norm === 'пост') return 'post';
  if (norm === 'что в работе' || norm === 'очередь' || norm === 'папки') return 'queue';
  if (norm === 'план выпуска' || norm === 'план') return 'plan';
  if (norm === 'дедлайны' || norm === 'дайджест') return 'digest';
  if (norm === 'добавить доступ' || norm === 'доступ') return 'allow_help';
  if (norm === 'как пользоваться' || norm === 'помощь' || norm === 'справка') return 'help';
  if (norm === 'статус') return 'status';
  return '';
}

function sanitizeFilenamePart_(value, fallback, maxLen) {
  const limit = maxLen || 60;
  let cleaned = String(value || '').trim();
  cleaned = cleaned.replace(/[^A-Za-z0-9\u0400-\u04FF\u0590-\u05FF\-]+/g, '_');
  cleaned = cleaned.replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback || 'article';
  return cleaned.slice(0, limit).replace(/^_+|_+$/g, '') || (fallback || 'article');
}

function normalizeTitleKey_(raw) {
  let s = String(raw || '').trim().toLowerCase();
  s = s.replace(/\.[a-z0-9]{1,6}$/i, '');
  s = s.replace(/^\d{4}-\d{2}-\d{2}_[^_]+_/, '');
  s = s.replace(/^[#*_«»"'\s]+/, '').replace(/[#*_«»"'\s]+$/, '');
  s = s.replace(/[—–\-_.,:;!?()«»"']+/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function cleanArticleTitleFromFileName_(fileName) {
  return String(fileName || '')
    .replace(/\.[^.]+$/, '')
    .replace(/^\d{4}-\d{2}-\d{2}_[^_]+_/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDateMoscow_() {
  return Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyyy-MM-dd');
}

function formatDateTimeShort_(dt) {
  try {
    return Utilities.formatDate(dt, 'Europe/Moscow', 'dd.MM HH:mm');
  } catch (e) {
    return '';
  }
}

function extractAuthor_(sender) {
  if (!sender || typeof sender !== 'object') return 'АТО';
  const full = [sender.first_name || '', sender.last_name || ''].join(' ').trim();
  return full || (sender.username ? '@' + sender.username : 'АТО');
}

function resolveDestination_(textOrCaption, cfg) {
  const lower = String(textOrCaption || '').toLowerCase();
  for (let i = 0; i < ROUTING_TAGS.length; i++) {
    if (lower.indexOf(ROUTING_TAGS[i]) !== -1) {
      return { folderId: cfg.layoutFolderId, folderName: 'На вёрстку', isLayout: true };
    }
  }
  return { folderId: cfg.sparkFolderId, folderName: 'редакция спарка', isLayout: false };
}

function denyRoleMessage_(cfg, chatId, msgId, role) {
  tgSendMessage_(
    cfg,
    chatId,
    'Нет доступа для вашей роли (' + getRoleLabel_(role) + ').',
    msgId,
    buildMenuInlineKeyboard_(role)
  );
}

// ============================================================================
// Автоматизация редакционного журнала («Редакционный_журнал_Тевет»)
// ============================================================================

function openJournalSheet_(cfg) {
  const sheetId = (cfg && cfg.journalSheetId) ? cfg.journalSheetId : DEFAULT_JOURNAL_SHEET_ID;
  const ss = SpreadsheetApp.openById(sheetId);
  let sheet = ss.getSheetByName(JOURNAL_SHEET_NAME);
  if (!sheet) {
    const sheets = ss.getSheets();
    sheet = sheets && sheets.length ? sheets[0] : null;
  }
  if (!sheet) throw new Error('Не найден лист редакционного журнала');
  return { ss: ss, sheet: sheet };
}

function findJournalLayout_(values) {
  const cols = {
    num: 0,
    rubric: 1,
    title: 2,
    author: 3,
    deadline: 4,
    releaseDate: 5,
    status: 6,
    note: 7,
    pdf: 8,
  };
  let headerRowIdx = -1;
  const maxScan = Math.min(values.length, 12);
  for (let r = 0; r < maxScan; r++) {
    const row = values[r] || [];
    const joined = row.map(function(c) { return String(c || '').toLowerCase(); }).join('|');
    if (joined.indexOf('название') !== -1 && joined.indexOf('статус') !== -1) {
      headerRowIdx = r;
      row.forEach(function(cell, idx) {
        const h = String(cell || '').trim().toLowerCase();
        if (h === '№' || h === 'no' || h === 'n') cols.num = idx;
        else if (h.indexOf('рубрика') !== -1 || h.indexOf('колонка') !== -1) cols.rubric = idx;
        else if (h.indexOf('примечание') !== -1) cols.note = idx;
        else if (h.indexOf('название') !== -1) cols.title = idx;
        else if (h.indexOf('автор') !== -1) cols.author = idx;
        else if (h.indexOf('дедлайн') !== -1) cols.deadline = idx;
        else if (h.indexOf('дата выхода') !== -1) cols.releaseDate = idx;
        else if (h.indexOf('статус') !== -1) cols.status = idx;
        else if (h.indexOf('ссылка на pdf') !== -1 || h.indexOf('pdf') !== -1) cols.pdf = idx;
      });
      break;
    }
  }
  if (headerRowIdx < 0) headerRowIdx = 4; // стандартная строка 5 (index 4)
  return { headerRowIdx: headerRowIdx, cols: cols };
}

function journalUpsertArticle_(cfg, title, authorName, driveUrl, targetStatus) {
  try {
    if (typeof SpreadsheetApp === 'undefined') return null;
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return null;
    const key = normalizeTitleKey_(cleanTitle);
    const status = targetStatus || 'На редактуре';
    const ctx = openJournalSheet_(cfg);
    const sheet = ctx.sheet;
    const values = sheet.getDataRange().getValues();
    const layout = findJournalLayout_(values);
    const cols = layout.cols;

    let matchRowNum = -1; // 1-based
    let firstEmptyRowNum = -1; // 1-based
    let maxNum = 0;

    for (let r = layout.headerRowIdx + 1; r < values.length; r++) {
      const row = values[r] || [];
      const rowNumVal = Number(row[cols.num]);
      if (!isNaN(rowNumVal) && rowNumVal > maxNum) maxNum = rowNumVal;
      const rTitle = String(row[cols.title] !== undefined ? row[cols.title] : '').trim();
      if (!rTitle) {
        if (firstEmptyRowNum < 0) firstEmptyRowNum = r + 1;
        continue;
      }
      if (normalizeTitleKey_(rTitle) === key) {
        matchRowNum = r + 1;
        break;
      }
    }

    if (matchRowNum > 0) {
      sheet.getRange(matchRowNum, cols.status + 1).setValue(status);
      if (authorName) {
        sheet.getRange(matchRowNum, cols.author + 1).setValue(authorName);
      }
      if (driveUrl) {
        const curNote = String(values[matchRowNum - 1][cols.note] || '').trim();
        if (curNote.indexOf(driveUrl) === -1) {
          const nextNote = curNote ? (curNote + '\nDrive: ' + driveUrl) : ('Drive: ' + driveUrl);
          sheet.getRange(matchRowNum, cols.note + 1).setValue(nextNote);
        }
      }
      return { ok: true, action: 'updated', row: matchRowNum, title: cleanTitle, status: status };
    }

    const insertRow = firstEmptyRowNum > 0 ? firstEmptyRowNum : (values.length + 1);
    const existingNum = (firstEmptyRowNum > 0 && values[firstEmptyRowNum - 1])
      ? String(values[firstEmptyRowNum - 1][cols.num] || '').trim()
      : '';
    if (!existingNum) {
      sheet.getRange(insertRow, cols.num + 1).setValue(maxNum + 1);
    }
    sheet.getRange(insertRow, cols.title + 1).setValue(cleanTitle);
    if (authorName) sheet.getRange(insertRow, cols.author + 1).setValue(authorName);
    sheet.getRange(insertRow, cols.status + 1).setValue(status);
    if (driveUrl) sheet.getRange(insertRow, cols.note + 1).setValue('Drive: ' + driveUrl);

    return { ok: true, action: 'inserted', row: insertRow, title: cleanTitle, status: status };
  } catch (err) {
    console.error('journalUpsertArticle_ error:', err);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function journalUpdateStatusByTitle_(cfg, titleOrFileName, newStatus, fileId) {
  try {
    if (typeof SpreadsheetApp === 'undefined') return null;
    const key = normalizeTitleKey_(titleOrFileName);
    const fid = String(fileId || '').trim();
    if (!key && !fid) return null;
    const ctx = openJournalSheet_(cfg);
    const sheet = ctx.sheet;
    const values = sheet.getDataRange().getValues();
    const layout = findJournalLayout_(values);
    const cols = layout.cols;

    for (let r = layout.headerRowIdx + 1; r < values.length; r++) {
      const row = values[r] || [];
      const rTitle = String(row[cols.title] !== undefined ? row[cols.title] : '').trim();
      const rNote = String(row[cols.note] !== undefined ? row[cols.note] : '').trim();
      const rPdf = String(row[cols.pdf] !== undefined ? row[cols.pdf] : '').trim();
      if (!rTitle) continue;
      const byFileId = Boolean(fid && (rNote.indexOf(fid) !== -1 || rPdf.indexOf(fid) !== -1));
      const rKey = normalizeTitleKey_(rTitle);
      const byTitle = Boolean(key && rKey && (rKey === key || key.endsWith(' ' + rKey)));
      if (byFileId || byTitle) {
        const rowNum = r + 1;
        sheet.getRange(rowNum, cols.status + 1).setValue(newStatus);
        return { ok: true, row: rowNum, title: rTitle, status: newStatus };
      }
    }
    return { ok: false, notFound: true };
  } catch (err) {
    console.error('journalUpdateStatusByTitle_ error:', err);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function extractDriveOrPdfLink_(row, cols) {
  const pdfVal = String(row[cols.pdf] !== undefined ? row[cols.pdf] : '').trim();
  if (/^https?:\/\//i.test(pdfVal)) return pdfVal;
  const noteVal = String(row[cols.note] !== undefined ? row[cols.note] : '').trim();
  const m = noteVal.match(/https?:\/\/(?:drive\.google\.com|docs\.google\.com)\/\S+/i);
  return m ? m[0] : '';
}

function syncRowToSiteExport_(ss, rowObj) {
  if (!rowObj || !rowObj.title || !rowObj.pdfLink) return { synced: false, reason: 'missing_title_or_link' };
  let exportSheet = ss.getSheetByName(SITE_EXPORT_SHEET_NAME);
  if (!exportSheet) {
    exportSheet = ss.insertSheet(SITE_EXPORT_SHEET_NAME);
    exportSheet.appendRow(['Название', 'Рубрика', 'Автор', 'Аннотация', 'Ссылка на PDF']);
  }
  const exValues = exportSheet.getDataRange().getValues();
  const normTitle = normalizeTitleKey_(rowObj.title);
  for (let i = 1; i < exValues.length; i++) {
    const r = exValues[i] || [];
    const exTitle = normalizeTitleKey_(r[0] || '');
    const exLink = String(r[4] || '').trim();
    if ((normTitle && exTitle === normTitle) || (rowObj.pdfLink && exLink === rowObj.pdfLink)) {
      return { synced: false, reason: 'already_exists' };
    }
  }
  exportSheet.appendRow([
    rowObj.title,
    rowObj.rubric || '',
    rowObj.author || '',
    rowObj.note || '',
    rowObj.pdfLink,
  ]);
  return { synced: true };
}

function journalSetStatusByRow_(cfg, rowNum, newStatus) {
  const ctx = openJournalSheet_(cfg);
  const sheet = ctx.sheet;
  const values = sheet.getDataRange().getValues();
  const layout = findJournalLayout_(values);
  const cols = layout.cols;

  const idx = Number(rowNum) - 1;
  if (isNaN(idx) || idx <= layout.headerRowIdx || idx >= values.length) {
    throw new Error('Строка не найдена в журнале: ' + rowNum);
  }
  const row = values[idx] || [];
  const title = String(row[cols.title] !== undefined ? row[cols.title] : '').trim();
  if (!title) {
    throw new Error('В выбранной строке нет названия статьи.');
  }

  sheet.getRange(Number(rowNum), cols.status + 1).setValue(newStatus);

  let siteExportRes = null;
  if (newStatus === 'Опубликовано') {
    const pdfLink = extractDriveOrPdfLink_(row, cols);
    if (pdfLink) {
      siteExportRes = syncRowToSiteExport_(ctx.ss, {
        title: title,
        rubric: String(row[cols.rubric] || '').trim(),
        author: String(row[cols.author] || '').trim(),
        note: '',
        pdfLink: pdfLink,
      });
    } else {
      siteExportRes = { synced: false, reason: 'no_pdf_link' };
    }
  }

  return { ok: true, row: Number(rowNum), title: title, status: newStatus, siteExport: siteExportRes };
}

function readJournalArticles_(cfg) {
  const ctx = openJournalSheet_(cfg);
  const values = ctx.sheet.getDataRange().getValues();
  const layout = findJournalLayout_(values);
  const cols = layout.cols;

  const articles = [];
  const counts = {
    'Черновик / Идея': 0,
    'В работе': 0,
    'На редактуре': 0,
    'На дизайне': 0,
    'Опубликовано': 0,
    other: 0,
  };

  for (let r = layout.headerRowIdx + 1; r < values.length; r++) {
    const row = values[r] || [];
    const title = String(row[cols.title] !== undefined ? row[cols.title] : '').trim();
    if (!title) continue;
    const status = String(row[cols.status] !== undefined ? row[cols.status] : '').trim();
    const item = {
      rowNum: r + 1,
      num: String(row[cols.num] !== undefined ? row[cols.num] : '').trim(),
      rubric: String(row[cols.rubric] !== undefined ? row[cols.rubric] : '').trim(),
      title: title,
      author: String(row[cols.author] !== undefined ? row[cols.author] : '').trim(),
      status: status || 'Без статуса',
      rawStatus: status,
      note: String(row[cols.note] !== undefined ? row[cols.note] : '').trim(),
      pdfLink: extractDriveOrPdfLink_(row, cols),
    };
    articles.push(item);
    if (counts[status] !== undefined) counts[status]++;
    else counts.other++;
  }

  const total = articles.length;
  const published = counts['Опубликовано'];
  const readinessPct = total > 0 ? Math.round((published / total) * 100) : 0;
  return {
    total: total,
    published: published,
    readinessPct: readinessPct,
    counts: counts,
    articles: articles,
  };
}

function buildPlanKeyboard_(articles) {
  const rows = [];
  const list = (articles || []).slice(0, 20);
  list.forEach(function(art) {
    const shortTitle = art.title.length > 34 ? (art.title.slice(0, 33) + '…') : art.title;
    const prefix = art.num ? (art.num + '. ') : '';
    rows.push([{ text: '✏️ ' + prefix + shortTitle, callback_data: 'plan:pick:' + art.rowNum }]);
  });
  rows.push([{ text: '⬅️ Назад в меню', callback_data: 'menu:home' }]);
  return { inline_keyboard: rows };
}

function buildPlanStatusKeyboard_(rowNum) {
  const rows = JOURNAL_STATUS_CODES.map(function(st) {
    return [{ text: st.label, callback_data: 'plan:set:' + rowNum + ':' + st.code }];
  });
  rows.push([{ text: '⬅️ К плану выпуска', callback_data: 'menu:plan' }]);
  return { inline_keyboard: rows };
}

function sendPlanOverview_(cfg, chatId, replyToMessageId) {
  try {
    const data = readJournalArticles_(cfg);
    const lines = [
      '📊 План выпуска — Редакционный журнал (Тевет)',
      'Всего материалов: ' + data.total + ' · Готовность: ' + data.readinessPct + '%',
      '• Опубликовано: ' + data.counts['Опубликовано'],
      '• На дизайне: ' + data.counts['На дизайне'],
      '• На редактуре: ' + data.counts['На редактуре'],
      '• В работе: ' + data.counts['В работе'],
      '• Черновик / Идея: ' + data.counts['Черновик / Идея'],
    ];
    if (data.counts.other > 0) {
      lines.push('• Без статуса / другое: ' + data.counts.other);
    }
    lines.push('');
    data.articles.forEach(function(art) {
      const label = (art.num ? (art.num + '. ') : '') + art.title;
      const meta = [art.status, art.author || 'без автора'].join(' · ');
      lines.push(label);
      lines.push('   ↳ ' + meta);
    });
    lines.push('');
    lines.push('Нажмите на статью ниже, чтобы сменить её статус:');

    tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildPlanKeyboard_(data.articles));
  } catch (err) {
    console.error('sendPlanOverview_ error:', err);
    tgSendMessage_(
      cfg,
      chatId,
      'Не удалось прочитать Редакционный_журнал_Тевет: ' + (err && err.message ? err.message : String(err)),
      replyToMessageId,
      buildMenuInlineKeyboard_(ROLE_ADMIN)
    );
  }
}

function buildDeadlineDigestText_(data) {
  const pending = (data.articles || []).filter(function(a) {
    return a.rawStatus === 'Черновик / Идея' || a.rawStatus === 'В работе';
  });
  if (!pending.length) {
    return '📬 Дайджест дедлайнов: все статьи уже вышли из «Черновик / Идея» и «В работе».';
  }
  const lines = [
    '📬 Дайджест дедлайнов — Тевет',
    'В статусах «Черновик / Идея» и «В работе»: ' + pending.length,
    '',
  ];
  pending.forEach(function(art) {
    lines.push('• ' + art.title + ' [' + art.rawStatus + ']');
    lines.push('  Автор: ' + (art.author || 'не назначен'));
    if (art.note) {
      const cleanNote = art.note.replace(/\s+/g, ' ').trim();
      const shortNote = cleanNote.length > 140 ? (cleanNote.slice(0, 139) + '…') : cleanNote;
      lines.push('  Заметка: ' + shortNote);
    }
  });
  return lines.join('\n');
}

/**
 * Автоматическая или ручная сводка по дедлайнам для Moti (8799770197).
 * Можно повесить на триггер по времени (например, раз в день или 2 раза в неделю).
 */
function sendDeadlineDigest() {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    throw new Error('Не задано свойство TG_BOT_TOKEN');
  }
  const data = readJournalArticles_(cfg);
  const text = buildDeadlineDigestText_(data);
  const res = tgSendMessage_(cfg, OWNER_USER_ID, text, null, buildMenuInlineKeyboard_(ROLE_ADMIN));
  return { ok: true, total: data.total, text: text, telegram: res };
}

// ============================================================================
// Telegram API и динамические клавиатуры по ролям
// ============================================================================

function tgApi_(botToken, method, params) {
  const url = 'https://api.telegram.org/bot' + botToken + '/' + method;
  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(params || {}),
    muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  const body = resp.getContentText();
  if (LAST_DEBUG_CTX_) {
    LAST_DEBUG_CTX_.tgApiCode = code;
    LAST_DEBUG_CTX_.tgApiBody = String(body || '').slice(0, 200);
  }
  if (code < 200 || code >= 300) {
    console.error('Telegram API error', method, code, body.slice(0, 300));
    return { ok: false, error_code: code, description: body.slice(0, 300) };
  }
  try {
    return JSON.parse(body);
  } catch (e) {
    return { ok: false, description: 'Invalid JSON from Telegram' };
  }
}

function tgSendMessage_(cfg, chatId, text, replyToMessageId, replyMarkup) {
  const payload = {
    chat_id: chatId,
    text: text,
    disable_web_page_preview: true,
  };
  if (replyToMessageId) payload.reply_to_message_id = replyToMessageId;
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return tgApi_(cfg.botToken, 'sendMessage', payload);
}

function tgAnswerCallback_(cfg, callbackQueryId, text) {
  const payload = { callback_query_id: callbackQueryId };
  if (text) payload.text = text;
  return tgApi_(cfg.botToken, 'answerCallbackQuery', payload);
}

function buildMenuInlineKeyboard_(role) {
  const r = VALID_ROLES[role] ? role : ROLE_AUTHOR;
  if (r === ROLE_SMM) {
    return {
      inline_keyboard: [
        [
          { text: BTN_POST, callback_data: 'menu:post' },
          { text: BTN_STATUS, callback_data: 'menu:status' },
        ],
        [{ text: BTN_HELP, callback_data: 'menu:help' }],
      ],
    };
  }
  if (r === ROLE_AUTHOR) {
    return {
      inline_keyboard: [
        [
          { text: BTN_ARTICLE, callback_data: 'menu:article' },
          { text: '🖼 Подобрать фото', callback_data: 'menu:photos' },
        ],
        [
          { text: BTN_STATUS, callback_data: 'menu:status' },
          { text: BTN_HELP, callback_data: 'menu:help' },
        ],
      ],
    };
  }
  if (r === ROLE_EDITOR) {
    return {
      inline_keyboard: [
        [
          { text: BTN_ARTICLE, callback_data: 'menu:article' },
          { text: '🖼 Подобрать фото', callback_data: 'menu:photos' },
        ],
        [
          { text: BTN_QUEUE, callback_data: 'menu:queue' },
          { text: BTN_PLAN, callback_data: 'menu:plan' },
        ],
        [
          { text: BTN_DIGEST, callback_data: 'menu:digest' },
          { text: BTN_STATUS, callback_data: 'menu:status' },
        ],
        [{ text: BTN_HELP, callback_data: 'menu:help' }],
      ],
    };
  }
  return {
    inline_keyboard: [
      [
        { text: BTN_ARTICLE, callback_data: 'menu:article' },
        { text: '🖼 Подобрать фото', callback_data: 'menu:photos' },
      ],
      [
        { text: BTN_POST, callback_data: 'menu:post' },
        { text: BTN_QUEUE, callback_data: 'menu:queue' },
      ],
      [
        { text: BTN_PLAN, callback_data: 'menu:plan' },
        { text: BTN_DIGEST, callback_data: 'menu:digest' },
      ],
      [
        { text: BTN_ALLOW_HELP, callback_data: 'menu:allow_help' },
        { text: BTN_STATUS, callback_data: 'menu:status' },
      ],
      [{ text: BTN_HELP, callback_data: 'menu:help' }],
    ],
  };
}

function buildArticleBufferKeyboard_() {
  return {
    inline_keyboard: [
      [
        { text: '✅ Сохранить статью', callback_data: 'art:save' },
        { text: '❌ Отмена', callback_data: 'art:cancel' },
      ],
    ],
  };
}

function buildSavedArticleKeyboard_(fileId, isLayout, role) {
  const r = VALID_ROLES[role] ? role : ROLE_ADMIN;
  const rows = [];
  if (canUseAction_(r, 'move')) {
    const moveBtn = isLayout
      ? { text: '📥 В «редакция спарка»', callback_data: 'mv:spark:' + fileId }
      : { text: '📤 В «На вёрстку»', callback_data: 'mv:layout:' + fileId };
    rows.push([moveBtn]);
  }
  rows.push([{ text: '🖼 Подобрать фото', callback_data: 'photos_for:' + fileId }]);
  if (canUseAction_(r, 'queue') || canUseAction_(r, 'plan')) {
    rows.push([
      { text: BTN_QUEUE, callback_data: 'menu:queue' },
      { text: BTN_PLAN, callback_data: 'menu:plan' },
    ]);
  }
  return { inline_keyboard: rows };
}

function buildPostMenuKeyboard_() {
  return {
    inline_keyboard: [
      [{ text: '📰 Пост к статье', callback_data: 'post:article' }],
      [{ text: '📅 Пост к дате', callback_data: 'post:date' }],
      [{ text: '🚀 Обновление сайта', callback_data: 'post:site_update' }],
      [{ text: '⬅️ Назад в меню', callback_data: 'menu:home' }],
    ],
  };
}

function tgDownloadFileBlob_(botToken, fileId, fallbackName) {
  const info = tgApi_(botToken, 'getFile', { file_id: fileId });
  if (!info || !info.ok || !info.result || !info.result.file_path) {
    throw new Error('Не удалось получить путь файла в Telegram getFile');
  }
  const downloadUrl = 'https://api.telegram.org/file/bot' + botToken + '/' + info.result.file_path;
  const resp = UrlFetchApp.fetch(downloadUrl, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) {
    throw new Error('Ошибка скачивания файла из Telegram: HTTP ' + resp.getResponseCode());
  }
  const blob = resp.getBlob();
  if (fallbackName) blob.setName(fallbackName);
  return blob;
}

// ============================================================================
// Обработчики Telegram
// ============================================================================

function handleTelegramUpdate_(update) {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    console.error('TG_BOT_TOKEN is not configured');
    return;
  }
  if (update.callback_query) {
    handleCallbackQuery_(update.callback_query, cfg);
    return;
  }
  if (update.message) {
    handleMessage_(update.message, cfg);
  }
}

function handleCallbackQuery_(cb, cfg) {
  const msg = cb.message || {};
  const chat = msg.chat || {};
  const sender = cb.from || {};

  if (!shouldProcessChat_(chat, cfg)) {
    setDebugBranch_('cb_ignored_group');
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }
  const access = getUserAccess_(sender, cfg);
  if (!access.allowed) {
    setDebugBranch_('cb_blocked_allowlist');
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }
  const role = access.role;
  const chatId = chat.id;
  const userKey = sender.id !== undefined ? String(sender.id) : String(chatId);
  const rawData = String(cb.data || '').trim();

  // Перемещение файла между папками в 1 клик (только admin): mv:layout:<id> / mv:spark:<id>
  if (rawData.indexOf('mv:') === 0) {
    if (!canUseAction_(role, 'move')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    const parts = rawData.split(':');
    const target = parts[1];
    const fileId = parts.slice(2).join(':');
    setDebugBranch_('cb_move_' + target);
    handleMoveFile_(cfg, chatId, msg.message_id, fileId, target, role);
    return;
  }

  // Управление планом выпуска (только admin): plan:pick:<rowNum> / plan:set:<rowNum>:<code>
  if (rawData.indexOf('plan:') === 0) {
    if (!canUseAction_(role, 'plan_status')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    const parts = rawData.split(':');
    const sub = parts[1];
    if (sub === 'pick') {
      const rowNum = parts[2];
      setDebugBranch_('cb_plan_pick');
      try {
        const data = readJournalArticles_(cfg);
        const found = data.articles.find(function(a) { return String(a.rowNum) === String(rowNum); });
        if (!found) {
          tgSendMessage_(cfg, chatId, 'Статья не найдена в журнале.', msg.message_id, buildPlanKeyboard_(data.articles));
          return;
        }
        tgSendMessage_(
          cfg,
          chatId,
          'Выберите новый статус для:\n«' + found.title + '»\nТекущий: ' + found.status,
          msg.message_id,
          buildPlanStatusKeyboard_(found.rowNum)
        );
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка чтения журнала: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    if (sub === 'set') {
      const rowNum = parts[2];
      const code = parts[3];
      const newStatus = STATUS_BY_CODE[code];
      setDebugBranch_('cb_plan_set');
      if (!newStatus) {
        tgSendMessage_(cfg, chatId, 'Неизвестный статус.', msg.message_id, buildMenuInlineKeyboard_(role));
        return;
      }
      try {
        const res = journalSetStatusByRow_(cfg, rowNum, newStatus);
        let note = '';
        if (res.siteExport && res.siteExport.synced) {
          note = '\n🌐 Синхронизировано в Site_Export.';
        } else if (res.siteExport && res.siteExport.reason === 'already_exists') {
          note = '\n🌐 Уже есть в Site_Export.';
        } else if (res.siteExport && res.siteExport.reason === 'no_pdf_link') {
          note = '\nℹ️ Нет ссылки на PDF/Drive — в Site_Export не добавлено.';
        }
        tgSendMessage_(
          cfg,
          chatId,
          '✅ Статус обновлён: «' + res.title + '» → ' + res.status + note,
          msg.message_id,
          buildMenuInlineKeyboard_(role)
        );
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Не удалось обновить статус: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    return;
  }

  // Подбор фото по сохранённому файлу: photos_for:<id>
  if (rawData.indexOf('photos_for:') === 0) {
    if (!canUseAction_(role, 'photos')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    const fileId = rawData.slice('photos_for:'.length).trim();
    setDebugBranch_('cb_photos_for');
    handlePhotosForFile_(cfg, chatId, msg.message_id, fileId, role);
    return;
  }

  // Буфер многочастной статьи: art:save / art:cancel
  if (rawData === 'art:save') {
    if (!canUseAction_(role, 'article')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_art_save');
    flushBufferedArticle_(cfg, chatId, msg.message_id, sender, userKey, role);
    return;
  }
  if (rawData === 'art:cancel') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_art_cancel');
    clearArticleBuffer_(userKey);
    setPendingAction_(userKey, '');
    tgSendMessage_(cfg, chatId, 'Буфер статьи очищен.', msg.message_id, buildMenuInlineKeyboard_(role));
    return;
  }

  // Подменю постов Telegram: post:article / post:date / post:site_update
  if (rawData.indexOf('post:') === 0) {
    if (!canUseAction_(role, 'post')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    const mode = rawData.slice(5);
    setDebugBranch_('cb_post_' + mode);
    if (mode === 'article' || mode === 'date' || mode === 'site_update') {
      setPendingAction_(userKey, 'post_' + mode);
      sendPostPrompt_(cfg, chatId, msg.message_id, mode);
    } else {
      sendPostMenu_(cfg, chatId, msg.message_id);
    }
    return;
  }

  const action = rawData.toLowerCase().indexOf('menu:') === 0
    ? rawData.toLowerCase().slice(5)
    : rawData.toLowerCase();

  if (action === 'article') {
    if (!canUseAction_(role, 'article')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_article');
    clearArticleBuffer_(userKey);
    setPendingAction_(userKey, 'article');
    sendArticlePrompt_(cfg, chatId, msg.message_id);
    return;
  }
  if (action === 'photos') {
    if (!canUseAction_(role, 'photos')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_photos');
    setPendingAction_(userKey, 'photos');
    sendPhotosPrompt_(cfg, chatId, msg.message_id, role);
    return;
  }
  if (action === 'post') {
    if (!canUseAction_(role, 'post')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_post_menu');
    setPendingAction_(userKey, '');
    sendPostMenu_(cfg, chatId, msg.message_id);
    return;
  }
  if (action === 'queue') {
    if (!canUseAction_(role, 'queue')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_queue');
    setPendingAction_(userKey, '');
    sendQueueOverview_(cfg, chatId, msg.message_id, role);
    return;
  }
  if (action === 'plan') {
    if (!canUseAction_(role, 'plan')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_plan');
    setPendingAction_(userKey, '');
    sendPlanOverview_(cfg, chatId, msg.message_id);
    return;
  }
  if (action === 'digest') {
    if (!canUseAction_(role, 'digest')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_digest');
    setPendingAction_(userKey, '');
    try {
      const data = readJournalArticles_(cfg);
      tgSendMessage_(cfg, chatId, buildDeadlineDigestText_(data), msg.message_id, buildMenuInlineKeyboard_(role));
    } catch (err) {
      tgSendMessage_(cfg, chatId, 'Ошибка дайджеста: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
    }
    return;
  }
  if (action === 'allow_help') {
    if (!canUseAction_(role, 'allow')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_allow_help');
    setPendingAction_(userKey, '');
    sendAllowHelp_(cfg, chatId, msg.message_id, role);
    return;
  }
  if (action === 'help') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_help');
    setPendingAction_(userKey, '');
    sendHelp_(cfg, chatId, msg.message_id, role);
    return;
  }
  if (action === 'status') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_status');
    setPendingAction_(userKey, '');
    sendStatus_(cfg, chatId, sender, msg.message_id, role);
    return;
  }

  tgAnswerCallback_(cfg, cb.id, '');
  setDebugBranch_('cb_home');
  sendMenu_(cfg, chatId, msg.message_id, role);
}

function handleMessage_(msg, cfg) {
  const chat = msg.chat || {};
  const sender = msg.from || {};

  if (!shouldProcessChat_(chat, cfg)) {
    setDebugBranch_('ignored_group');
    return;
  }
  const access = getUserAccess_(sender, cfg);
  if (!access.allowed) {
    setDebugBranch_('blocked_allowlist');
    return;
  }
  const role = access.role;

  const chatId = chat.id;
  const msgId = msg.message_id;
  const userKey = sender.id !== undefined ? String(sender.id) : String(chatId);
  const doc = msg.document || null;
  const caption = String(msg.caption || '').trim();
  const text = String(msg.text || '').trim();

  // 1. Вложенный файл (.docx, .doc, .pdf, .txt и др.)
  if (doc) {
    if (!canUseAction_(role, 'article')) {
      setDebugBranch_('denied_role_doc');
      denyRoleMessage_(cfg, chatId, msgId, role);
      return;
    }
    const capMatch = caption.match(/^\/article(?:@\w+)?(?:\s+([\s\S]*))?$/i);
    if (capMatch) {
      setDebugBranch_('doc_article_cmd');
      clearArticleBuffer_(userKey);
      setPendingAction_(userKey, '');
      saveDocumentSubmission_(cfg, chatId, msgId, sender, doc, (capMatch[1] || '').trim(), role);
      return;
    }
    if (getPendingAction_(userKey) === 'article') {
      setDebugBranch_('doc_article_pending');
      clearArticleBuffer_(userKey);
      const ok = saveDocumentSubmission_(cfg, chatId, msgId, sender, doc, caption, role);
      if (ok) setPendingAction_(userKey, '');
      return;
    }
    setDebugBranch_('doc_hint');
    tgSendMessage_(
      cfg,
      chatId,
      'Чтобы прислать файл статьи, нажмите «' + BTN_ARTICLE + '» или отправьте /article (либо добавьте /article в подпись к файлу).',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  if (!text) return;

  // 2. Команды
  const cmdMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (cmdMatch) {
    const cmd = cmdMatch[1].toLowerCase();
    const args = (cmdMatch[2] || '').trim();

    if (cmd === 'start' || cmd === 'menu') {
      setDebugBranch_('cmd_' + cmd);
      setPendingAction_(userKey, '');
      clearArticleBuffer_(userKey);
      sendMenu_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'help') {
      setDebugBranch_('cmd_help');
      setPendingAction_(userKey, '');
      sendHelp_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'status') {
      setDebugBranch_('cmd_status');
      setPendingAction_(userKey, '');
      sendStatus_(cfg, chatId, sender, msgId, role);
      return;
    }
    if (cmd === 'queue') {
      if (!canUseAction_(role, 'queue')) {
        setDebugBranch_('denied_role_queue');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      setDebugBranch_('cmd_queue');
      setPendingAction_(userKey, '');
      sendQueueOverview_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'plan') {
      if (!canUseAction_(role, 'plan')) {
        setDebugBranch_('denied_role_plan');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      setDebugBranch_('cmd_plan');
      setPendingAction_(userKey, '');
      sendPlanOverview_(cfg, chatId, msgId);
      return;
    }
    if (cmd === 'digest') {
      if (!canUseAction_(role, 'digest')) {
        setDebugBranch_('denied_role_digest');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      setDebugBranch_('cmd_digest');
      try {
        const data = readJournalArticles_(cfg);
        tgSendMessage_(cfg, chatId, buildDeadlineDigestText_(data), msgId, buildMenuInlineKeyboard_(role));
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка дайджеста: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    if (cmd === 'done') {
      if (!canUseAction_(role, 'done')) {
        setDebugBranch_('denied_role_done');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      setDebugBranch_('cmd_done');
      flushBufferedArticle_(cfg, chatId, msgId, sender, userKey, role);
      return;
    }
    if (cmd === 'cancel') {
      setDebugBranch_('cmd_cancel');
      clearArticleBuffer_(userKey);
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, 'Действие отменено.', msgId, buildMenuInlineKeyboard_(role));
      return;
    }
    if (cmd === 'article') {
      if (!canUseAction_(role, 'article')) {
        setDebugBranch_('denied_role_article');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      if (args) {
        setDebugBranch_('cmd_article_args');
        clearArticleBuffer_(userKey);
        setPendingAction_(userKey, '');
        saveTextSubmission_(cfg, chatId, msgId, sender, args, role);
      } else {
        setDebugBranch_('cmd_article_prompt');
        clearArticleBuffer_(userKey);
        setPendingAction_(userKey, 'article');
        sendArticlePrompt_(cfg, chatId, msgId);
      }
      return;
    }
    if (cmd === 'photos') {
      if (!canUseAction_(role, 'photos')) {
        setDebugBranch_('denied_role_photos');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      if (args) {
        setDebugBranch_('cmd_photos_args');
        setPendingAction_(userKey, '');
        runPhotoDispatch_(cfg, chatId, msgId, args, role);
      } else {
        setDebugBranch_('cmd_photos_prompt');
        setPendingAction_(userKey, 'photos');
        sendPhotosPrompt_(cfg, chatId, msgId, role);
      }
      return;
    }
    if (cmd === 'post') {
      if (!canUseAction_(role, 'post')) {
        setDebugBranch_('denied_role_post');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      setDebugBranch_('cmd_post');
      handlePostCommand_(cfg, chatId, msgId, userKey, args, role);
      return;
    }
    if (cmd === 'allow') {
      if (!canUseAction_(role, 'allow')) {
        setDebugBranch_('denied_role_allow');
        denyRoleMessage_(cfg, chatId, msgId, role);
        return;
      }
      setDebugBranch_('cmd_allow');
      handleAllowCommand_(cfg, chatId, msgId, sender, args, role);
      return;
    }
    return;
  }

  // 3. Текстовые кнопки reply-клавиатуры
  const btnAction = matchMenuButton_(text);
  if (btnAction) {
    if (!canUseAction_(role, btnAction)) {
      setDebugBranch_('denied_role_btn_' + btnAction);
      denyRoleMessage_(cfg, chatId, msgId, role);
      return;
    }
    if (btnAction === 'article') {
      setDebugBranch_('btn_article');
      clearArticleBuffer_(userKey);
      setPendingAction_(userKey, 'article');
      sendArticlePrompt_(cfg, chatId, msgId);
      return;
    }
    if (btnAction === 'photos') {
      setDebugBranch_('btn_photos');
      setPendingAction_(userKey, 'photos');
      sendPhotosPrompt_(cfg, chatId, msgId, role);
      return;
    }
    if (btnAction === 'post') {
      setDebugBranch_('btn_post');
      setPendingAction_(userKey, '');
      sendPostMenu_(cfg, chatId, msgId);
      return;
    }
    if (btnAction === 'queue') {
      setDebugBranch_('btn_queue');
      setPendingAction_(userKey, '');
      sendQueueOverview_(cfg, chatId, msgId, role);
      return;
    }
    if (btnAction === 'plan') {
      setDebugBranch_('btn_plan');
      setPendingAction_(userKey, '');
      sendPlanOverview_(cfg, chatId, msgId);
      return;
    }
    if (btnAction === 'status') {
      setDebugBranch_('btn_status');
      setPendingAction_(userKey, '');
      sendStatus_(cfg, chatId, sender, msgId, role);
      return;
    }
  }

  // 4. Активный режим ожидания
  const pending = getPendingAction_(userKey);
  if (pending === 'photos' && canUseAction_(role, 'photos')) {
    setDebugBranch_('pending_photos');
    setPendingAction_(userKey, '');
    runPhotoDispatch_(cfg, chatId, msgId, text, role);
    return;
  }
  if (pending === 'post_article' && canUseAction_(role, 'post')) {
    setDebugBranch_('pending_post_article');
    setPendingAction_(userKey, '');
    dispatchTgDrafts_(cfg, chatId, msgId, 'article', text, '', role);
    return;
  }
  if (pending === 'post_date' && canUseAction_(role, 'post')) {
    setDebugBranch_('pending_post_date');
    setPendingAction_(userKey, '');
    dispatchTgDrafts_(cfg, chatId, msgId, 'date', text, '', role);
    return;
  }
  if (pending === 'post_site_update' && canUseAction_(role, 'post')) {
    setDebugBranch_('pending_post_site_update');
    setPendingAction_(userKey, '');
    dispatchTgDrafts_(cfg, chatId, msgId, 'site_update', '', text, role);
    return;
  }
  if (pending === 'article' && canUseAction_(role, 'article')) {
    setDebugBranch_('article_buffer_add');
    const info = appendArticleBuffer_(userKey, text);
    if (!info.ok) {
      tgSendMessage_(
        cfg,
        chatId,
        'Буфер заполнен (слишком большой текст). Нажмите «✅ Сохранить статью», чтобы сохранить текущие части.',
        msgId,
        buildArticleBufferKeyboard_()
      );
      return;
    }
    tgSendMessage_(
      cfg,
      chatId,
      '➕ Часть ' + info.parts + ' добавлена (всего ~' + info.words + ' слов, ' + info.totalChars + ' симв.).\n' +
      'Пришлите продолжение или нажмите «✅ Сохранить статью» (/done).',
      msgId,
      buildArticleBufferKeyboard_()
    );
    return;
  }

  // 5. Случайное сообщение без команды -> антиспам для короткого мусора
  if (text.length < MIN_ARTICLE_TEXT_LEN) {
    setDebugBranch_('ignored_short_noise');
    return;
  }

  setDebugBranch_('hint_no_mode');
  const hints = [];
  if (canUseAction_(role, 'article')) hints.push('Чтобы прислать статью — нажмите «' + BTN_ARTICLE + '» или /article.');
  if (canUseAction_(role, 'photos')) hints.push('Для подбора фото — «' + BTN_PHOTOS + '» или /photos.');
  if (canUseAction_(role, 'post')) hints.push('Черновик поста — «' + BTN_POST + '» или /post.');
  if (canUseAction_(role, 'plan')) hints.push('План выпуска — «' + BTN_PLAN + '» или /plan.');
  tgSendMessage_(cfg, chatId, hints.join('\n') || 'Откройте меню командой /menu.', msgId, buildMenuInlineKeyboard_(role));
}

// ============================================================================
// Меню, статус и обзор очереди
// ============================================================================

function getRoleDisplayRu_(role) {
  const map = {
    admin: 'Администратор',
    editor: 'Редактор',
    author: 'Автор',
    smm: 'SMM',
  };
  return map[role] || 'Автор';
}

function sendMenu_(cfg, chatId, replyToMessageId, role) {
  const r = VALID_ROLES[role] ? role : ROLE_AUTHOR;
  const lines = [
    'Привет! Это редакционный помощник АТО. Ваша роль: ' + getRoleDisplayRu_(r) + '.',
    'Выберите действие ниже — подробная инструкция есть в кнопке «' + BTN_HELP + '».',
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(r));
}

function sendAllowHelp_(cfg, chatId, replyToMessageId, role) {
  const lines = [
    '👥 Как добавить или обновить доступ (только admin)',
    '',
    'Скопируйте и отправьте команду:',
    '• /allow 123456789 editor Имя — редактор (план, очередь, переносы, статьи, фото, дедлайны)',
    '• /allow @username author Имя — автор (статьи и фото)',
    '• /allow @username smm Имя — SMM (только черновики постов)',
    '',
    'Узнать свой Telegram ID человек может, нажав «' + BTN_STATUS + '» (/status).',
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

function sendHelp_(cfg, chatId, replyToMessageId, role) {
  const r = VALID_ROLES[role] ? role : ROLE_AUTHOR;
  let lines = [];
  if (r === ROLE_AUTHOR) {
    lines = [
      '❓ Как пользоваться ботом (Автор)',
      '',
      '1. 📝 Прислать статью (/article)',
      '• Нажмите кнопку и отправьте текст статьи — можно разбить на несколько сообщений подряд.',
      '• Когда закончите, нажмите «✅ Сохранить статью» (/done).',
      '• Или сразу прикрепите файл (.docx, .doc, .pdf, .txt).',
      '• По умолчанию статья попадает в «редакция спарка» (статус «На редактуре»). Добавьте тег #навёрстку или #финал, чтобы отправить сразу в «На вёрстку».',
      '',
      '2. 🖼 Подобрать фото (/photos)',
      '• Нажмите кнопку и напишите тему/дату, например: 20 Тевета',
      '• Или со ссылкой на источник: 19 Кислева | https://example.com/article',
      '',
      '3. ℹ️ Статус (/status) — покажет ваш Telegram ID и роль.',
    ];
  } else if (r === ROLE_SMM) {
    lines = [
      '❓ Как пользоваться ботом (SMM)',
      '',
      '1. 📣 Сделать пост (/post)',
      'Нажмите кнопку и выберите один из 3 режимов:',
      '• 📰 Пост к статье — напишите название или номер (напр.: 19 Кислева)',
      '• 📅 Пост к дате — напишите дату/тему (напр.: 10 Тевета)',
      '• 🚀 Обновление сайта — короткая заметка (напр.: /post site_update добавили новый квиз)',
      '',
      'Шпаргалка по хештегам для канала АТО:',
      '• #обновление_сайта — анонсы новых разделов и обновлений',
      '• #новости — новости ешивы и общины',
      '• #новый_выпуск — выход свежего номера журнала',
      '• #спойлер — тизеры перед публикацией',
      '',
      '2. ℹ️ Статус (/status) — покажет ваш Telegram ID и роль.',
    ];
  } else if (r === ROLE_EDITOR) {
    lines = [
      '❓ Как пользоваться ботом (Редактор)',
      '',
      '• 📝 Прислать статью (/article) — текст в 1 или несколько сообщений (/done) или файл (.docx/.pdf/.txt). Тег #навёрстку отправляет сразу на дизайн.',
      '• 🖼 Подобрать фото (/photos) — тема или ссылка (напр.: 20 Тевета).',
      '• 📂 Что в работе (/queue) — по 5 последних файлов из папок «редакция спарка», «На вёрстку» и «Готово к сборке (Льву)».',
      '• 📊 План выпуска (/plan) — готовность номера и кнопки смены статуса. При переводе в «Опубликовано» (если есть ссылка PDF/Drive) статья автоматически уходит в Site_Export.',
      '• Кнопки переноса под сохранённой статьёй («В «На вёрстку»» / «В «редакция спарка»») автоматически обновляют статус в журнале.',
      '• ⏰ Дедлайны (/digest) — сводка статей в «Черновик / Идея» и «В работе».',
      '• ℹ️ Статус (/status) — диагностика, роль и Telegram ID.',
    ];
  } else {
    lines = [
      '❓ Как пользоваться ботом (Администратор)',
      '',
      'У вас полный доступ ко всем разделам:',
      '• 📝 Прислать статью (/article, /done) и 🖼 Подобрать фото (/photos)',
      '• 📣 Сделать пост (/post — статья / дата / обновление сайта)',
      '• 📂 Что в работе (/queue) — последние файлы во всех 3 папках',
      '• 📊 План выпуска (/plan) — статистика, смена статусов и синк в Site_Export',
      '• ⏰ Дедлайны (/digest) — сводка незавершённых материалов',
      '• 👥 Добавить доступ (/allow) — управление ролями:',
      '  /allow 123456789 editor Имя',
      '  /allow @username author Имя',
      '  /allow @username smm Имя',
      '',
      'Роли: admin (всё + доступ), editor (редакция без /post и /allow), author (статьи и фото), smm (только посты).',
    ];
  }
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(r));
}

function sendArticlePrompt_(cfg, chatId, replyToMessageId) {
  const txt = [
    'Режим приёма статьи включён (на 30 минут).',
    '• Отправьте текст статьи (можно в 1 или несколько сообщений подряд) — когда закончите, нажмите «✅ Сохранить статью» (/done).',
    '• Или пришлите файл (.docx, .doc, .pdf, .txt) — сохраню сразу.',
    '',
    'По умолчанию → «редакция спарка» (в журнале статус «На редактуре»).',
    'Тег #навёрстку / #финал → «На вёрстку» (статус «На дизайне»).',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildArticleBufferKeyboard_());
}

function sendPhotosPrompt_(cfg, chatId, replyToMessageId, role) {
  const txt = [
    'Режим подбора фото включён (на 30 минут).',
    'Пришлите название статьи или тему, например:',
    '20 Тевета',
    'или с ссылкой: 19 Кислева | https://example.com/article',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildMenuInlineKeyboard_(role));
}

function sendPostMenu_(cfg, chatId, replyToMessageId) {
  const txt = [
    '📣 Черновики постов для Telegram (tg-drafts.yml)',
    'Выберите тип поста:',
    '• 📰 Пост к статье',
    '• 📅 Пост к дате',
    '• 🚀 Обновление сайта',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildPostMenuKeyboard_());
}

function sendPostPrompt_(cfg, chatId, replyToMessageId, mode) {
  let msg = '';
  if (mode === 'article') {
    msg = '📰 Пришлите название или номер статьи для поста (например: 19 Кислева):';
  } else if (mode === 'date') {
    msg = '📅 Пришлите дату или тему для поста (например: 10 Тевета):';
  } else {
    msg = '🚀 Пришлите короткую заметку об обновлении сайта (например: Добавлены статьи за Тевет):';
  }
  tgSendMessage_(cfg, chatId, msg, replyToMessageId, buildPostMenuKeyboard_());
}

function sendStatus_(cfg, chatId, sender, replyToMessageId, role) {
  const uid = (sender && sender.id !== undefined) ? String(sender.id) : 'неизвестно';
  const uname = (sender && sender.username) ? '@' + sender.username : 'не задан';
  const r = VALID_ROLES[role] ? role : getUserAccess_(sender, cfg).role;
  const totalAllowed = cfg.allowedIds.size + cfg.allowedUsernames.size;
  const sheetNote = cfg.sheetAllowlistOk
    ? 'Sheets: ' + cfg.sheetAllowlistCount + ' зап.'
    : 'Sheets: недоступен';

  const lines = [
    'ℹ️ Статус АТО БОТ',
    'Версия: ' + APP_VERSION + ' (webhook <1 сек)',
    '',
    'Ваш Telegram ID: ' + uid,
    'Ваш username: ' + uname,
    'Ваша роль: ' + r + ' (' + getRoleLabel_(r) + ')',
    '',
    'TG_BOT_TOKEN: ' + (cfg.botToken ? '✅' : '❌'),
    'GITHUB_SYNC_PAT: ' + (cfg.ghToken ? '✅' : '❌'),
    'Allowlist: ✅ (' + totalAllowed + ' всего; ' + sheetNote + ')',
    'Журнал Тевет: ' + (cfg.journalSheetId ? '✅ подключён' : '❌'),
    'Чат-фильтр: ' + (cfg.allowedChatId ? cfg.allowedChatId : 'только ЛС (private)'),
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(r));
}

function listRecentFilesInFolder_(folderId, limit) {
  const out = [];
  const folder = DriveApp.getFolderById(folderId);
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    out.push({
      name: f.getName(),
      url: f.getUrl(),
      updatedMs: f.getLastUpdated().getTime(),
      updatedStr: formatDateTimeShort_(f.getLastUpdated()),
    });
  }
  out.sort(function(a, b) { return b.updatedMs - a.updatedMs; });
  return out.slice(0, limit || 5);
}

function sendQueueOverview_(cfg, chatId, replyToMessageId, role) {
  const sections = [
    { label: '📥 редакция спарка', id: cfg.sparkFolderId },
    { label: '📤 На вёрстку', id: cfg.layoutFolderId },
    { label: '✅ Готово к сборке (Льву)', id: cfg.readyFolderId },
  ];

  const lines = ['📂 Что сейчас в работе (по 5 последних файлов):', ''];
  sections.forEach(function(sec) {
    lines.push(sec.label + ':');
    try {
      const files = listRecentFilesInFolder_(sec.id, 5);
      if (!files.length) {
        lines.push('  (пусто)');
      } else {
        files.forEach(function(f, idx) {
          lines.push('  ' + (idx + 1) + '. ' + f.name + (f.updatedStr ? ' (' + f.updatedStr + ')' : ''));
          lines.push('     ' + f.url);
        });
      }
    } catch (err) {
      lines.push('  ⚠️ ошибка чтения папки: ' + (err && err.message ? err.message : String(err)));
    }
    lines.push('');
  });

  lines.push('🔗 Быстрые ссылки:');
  lines.push('• АТО_Архив_Сайта: https://docs.google.com/spreadsheets/d/' + cfg.archiveSheetId + '/edit');
  lines.push('• Редакционный журнал (Тевет): https://docs.google.com/spreadsheets/d/' + cfg.journalSheetId + '/edit');
  lines.push('• Сайт АТО: ' + ATO_SITE_URL);

  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

// ============================================================================
// Сохранение статей, буфер, перенос в 1 клик, подбор фото
// ============================================================================

function flushBufferedArticle_(cfg, chatId, msgId, sender, userKey, role) {
  const parts = getArticleBuffer_(userKey);
  if (!parts.length) {
    tgSendMessage_(cfg, chatId, 'Буфер пуст — сначала пришлите текст статьи после /article.', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  const merged = parts.join('\n\n').trim();
  const ok = saveTextSubmission_(cfg, chatId, msgId, sender, merged, role);
  if (ok) {
    clearArticleBuffer_(userKey);
    setPendingAction_(userKey, '');
  }
}

function saveTextSubmission_(cfg, chatId, msgId, sender, plainText, role) {
  try {
    const textBody = String(plainText || '').trim();
    if (textBody.length < MIN_ARTICLE_TEXT_LEN) {
      tgSendMessage_(
        cfg,
        chatId,
        'Текст слишком короткий (меньше ' + MIN_ARTICLE_TEXT_LEN + ' символов). Пришлите текст статьи или файл.',
        msgId,
        buildMenuInlineKeyboard_(role)
      );
      return false;
    }

    const hashHex = sha256Hex_(textBody);
    if (isDuplicateContent_(hashHex)) {
      tgSendMessage_(cfg, chatId, 'Эта статья уже была недавно сохранена (пропускаю дубликат).', msgId, buildMenuInlineKeyboard_(role));
      return true;
    }

    const dateStr = formatDateMoscow_();
    const authorDisplay = getDisplayAuthorName_(sender, cfg);
    const authorSlug = sanitizeFilenamePart_(authorDisplay, 'АТО', 30);
    const routing = resolveDestination_(textBody, cfg);
    const firstLine = textBody.split('\n')[0].trim();
    const slug = sanitizeFilenamePart_(firstLine, 'article', 55);
    const fileName = dateStr + '_' + authorSlug + '_' + slug + '.txt';

    const folder = DriveApp.getFolderById(routing.folderId);
    const blob = Utilities.newBlob(textBody, 'text/plain; charset=UTF-8', fileName);
    const file = folder.createFile(blob);
    markContentProcessed_(hashHex);

    const fileUrl = file.getUrl();
    const journalStatus = routing.isLayout ? 'На дизайне' : 'На редактуре';
    const jRes = journalUpsertArticle_(cfg, firstLine, authorDisplay, fileUrl, journalStatus);

    const words = countWords_(textBody);
    const chars = textBody.length;
    const est = formatPrintEstimate_(chars);

    const lines = [
      '✅ Принято в «' + routing.folderName + '»',
      'Объём: ' + words + ' слов · ' + chars + ' симв. (' + est + ')',
      'Файл: ' + fileName,
      fileUrl,
    ];
    if (jRes && jRes.ok) {
      lines.push('📒 Журнал Тевет: строка #' + jRes.row + ' → ' + jRes.status);
    }

    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), routing.isLayout, role));
    return true;
  } catch (err) {
    console.error('saveTextSubmission_ error:', err);
    tgSendMessage_(
      cfg,
      chatId,
      'Ошибка при сохранении статьи на Google Диск: ' + (err && err.message ? err.message : String(err)),
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return false;
  }
}

function saveDocumentSubmission_(cfg, chatId, msgId, sender, doc, captionText, role) {
  try {
    const dateStr = formatDateMoscow_();
    const authorDisplay = getDisplayAuthorName_(sender, cfg);
    const authorSlug = sanitizeFilenamePart_(authorDisplay, 'АТО', 30);
    const routing = resolveDestination_(captionText, cfg);
    const originalName = doc.file_name || 'article.txt';
    const baseName = originalName.replace(/\.[^.]+$/, '');
    const extMatch = originalName.match(/(\.[A-Za-z0-9]{1,10})$/);
    const ext = extMatch ? extMatch[1] : '';
    const finalName = dateStr + '_' + authorSlug + '_' + sanitizeFilenamePart_(baseName, 'file', 50) + ext;

    const blob = tgDownloadFileBlob_(cfg.botToken, doc.file_id, finalName);
    const bytes = blob.getBytes();
    const hashHex = sha256Hex_(bytes);
    if (isDuplicateContent_(hashHex)) {
      tgSendMessage_(cfg, chatId, 'Этот файл уже был недавно сохранён (пропускаю дубликат).', msgId, buildMenuInlineKeyboard_(role));
      return true;
    }

    const folder = DriveApp.getFolderById(routing.folderId);
    const file = folder.createFile(blob).setName(finalName);
    markContentProcessed_(hashHex);

    const fileUrl = file.getUrl();
    const journalStatus = routing.isLayout ? 'На дизайне' : 'На редактуре';
    const jRes = journalUpsertArticle_(cfg, baseName, authorDisplay, fileUrl, journalStatus);

    const sizeKb = Math.max(1, Math.round(bytes.length / 1024));
    const lines = [
      '✅ Принято в «' + routing.folderName + '»',
      'Файл: ' + finalName + ' (' + sizeKb + ' КБ)',
      fileUrl,
    ];
    if (jRes && jRes.ok) {
      lines.push('📒 Журнал Тевет: строка #' + jRes.row + ' → ' + jRes.status);
    }

    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), routing.isLayout, role));
    return true;
  } catch (err) {
    console.error('saveDocumentSubmission_ error:', err);
    tgSendMessage_(
      cfg,
      chatId,
      'Ошибка при сохранении файла: ' + (err && err.message ? err.message : String(err)),
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return false;
  }
}

function handleMoveFile_(cfg, chatId, msgId, fileId, target, role) {
  try {
    const file = DriveApp.getFileById(fileId);
    const isToLayout = target === 'layout';
    const destId = isToLayout ? cfg.layoutFolderId : cfg.sparkFolderId;
    const destName = isToLayout ? 'На вёрстку' : 'редакция спарка';
    const destFolder = DriveApp.getFolderById(destId);
    file.moveTo(destFolder);

    const newStatus = isToLayout ? 'На дизайне' : 'На редактуре';
    const jRes = journalUpdateStatusByTitle_(cfg, cleanArticleTitleFromFileName_(file.getName()), newStatus, file.getId());

    const lines = [
      '📂 Перенесено в «' + destName + '»',
      'Файл: ' + file.getName(),
      file.getUrl(),
    ];
    if (jRes && jRes.ok) {
      lines.push('📒 Журнал Тевет: строка #' + jRes.row + ' → ' + jRes.status);
    }

    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), isToLayout, role));
  } catch (err) {
    console.error('handleMoveFile_ error:', err);
    tgSendMessage_(
      cfg,
      chatId,
      'Не удалось перенести файл: ' + (err && err.message ? err.message : String(err)),
      msgId,
      buildMenuInlineKeyboard_(role)
    );
  }
}

function handlePhotosForFile_(cfg, chatId, msgId, fileId, role) {
  try {
    const file = DriveApp.getFileById(fileId);
    const cleanTitle = cleanArticleTitleFromFileName_(file.getName());
    runPhotoDispatch_(cfg, chatId, msgId, cleanTitle || file.getName(), role);
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Не удалось получить имя файла для подбора фото: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

// ============================================================================
// GitHub Actions: подбор фото, черновики постов, команда /allow
// ============================================================================

function parsePhotoArgs_(raw) {
  const s = String(raw || '').trim();
  if (!s) return { title: '', source: '' };
  if (s.indexOf('|') !== -1) {
    const parts = s.split('|');
    return { title: parts[0].trim(), source: parts.slice(1).join('|').trim() };
  }
  const urlMatch = s.match(/(https?:\/\/\S+)/);
  if (urlMatch) {
    const url = urlMatch[1].trim();
    const title = s.replace(url, '').trim();
    return { title: title || url, source: url };
  }
  return { title: s, source: '' };
}

function runPhotoDispatch_(cfg, chatId, msgId, rawArgs, role) {
  const parsed = parsePhotoArgs_(rawArgs);
  if (!parsed.title) {
    tgSendMessage_(cfg, chatId, 'Укажите название статьи, например: /photos 19 Кислева', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  dispatchGithubWorkflow_(
    cfg,
    chatId,
    msgId,
    FIND_PHOTOS_WORKFLOW,
    {
      article_title: parsed.title,
      article_source: parsed.source || parsed.title,
      rubric: 'Авто',
      photo_count: '6',
    },
    '🖼 Запустил подбор фото для «' + parsed.title + '».',
    role
  );
}

function handlePostCommand_(cfg, chatId, msgId, userKey, args, role) {
  if (!args) {
    sendPostMenu_(cfg, chatId, msgId);
    return;
  }
  const m = args.match(/^(article|date|site_update)(?:\s+([\s\S]*))?$/i);
  if (!m) {
    sendPostMenu_(cfg, chatId, msgId);
    return;
  }
  const mode = m[1].toLowerCase();
  const rest = (m[2] || '').trim();
  if (mode === 'site_update') {
    dispatchTgDrafts_(cfg, chatId, msgId, 'site_update', '', rest, role);
  } else {
    dispatchTgDrafts_(cfg, chatId, msgId, mode, rest, '', role);
  }
}

function dispatchTgDrafts_(cfg, chatId, msgId, postMode, articleQuery, updateNotes, role) {
  const labels = {
    article: 'пост к статье',
    date: 'пост к дате',
    site_update: 'анонс обновления сайта',
  };
  dispatchGithubWorkflow_(
    cfg,
    chatId,
    msgId,
    TG_DRAFTS_WORKFLOW,
    {
      post_mode: postMode || 'auto',
      article_query: articleQuery || '',
      update_notes: updateNotes || '',
      force_resend: 'false',
    },
    '📣 Запустил черновик (' + (labels[postMode] || postMode) + ')' +
    (articleQuery ? ': «' + articleQuery + '»' : (updateNotes ? ': «' + updateNotes + '»' : '')) + '.',
    role
  );
}

function dispatchGithubWorkflow_(cfg, chatId, msgId, workflowFile, inputs, successPrefix, role) {
  if (!cfg.ghToken) {
    tgSendMessage_(cfg, chatId, 'Не задан GITHUB_SYNC_PAT в Script Properties — запуск GitHub Actions невозможен.', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  const endpoint = 'https://api.github.com/repos/' + cfg.repo + '/actions/workflows/' + workflowFile + '/dispatches';
  try {
    const resp = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + cfg.ghToken,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      payload: JSON.stringify({ ref: 'main', inputs: inputs || {} }),
      muteHttpExceptions: true,
    });
    const code = resp.getResponseCode();
    const actionsUrl = 'https://github.com/' + cfg.repo + '/actions/workflows/' + workflowFile;
    if (code === 204 || (code >= 200 && code < 300)) {
      tgSendMessage_(cfg, chatId, successPrefix + '\nСтатус: ' + actionsUrl, msgId, buildMenuInlineKeyboard_(role));
      return;
    }
    const hint = code === 403 ? '\nПроверьте право Actions: Read and write у GITHUB_SYNC_PAT.' : '';
    tgSendMessage_(
      cfg,
      chatId,
      'Не удалось запустить ' + workflowFile + ' (HTTP ' + code + ').' + hint + '\n' + resp.getContentText().slice(0, 200),
      msgId,
      buildMenuInlineKeyboard_(role)
    );
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка вызова GitHub API: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

function handleAllowCommand_(cfg, chatId, msgId, sender, args, role) {
  if (role !== ROLE_ADMIN) {
    denyRoleMessage_(cfg, chatId, msgId, role);
    return;
  }
  if (!args) {
    tgSendMessage_(
      cfg,
      chatId,
      'Формат: /allow <user_id или @username> [admin|editor|author|smm] [Имя]\nПримеры:\n/allow 123456789 editor Редактор\n/allow 123456789 author Пинхас\n/allow @ivan_smm smm Иван',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }
  const parts = args.split(/\s+/);
  const target = parts[0];
  let roleArg = ROLE_AUTHOR;
  let nameStart = 1;
  if (parts.length > 1) {
    const maybeRole = parts[1].toLowerCase();
    if (VALID_ROLES[maybeRole]) {
      roleArg = maybeRole;
      nameStart = 2;
    }
  }
  const nameArg = parts.slice(nameStart).join(' ').trim();
  try {
    const res = upsertAllowedUser_(cfg, target, roleArg, nameArg);
    const label = res.userId || res.username;
    const verb = res.updated ? 'Обновлён' : 'Добавлен';
    tgSendMessage_(
      cfg,
      chatId,
      '✅ ' + verb + ' в Bot_Allowed_Users: ' + label +
      ' · роль: ' + res.role + ' (' + getRoleLabel_(res.role) + ')' +
      (res.name ? ' · ' + res.name : '') +
      '\nКеш сброшен — доступ активен сразу.',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка обновления Bot_Allowed_Users: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

// ============================================================================
// Совместимость со старым форматом POST-загрузки
// ============================================================================

function handleLegacyUpload_(payload) {
  const cfg = getConfig_();
  const folderId = payload.folderId || cfg.sparkFolderId;
  const fileName = String(payload.fileName || 'article.txt');
  const mimeType = payload.mimeType || 'application/octet-stream';

  let blob;
  if (payload.contentBase64) {
    blob = Utilities.newBlob(Utilities.base64Decode(payload.contentBase64), mimeType, fileName);
  } else {
    blob = Utilities.newBlob(String(payload.content || ''), 'text/plain; charset=UTF-8', fileName);
  }

  const file = DriveApp.getFolderById(folderId).createFile(blob);
  return jsonOutput_({
    ok: true,
    fileId: file.getId(),
    fileName: file.getName(),
    url: file.getUrl(),
    folderId: folderId,
  });
}
