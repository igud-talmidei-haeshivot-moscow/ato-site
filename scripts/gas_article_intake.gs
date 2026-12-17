/**
 * АТО БОТ — мгновенный Telegram webhook в Google Apps Script (<1 сек).
 *
 * Возможности:
 * - Автоопределение типа POST-запроса:
 *   1) Live Telegram Update (update_id + message / callback_query)
 *   2) Legacy прямая загрузка { fileName, contentBase64 / content, folderId }
 * - По умолчанию принимает ТОЛЬКО личные сообщения (chat.type === 'private').
 *   Если задан Script Property TG_INTAKE_CHAT_ID — слушает только указанный чат.
 * - Allowlist: TG_ALLOWED_USERS (ID и/или @username через запятую). Если пуст — не блокирует.
 * - Меню (/start, /menu) с inline-кнопками:
 *   - 📝 Прислать статью (режим ожидания текста или файла, TTL 30 мин)
 *   - 🖼 Подобрать фото для статьи (запуск GitHub Actions find-photos.yml)
 *   - ℹ️ Статус (user_id, @username, проверка настроек, режим webhook)
 * - Приём статей ТОЛЬКО по команде /article или кнопке (никакой автозагрузки случайных сообщений).
 * - Маршрутизация: #навёрстку / #наверстку / #финал -> «На вёрстку», иначе -> «редакция спарка».
 * - Антиспам и дедупликация: игнорирует текст < 10 символов без вложения, SHA-256 дедуп на 3 часа,
 *   дедуп update_id на 10 минут.
 *
 * Необходимые Script Properties (Настройки проекта -> Свойства скрипта):
 * - TG_BOT_TOKEN       (обязательно) токен Telegram-бота
 * - WEB_APP_URL        (обязательно для setupWebhook) URL развёрнутого веб-приложения /exec
 * - GITHUB_SYNC_PAT    (для /photos) GitHub PAT с правом Actions: Read and write
 * - TG_ALLOWED_USERS   (рекомендуется) напр.: 123456789,@moti
 * - TG_INTAKE_CHAT_ID  (опционально) если пусто — только ЛС
 * - GITHUB_REPOSITORY  (опционально) по умолчанию igud-talmidei-haeshivot-moscow/ato-site
 */

const DEFAULT_SPARK_FOLDER_ID = '1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw'; // редакция спарка
const DEFAULT_LAYOUT_FOLDER_ID = '1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR'; // На вёрстку
const DEFAULT_GITHUB_REPO = 'igud-talmidei-haeshivot-moscow/ato-site';
const FIND_PHOTOS_WORKFLOW = 'find-photos.yml';

const BTN_ARTICLE = '📝 Прислать статью';
const BTN_PHOTOS = '🖼 Подобрать фото для статьи';
const BTN_STATUS = 'ℹ️ Статус';

const PENDING_TTL_SECONDS = 1800;      // 30 минут
const DEDUP_TTL_SECONDS = 10800;       // 3 часа
const UPDATE_DEDUP_TTL_SECONDS = 600;  // 10 минут
const MIN_ARTICLE_TEXT_LEN = 10;

const ROUTING_TAGS = ['#навёрстку', '#наверстку', '#финал'];

/**
 * Точка входа Web App (POST).
 */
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

      const isCmd = isBotCommandUpdate_(payload);
      if (!isCmd && hasProcessedUpdate_(payload.update_id)) {
        setDebugBranch_('dedup_update');
        flushDebug_();
        return okText_('ok');
      }
      handleTelegramUpdate_(payload);
      // Помечаем update_id как обработанный ТОЛЬКО ПОСЛЕ успешного выполнения
      if (!isCmd) {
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
    // Всегда возвращаем HTTP 200 для Telegram, чтобы не было бесконечных ретраев.
    return okText_('ok');
  }
}

/**
 * Небольшая проверка работоспособности через браузер (GET).
 */
function doGet() {
  const cfg = getConfig_();
  return jsonOutput_({
    ok: true,
    service: 'ATO Telegram Webhook',
    mode: 'webhook',
    hasBotToken: Boolean(cfg.botToken),
    hasGithubToken: Boolean(cfg.ghToken),
    allowlistEnabled: cfg.allowlistEnabled,
    repo: cfg.repo,
  });
}

/**
 * Одноразовая настройка Telegram Webhook + списка команд бота.
 * Запускать вручную из редактора Apps Script после публикации веб-приложения.
 */
function setupWebhook() {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  }
  if (!cfg.webAppUrl) {
    throw new Error('Не задано свойство скрипта WEB_APP_URL (URL вида https://script.google.com/macros/s/.../exec)');
  }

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
      { command: 'article', description: 'Прислать статью на Google Диск' },
      { command: 'photos', description: 'Подобрать фото для статьи' },
      { command: 'status', description: 'Статус бота и мой Telegram ID' },
    ],
  });
  console.log('setMyCommands:', JSON.stringify(cmdRes));

  return { webhook: whRes, commands: cmdRes };
}

/**
 * Проверка текущего статуса webhook в Telegram.
 */
function webhookInfo() {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  }
  const info = tgApi_(cfg.botToken, 'getWebhookInfo', {});
  console.log('getWebhookInfo:', JSON.stringify(info, null, 2));
  return info;
}

/**
 * Удаление webhook (если понадобится вернуться на polling).
 */
function removeWebhook() {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  }
  const res = tgApi_(cfg.botToken, 'deleteWebhook', { drop_pending_updates: false });
  console.log('deleteWebhook:', JSON.stringify(res));
  return res;
}


// ============================================================================
// Самодиагностика (LAST_DEBUG в Script Properties)
// ============================================================================

let LAST_DEBUG_CTX_ = null;

function initDebugCtx_() {
  LAST_DEBUG_CTX_ = {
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
  try {
    PropertiesService.getScriptProperties().setProperty(
      'LAST_DEBUG',
      JSON.stringify(LAST_DEBUG_CTX_).slice(0, 8000)
    );
  } catch (e) {
    console.error('flushDebug_ error:', e);
  }
}

/**
 * Показать результат последнего вызова doPost(e) прямо в редакторе Apps Script.
 */
function showLastDebug() {
  const raw = PropertiesService.getScriptProperties().getProperty('LAST_DEBUG');
  Logger.log(raw || 'LAST_DEBUG пуст — ещё не было ни одного вызова doPost с этой версией.');
  return raw;
}

/**
 * Быстрая проверка отправки сообщения напрямую из редактора (без webhook).
 */
function testSendStatusNow() {
  const cfg = getConfig_();
  if (!cfg.botToken) {
    Logger.log('ERROR: Не задано свойство TG_BOT_TOKEN');
    return { ok: false, error: 'missing TG_BOT_TOKEN' };
  }
  const dbg = initDebugCtx_();
  dbg.branch = 'manual_test_send';
  const targetChatId = '8799770197';
  const res = tgSendMessage_(
    cfg,
    targetChatId,
    '✅ Тест связи АТО БОТ (Apps Script webhook) прошёл успешно!',
    null,
    buildMenuInlineKeyboard_()
  );
  Logger.log('HTTP=' + dbg.tgApiCode + ' BODY=' + dbg.tgApiBody);
  Logger.log('RESULT=' + JSON.stringify(res));
  flushDebug_();
  return { httpCode: dbg.tgApiCode, body: dbg.tgApiBody, result: res };
}


// ============================================================================
// Конфигурация и утилиты
// ============================================================================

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
  const allowedUsersRaw = getProp('TG_ALLOWED_USERS');
  const allowed = parseAllowedUsers_(allowedUsersRaw);

  return {
    botToken: botToken,
    webAppUrl: getProp('WEB_APP_URL'),
    ghToken: ghToken,
    repo: getProp('GITHUB_REPOSITORY', DEFAULT_GITHUB_REPO),
    sparkFolderId: getProp('SPARK_EDIT_FOLDER_ID', DEFAULT_SPARK_FOLDER_ID),
    layoutFolderId: getProp('LAYOUT_FOLDER_ID', DEFAULT_LAYOUT_FOLDER_ID),
    allowedChatId: getProp('TG_INTAKE_CHAT_ID'),
    allowedUsersRaw: allowedUsersRaw,
    allowedIds: allowed.ids,
    allowedUsernames: allowed.usernames,
    allowlistEnabled: allowed.ids.size > 0 || allowed.usernames.size > 0,
  };
}

function okText_(txt) {
  return ContentService
    .createTextOutput(txt || 'ok')
    .setMimeType(ContentService.MimeType.TEXT);
}

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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

function isUserAllowed_(sender, cfg) {
  if (!cfg.allowlistEnabled) return true;
  if (!sender || typeof sender !== 'object') return false;

  const uid = sender.id !== undefined ? String(sender.id).trim() : '';
  const uname = sender.username ? String(sender.username).trim().replace(/^@+/, '').toLowerCase() : '';

  if (uid && cfg.allowedIds.has(uid)) return true;
  if (uname && cfg.allowedUsernames.has(uname)) return true;
  return false;
}

function shouldProcessChat_(chat, cfg) {
  if (!chat || typeof chat !== 'object') return false;
  const chatId = chat.id !== undefined ? String(chat.id) : '';
  const chatType = chat.type ? String(chat.type) : '';

  if (cfg.allowedChatId) {
    return chatId === cfg.allowedChatId;
  }
  return chatType === 'private';
}

function hasProcessedUpdate_(updateId) {
  const cache = CacheService.getScriptCache();
  return Boolean(cache.get('tg_upd_' + String(updateId)));
}

function markUpdateProcessed_(updateId) {
  const cache = CacheService.getScriptCache();
  cache.put('tg_upd_' + String(updateId), '1', UPDATE_DEDUP_TTL_SECONDS);
}

function isBotCommandUpdate_(payload) {
  if (!payload || !payload.message || !payload.message.text) return false;
  const txt = String(payload.message.text).trim();
  return /^\/(start|menu|help|status|article|photos)(?:@\w+)?(?:\s|$)/i.test(txt);
}

function sha256Hex_(inputBytesOrString) {
  const bytes = typeof inputBytesOrString === 'string'
    ? Utilities.newBlob(inputBytesOrString).getBytes()
    : inputBytesOrString;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return digest.map(function(b) {
    const v = (b < 0 ? b + 256 : b);
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function isDuplicateContent_(hashHex) {
  const cache = CacheService.getScriptCache();
  const key = 'tg_hash_' + hashHex.slice(0, 40);
  return Boolean(cache.get(key));
}

function markContentProcessed_(hashHex) {
  const cache = CacheService.getScriptCache();
  const key = 'tg_hash_' + hashHex.slice(0, 40);
  cache.put(key, '1', DEDUP_TTL_SECONDS);
}

function setPendingAction_(userKey, action) {
  const cache = CacheService.getScriptCache();
  const key = 'tg_pend_' + String(userKey);
  if (!action) {
    cache.remove(key);
  } else {
    cache.put(key, String(action), PENDING_TTL_SECONDS);
  }
}

function getPendingAction_(userKey) {
  const cache = CacheService.getScriptCache();
  return cache.get('tg_pend_' + String(userKey)) || '';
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

function formatDateMoscow_() {
  return Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyyy-MM-dd');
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
      return { folderId: cfg.layoutFolderId, folderName: 'На вёрстку' };
    }
  }
  return { folderId: cfg.sparkFolderId, folderName: 'редакция спарка' };
}

// ============================================================================
// Telegram API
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

function buildMenuInlineKeyboard_() {
  return {
    inline_keyboard: [
      [{ text: BTN_ARTICLE, callback_data: 'menu:article' }],
      [{ text: BTN_PHOTOS, callback_data: 'menu:photos' }],
      [{ text: BTN_STATUS, callback_data: 'menu:status' }],
    ],
  };
}

function tgDownloadFileBlob_(botToken, fileId, fallbackName) {
  const info = tgApi_(botToken, 'getFile', { file_id: fileId });
  if (!info || !info.ok || !info.result || !info.result.file_path) {
    throw new Error('Не удалось получить путь файла в Telegram getFile');
  }
  const filePath = info.result.file_path;
  const downloadUrl = 'https://api.telegram.org/file/bot' + botToken + '/' + filePath;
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

  // Проверка чата и allowlist
  if (!shouldProcessChat_(chat, cfg)) {
    setDebugBranch_('cb_ignored_group');
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }
  if (!isUserAllowed_(sender, cfg)) {
    setDebugBranch_('cb_blocked_allowlist');
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }

  const chatId = chat.id;
  const userKey = sender.id !== undefined ? String(sender.id) : String(chatId);
  const rawData = String(cb.data || '').trim().toLowerCase();
  const action = rawData.indexOf('menu:') === 0 ? rawData.slice(5) : rawData;

  // Мгновенно гасим спиннер на кнопке
  tgAnswerCallback_(cfg, cb.id, '');

  if (action === 'article') {
    setPendingAction_(userKey, 'article');
    sendArticlePrompt_(cfg, chatId, msg.message_id);
    return;
  }
  if (action === 'photos') {
    setPendingAction_(userKey, 'photos');
    sendPhotosPrompt_(cfg, chatId, msg.message_id);
    return;
  }
  if (action === 'status') {
    setPendingAction_(userKey, '');
    sendStatus_(cfg, chatId, sender, msg.message_id);
    return;
  }

  sendMenu_(cfg, chatId, msg.message_id);
}

function handleMessage_(msg, cfg) {
  const chat = msg.chat || {};
  const sender = msg.from || {};

  // Проверка чата и allowlist
  if (!shouldProcessChat_(chat, cfg)) {
    setDebugBranch_('ignored_group');
    return;
  }
  if (!isUserAllowed_(sender, cfg)) {
    setDebugBranch_('blocked_allowlist');
    return;
  }

  const chatId = chat.id;
  const msgId = msg.message_id;
  const userKey = sender.id !== undefined ? String(sender.id) : String(chatId);

  const doc = msg.document || null;
  const caption = String(msg.caption || '').trim();
  const text = String(msg.text || '').trim();

  // 1. Вложенный файл (.docx, .doc, .pdf, .txt и др.)
  if (doc) {
    const capMatch = caption.match(/^\/article(?:@\w+)?(?:\s+([\s\S]*))?$/i);
    if (capMatch) {
      setPendingAction_(userKey, '');
      saveArticleSubmission_(cfg, chatId, msgId, sender, doc, (capMatch[1] || '').trim(), '');
      return;
    }

    if (getPendingAction_(userKey) === 'article') {
      const ok = saveArticleSubmission_(cfg, chatId, msgId, sender, doc, caption, '');
      if (ok) setPendingAction_(userKey, '');
      return;
    }

    tgSendMessage_(
      cfg,
      chatId,
      'Чтобы прислать статью, нажмите «' + BTN_ARTICLE + '» или отправьте /article (либо добавьте /article в подпись к файлу).',
      msgId,
      buildMenuInlineKeyboard_()
    );
    return;
  }

  if (!text) return;

  // 2. Команды
  const cmdMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (cmdMatch) {
    const cmd = cmdMatch[1].toLowerCase();
    const args = (cmdMatch[2] || '').trim();

    if (cmd === 'start' || cmd === 'menu' || cmd === 'help') {
      setDebugBranch_('cmd_' + cmd);
      setPendingAction_(userKey, '');
      sendMenu_(cfg, chatId, msgId);
      return;
    }
    if (cmd === 'status') {
      setDebugBranch_('cmd_status');
      setPendingAction_(userKey, '');
      sendStatus_(cfg, chatId, sender, msgId);
      return;
    }
    if (cmd === 'article') {
      if (args) {
        setPendingAction_(userKey, '');
        saveArticleSubmission_(cfg, chatId, msgId, sender, null, '', args);
      } else {
        setPendingAction_(userKey, 'article');
        sendArticlePrompt_(cfg, chatId, msgId);
      }
      return;
    }
    if (cmd === 'photos') {
      setDebugBranch_(args ? 'cmd_photos_args' : 'cmd_photos_prompt');
      if (args) {
        setPendingAction_(userKey, '');
        runPhotoDispatch_(cfg, chatId, msgId, args);
      } else {
        setPendingAction_(userKey, 'photos');
        sendPhotosPrompt_(cfg, chatId, msgId);
      }
      return;
    }
    return;
  }

  // 3. Текстовые кнопки reply-клавиатуры (если осталась старая клавиатура)
  const btnAction = matchMenuButton_(text);
  if (btnAction === 'article') {
    setPendingAction_(userKey, 'article');
    sendArticlePrompt_(cfg, chatId, msgId);
    return;
  }
  if (btnAction === 'photos') {
    setPendingAction_(userKey, 'photos');
    sendPhotosPrompt_(cfg, chatId, msgId);
    return;
  }
  if (btnAction === 'status') {
    setPendingAction_(userKey, '');
    sendStatus_(cfg, chatId, sender, msgId);
    return;
  }

  // 4. Активный режим ожидания после кнопки или команды
  const pending = getPendingAction_(userKey);
  if (pending === 'photos') {
    setPendingAction_(userKey, '');
    runPhotoDispatch_(cfg, chatId, msgId, text);
    return;
  }

  if (pending === 'article') {
    const ok = saveArticleSubmission_(cfg, chatId, msgId, sender, null, '', text);
    if (ok) setPendingAction_(userKey, '');
    return;
  }

  // 5. Случайное сообщение без активного режима -> антиспам для короткого мусора
  if (text.length < MIN_ARTICLE_TEXT_LEN) {
    return;
  }

  tgSendMessage_(
    cfg,
    chatId,
    'Чтобы прислать статью, нажмите «' + BTN_ARTICLE + '» или отправьте /article.\nДля подбора фото — «' + BTN_PHOTOS + '» или /photos.',
    msgId,
    buildMenuInlineKeyboard_()
  );
}

// ============================================================================
// Ответы меню и статуса
// ============================================================================

function sendMenu_(cfg, chatId, replyToMessageId) {
  const txt = [
    'АТО БОТ — редакционный помощник (мгновенный режим webhook).',
    '',
    'Выберите действие:',
    '• ' + BTN_ARTICLE + ' — сохранить текст или файл на Google Диск',
    '• ' + BTN_PHOTOS + ' — запустить подбор фотографий через GitHub Actions',
    '• ' + BTN_STATUS + ' — проверить настройки и ваш Telegram ID',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildMenuInlineKeyboard_());
}

function sendArticlePrompt_(cfg, chatId, replyToMessageId) {
  const txt = [
    'Режим приёма статьи включён (на 30 минут).',
    'Отправьте следующим сообщением текст статьи или файл (.docx, .doc, .pdf, .txt).',
    '',
    'По умолчанию сохраняю в «редакция спарка».',
    'Если добавить #навёрстку или #финал — сохраню в «На вёрстку».',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildMenuInlineKeyboard_());
}

function sendPhotosPrompt_(cfg, chatId, replyToMessageId) {
  const txt = [
    'Режим подбора фото включён (на 30 минут).',
    'Пришлите название статьи или тему, например:',
    '20 Тевета',
    'или с ссылкой на источник:',
    '19 Кислева | https://example.com/article',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildMenuInlineKeyboard_());
}

function sendStatus_(cfg, chatId, sender, replyToMessageId) {
  const uid = (sender && sender.id !== undefined) ? String(sender.id) : 'неизвестно';
  const uname = (sender && sender.username) ? '@' + sender.username : 'не задан';
  const allowCount = cfg.allowedIds.size + cfg.allowedUsernames.size;
  const allowStatus = cfg.allowlistEnabled
    ? '✅ включён (' + allowCount + ' зап.)'
    : '⚠️ не задан (доступны все ЛС)';

  const lines = [
    'ℹ️ Статус АТО БОТ',
    'Режим: webhook (Google Apps Script, <1 сек)',
    '',
    'Ваш Telegram ID: ' + uid,
    'Ваш username: ' + uname,
    '',
    'TG_BOT_TOKEN: ' + (cfg.botToken ? '✅' : '❌'),
    'GITHUB_SYNC_PAT: ' + (cfg.ghToken ? '✅' : '❌'),
    'TG_ALLOWED_USERS: ' + allowStatus,
    'Чат-фильтр: ' + (cfg.allowedChatId ? cfg.allowedChatId : 'только ЛС (private)'),
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_());
}

// ============================================================================
// Сохранение статей на Google Диск
// ============================================================================

function saveArticleSubmission_(cfg, chatId, msgId, sender, doc, captionText, plainText) {
  try {
    const dateStr = formatDateMoscow_();
    const author = sanitizeFilenamePart_(extractAuthor_(sender), 'АТО', 30);

    if (doc) {
      const routing = resolveDestination_(captionText, cfg);
      const originalName = doc.file_name || 'article.txt';
      const safeName = dateStr + '_' + author + '_' + sanitizeFilenamePart_(originalName.replace(/\.[^.]+$/, ''), 'file', 50);
      const extMatch = originalName.match(/(\.[A-Za-z0-9]{1,10})$/);
      const ext = extMatch ? extMatch[1] : '';
      const finalName = safeName + ext;

      const blob = tgDownloadFileBlob_(cfg.botToken, doc.file_id, finalName);
      const hashHex = sha256Hex_(blob.getBytes());
      if (isDuplicateContent_(hashHex)) {
        tgSendMessage_(cfg, chatId, 'Этот файл уже был недавно сохранён (пропускаю дубликат).', msgId, buildMenuInlineKeyboard_());
        return true;
      }

      const folder = DriveApp.getFolderById(routing.folderId);
      const file = folder.createFile(blob).setName(finalName);
      markContentProcessed_(hashHex);

      tgSendMessage_(
        cfg,
        chatId,
        'Принято в «' + routing.folderName + '».\nФайл: ' + finalName + '\n' + file.getUrl(),
        msgId,
        buildMenuInlineKeyboard_()
      );
      return true;
    }

    // Обычный текст статьи
    const textBody = String(plainText || '').trim();
    if (textBody.length < MIN_ARTICLE_TEXT_LEN) {
      tgSendMessage_(
        cfg,
        chatId,
        'Текст слишком короткий (меньше ' + MIN_ARTICLE_TEXT_LEN + ' символов). Пришлите текст статьи или файл.',
        msgId,
        buildMenuInlineKeyboard_()
      );
      return false;
    }

    const hashHex = sha256Hex_(textBody);
    if (isDuplicateContent_(hashHex)) {
      tgSendMessage_(cfg, chatId, 'Эта статья уже была недавно сохранена (пропускаю дубликат).', msgId, buildMenuInlineKeyboard_());
      return true;
    }

    const routing = resolveDestination_(textBody, cfg);
    const firstLine = textBody.split('\n')[0].trim();
    const slug = sanitizeFilenamePart_(firstLine, 'article', 55);
    const fileName = dateStr + '_' + author + '_' + slug + '.txt';

    const folder = DriveApp.getFolderById(routing.folderId);
    const blob = Utilities.newBlob(textBody, 'text/plain; charset=UTF-8', fileName);
    const file = folder.createFile(blob);
    markContentProcessed_(hashHex);

    tgSendMessage_(
      cfg,
      chatId,
      'Принято в «' + routing.folderName + '».\nФайл: ' + fileName + '\n' + file.getUrl(),
      msgId,
      buildMenuInlineKeyboard_()
    );
    return true;
  } catch (err) {
    console.error('saveArticleSubmission_ error:', err);
    tgSendMessage_(
      cfg,
      chatId,
      'Ошибка при сохранении статьи на Google Диск: ' + (err && err.message ? err.message : String(err)),
      msgId,
      buildMenuInlineKeyboard_()
    );
    return false;
  }
}

// ============================================================================
// Запуск подбора фото через GitHub Actions API
// ============================================================================

function parsePhotoArgs_(raw) {
  const s = String(raw || '').trim();
  if (!s) return { title: '', source: '' };
  if (s.indexOf('|') !== -1) {
    const parts = s.split('|');
    return {
      title: parts[0].trim(),
      source: parts.slice(1).join('|').trim(),
    };
  }
  const urlMatch = s.match(/(https?:\/\/\S+)/);
  if (urlMatch) {
    const url = urlMatch[1].trim();
    const title = s.replace(url, '').trim();
    return { title: title || url, source: url };
  }
  return { title: s, source: '' };
}

function runPhotoDispatch_(cfg, chatId, msgId, rawArgs) {
  const parsed = parsePhotoArgs_(rawArgs);
  if (!parsed.title) {
    tgSendMessage_(cfg, chatId, 'Укажите название статьи, например: /photos 19 Кислева', msgId, buildMenuInlineKeyboard_());
    return;
  }
  if (!cfg.ghToken) {
    tgSendMessage_(
      cfg,
      chatId,
      'Не задано свойство GITHUB_SYNC_PAT в Google Apps Script — не могу запустить подбор фото.',
      msgId,
      buildMenuInlineKeyboard_()
    );
    return;
  }

  const endpoint = 'https://api.github.com/repos/' + cfg.repo + '/actions/workflows/' + FIND_PHOTOS_WORKFLOW + '/dispatches';
  const payload = {
    ref: 'main',
    inputs: {
      article_title: parsed.title,
      article_source: parsed.source || parsed.title,
      rubric: 'Авто',
      photo_count: '6',
    },
  };

  try {
    const resp = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + cfg.ghToken,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const code = resp.getResponseCode();
    const actionsUrl = 'https://github.com/' + cfg.repo + '/actions/workflows/' + FIND_PHOTOS_WORKFLOW;

    if (code === 204 || (code >= 200 && code < 300)) {
      tgSendMessage_(
        cfg,
        chatId,
        'Запустил подбор фото для «' + parsed.title + '».\nСтатус: ' + actionsUrl,
        msgId,
        buildMenuInlineKeyboard_()
      );
      return;
    }

    let hint = '';
    if (code === 403) {
      hint = '\nПроверьте, что у токена GITHUB_SYNC_PAT включено право Actions: Read and write.';
    } else if (code === 401) {
      hint = '\nПроверьте актуальность токена GITHUB_SYNC_PAT.';
    }
    const errText = resp.getContentText().slice(0, 220);
    tgSendMessage_(
      cfg,
      chatId,
      'Не удалось запустить подбор фото (HTTP ' + code + ').' + hint + (errText ? '\n' + errText : ''),
      msgId,
      buildMenuInlineKeyboard_()
    );
  } catch (err) {
    console.error('runPhotoDispatch_ error:', err);
    tgSendMessage_(
      cfg,
      chatId,
      'Ошибка вызова GitHub API: ' + (err && err.message ? err.message : String(err)),
      msgId,
      buildMenuInlineKeyboard_()
    );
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
    const decoded = Utilities.base64Decode(payload.contentBase64);
    blob = Utilities.newBlob(decoded, mimeType, fileName);
  } else {
    blob = Utilities.newBlob(String(payload.content || ''), 'text/plain; charset=UTF-8', fileName);
  }

  const folder = DriveApp.getFolderById(folderId);
  const file = folder.createFile(blob);

  return jsonOutput_({
    ok: true,
    fileId: file.getId(),
    fileName: file.getName(),
    url: file.getUrl(),
    folderId: folderId,
  });
}
