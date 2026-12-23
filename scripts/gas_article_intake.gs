/**
 * АТО БОТ (v6.4) — мгновенный Telegram webhook в Google Apps Script (<1 сек).
 *
 * Новое в v6.4:
 * - Пошаговый мастер «📣 Сделать пост» (/post) для ролей admin и smm (без ручных хэштегов):
 *   выбор типа (site_update / news / new_issue / spoiler) → 1 короткое сообщение → карточка предпросмотра
 *   с авто-хэштегом → «🚀 Запустить черновик» (workflow_dispatch tg-drafts.yml), «✏️ Изменить текст» или «❌ Отмена».
 * - Состояние мастера хранится в CacheService (TTL 15 минут) с аккуратной обработкой /cancel, отсутствующего токена и ошибок inputs.
 * - Обновлена справка /help для ролей admin и smm.
 *
 * Возможности v6.3 (полностью сохранены):
 * - Новая папка «корректура (чужие статьи)» (1m-9A4ubN_3GEHolFmvPELjk8BJrvpzum):
 *   выбор папки при /article («редакция спарка» vs «корректура (чужие статьи)»),
 *   /apply_fixes («✅ Применить правки») для замены (было → стало) / (было -> стало) в Google Docs,
 *   опциональный /proofread («🔎 Автокорректура») через GEMINI_API_KEY (только орфография/пунктуация).
 * - Публичная роль reader для незнакомых пользователей в ЛС (ровно 2 кнопки):
 *   • ❓ Анонимный вопрос → вкладка Reader_Questions в АТО_Архив_Сайта (без user_id рядом с текстом)
 *   • 🔔 Новый выпуск → подписка/отписка во вкладке Release_Subscribers
 * - Учётность авторов, задачи и умные пинги:
 *   • ➕ Новая задача (/newtask, admin/editor) — выбор автора из Bot_Allowed_Users, запись в журнал и ЛС автору с «✅ Принял»
 *   • sendDeadlineDigest() / /digest — личный пинг автору за 2 дня / в день сдачи / при просрочке с кнопками
 *     «✅ Успею», «⏳ Нужен +1 день», «🆘 Нужна помощь» (ответ пишется в «Примечание от автора»)
 * - ✅ Чеклист выпуска (/checklist, admin/editor) — готовность номера и статьи без PDF
 * - Голосовые сообщения (voice): сохранение аудио в Drive + расшифровка в Google Doc при наличии GEMINI_API_KEY
 */

const APP_VERSION = 'v6.5';
const OWNER_USER_ID = '8799770197';

const DEFAULT_SPARK_FOLDER_ID = '1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw';     // редакция спарка
const DEFAULT_PROOFREAD_FOLDER_ID = '1m-9A4ubN_3GEHolFmvPELjk8BJrvpzum'; // корректура (чужие статьи)
const DEFAULT_LAYOUT_FOLDER_ID = '1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR';    // На вёрстку
const DEFAULT_READY_FOLDER_ID = '1TlOSUxcJRKatSFxNaMhJJiMG28JiQyk6';     // Готово к сборке (Льву)
const DEFAULT_ARCHIVE_SHEET_ID = '1LfdjFX7AtPS-s8mzWMTcWnDHw6ABnSsO6uHakRDrdG4'; // АТО_Архив_Сайта
const DEFAULT_JOURNAL_SHEET_ID = '1JCzB_e1glO-MkKuDXZFvrGXX_VCIRVkpNme-n6Xg_uk'; // Редакционный_журнал_Тевет

const ALLOWLIST_SHEET_NAME = 'Bot_Allowed_Users';
const ALLOWLIST_CACHE_KEY = 'tg_allowlist_sheet_v3';
const JOURNAL_SHEET_NAME = 'Редакционный журнал - Тевет';
const SITE_EXPORT_SHEET_NAME = 'Site_Export';
const READER_QUESTIONS_SHEET_NAME = 'Reader_Questions';
const READER_QUESTION_ROUTES_PROP = 'READER_QUESTION_ROUTES';
const QUESTION_REPLY_MAX_ROUTES = 200;
const QUESTION_REPLY_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const QUESTION_REPLY_DRAFT_TTL_SECONDS = 1800;
const RELEASE_SUBSCRIBERS_SHEET_NAME = 'Release_Subscribers';
const QUOTES_SHEET_NAME = 'Quotes';
const DEFAULT_QUOTE_CARDS_BASE_URL = 'https://igud-talmidei-haeshivot-moscow.github.io/ato-site/data/quote_cards';
const QUOTES_CACHE_KEY = 'tg_quotes_pool_v1';
const QUOTES_CACHE_TTL_SECONDS = 600;
const USERS_SHEET_NAME = 'Users';
const USER_VALID_ROLE_STATUSES = {
  'Ученик ешивы': true,
  'Выпускник': true,
  'Семья / друг АТО': true,
  'Гость': true,
};
const USER_VALID_INTERESTS = {
  'хасидус': true,
  'история': true,
  'нигуним': true,
  'тесты': true,
  'новости': true,
};
const USERS_HEADERS = [
  'telegram_id',
  'username',
  'first_name',
  'display_name',
  'role_status',
  'yeshiva_or_city',
  'interests',
  'streak_days',
  'best_streak',
  'last_visit_date',
  'total_visits',
  'created_at',
  'updated_at',
  'consent_given',
  'show_in_leaderboard',
];
const ATO_SITE_URL = 'https://igud-talmidei-haeshivot-moscow.github.io/ato-site/';

const DEFAULT_GITHUB_REPO = 'igud-talmidei-haeshivot-moscow/ato-site';
const FIND_PHOTOS_WORKFLOW = 'find-photos.yml';
const TG_DRAFTS_WORKFLOW = 'tg-drafts.yml';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const BTN_ARTICLE = '📝 Прислать статью';
const BTN_PHOTOS = '🖼 Подобрать фото';
const BTN_POST = '📣 Сделать пост';
const BTN_QUEUE = '📂 Что в работе';
const BTN_PLAN = '📊 План выпуска';
const BTN_CHECKLIST = '✅ Чеклист выпуска';
const BTN_NEWTASK = '➕ Новая задача';
const BTN_DIGEST = '⏰ Дедлайны';
const BTN_APPLY_FIXES = '✅ Применить правки';
const BTN_PROOFREAD = '🔎 Автокорректура';
const BTN_QUESTIONS = '❓ Вопросы';
const BTN_RELEASE_NOTIFY = '🔔 Рассылка выпуска';
const BTN_STATS = '📈 Статистика сайта';
const BTN_ALLOW_HELP = '👥 Добавить доступ';
const BTN_STATUS = 'ℹ️ Статус';
const BTN_HELP = '❓ Как пользоваться';
const BTN_READER_WISDOM = '🌿 Получить мысль';
const BTN_READER_ASK = '❓ Анонимный вопрос';
const BTN_READER_SUB = '🔔 Новый выпуск';

const ROLE_ADMIN = 'admin';
const ROLE_EDITOR = 'editor';
const ROLE_AUTHOR = 'author';
const ROLE_SMM = 'smm';
const ROLE_READER = 'reader';
const VALID_ROLES = { admin: true, editor: true, author: true, smm: true };
const ROLE_LABELS = {
  admin: 'администратор',
  editor: 'редактор',
  author: 'автор',
  smm: 'SMM',
  reader: 'читатель',
};

const JOURNAL_STATUS_CODES = [
  { code: 'd', label: 'Черновик / Идея' },
  { code: 'w', label: 'В работе' },
  { code: 'e', label: 'На редактуре' },
  { code: 'l', label: 'На дизайне' },
  { code: 'g', label: 'Готово' },
  { code: 'p', label: 'Опубликовано' },
];

const STATUS_BY_CODE = {
  d: 'Черновик / Идея',
  w: 'В работе',
  e: 'На редактуре',
  l: 'На дизайне',
  g: 'Готово',
  p: 'Опубликовано',
};

const PENDING_TTL_SECONDS = 1800;       // 30 минут
const ARTICLE_BUF_TTL_SECONDS = 1800;   // 30 минут
const POST_WIZARD_TTL_SECONDS = 900;    // 15 минут (мастер постов SMM)
const RELEASE_NOTIFY_TTL_SECONDS = 900; // 15 минут (мастер рассылки выпуска)
const QUESTIONS_PAGE_SIZE = 2;          // вопросов на страницу в /questions

const POST_WIZARD_TYPES = {
  site_update: {
    mode: 'site_update',
    label: '✨ Обновление сайта',
    shortLabel: 'обновление сайта',
    hashtag: '#обновление_сайта',
    hint: 'Напишите в 1 коротком сообщении: что добавили на сайт, зачем это открыть и ссылку (если есть).',
    example: 'Пример: Добавили квиз по недельной главе Ваигаш и 5 новых нигуним — https://igud-talmidei-haeshivot-moscow.github.io/ato-site/',
  },
  news: {
    mode: 'news',
    label: '📰 Новости ешивы',
    shortLabel: 'новости ешивы',
    hashtag: '#новости',
    hint: 'Напишите в 1 коротком сообщении: что произошло в ешиве, дату/повод и главные детали (или ссылку).',
    example: 'Пример: 19 Кислева прошёл фарбренген в ешиве, было 60 учеников и гости из других городов.',
  },
  new_issue: {
    mode: 'new_issue',
    label: '📖 Новый выпуск',
    shortLabel: 'новый выпуск',
    hashtag: '#новый_выпуск',
    hint: 'Напишите в 1 коротком сообщении: месяц/номер выпуска, главную тему и ссылку (если уже есть).',
    example: 'Пример: Выпуск за месяц Тевет: главная тема — Асара бе-Тевет, статьи о тшуве и нигун месяца.',
  },
  spoiler: {
    mode: 'spoiler',
    label: '👀 Спойлер',
    shortLabel: 'спойлер',
    hashtag: '#спойлер',
    hint: 'Напишите в 1 коротком сообщении: на что намекаем и когда ждать анонс.',
    example: 'Пример: Скоро покажем новый раздел на сайте и свежий выпуск — анонс в этот четверг.',
  },
};

const POST_WIZARD_ORDER = ['site_update', 'news', 'new_issue', 'spoiler'];
const DEDUP_TTL_SECONDS = 10800;        // 3 часа
const UPDATE_DEDUP_TTL_SECONDS = 21600; // 6 часов (макс. TTL CacheService) + персистентный буфер в PropertiesService
const ALLOWLIST_CACHE_TTL_SECONDS = 60; // 60 сек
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
          : (srcMsg.text || srcMsg.caption || (srcMsg.voice ? '[voice]' : (srcMsg.photo ? '[photo]' : (srcMsg.document ? '[document]' : ''))))
      ).slice(0, 60);

      if (hasProcessedUpdate_(payload.update_id) || isUpdateInFlight_(payload.update_id)) {
        setDebugBranch_('dedup_already_replied');
        return okText_('ok');
      }

      markUpdateInFlight_(payload.update_id);
      try {
        handleTelegramUpdate_(payload);
      } finally {
        clearUpdateInFlight_(payload.update_id);
      }

      const skipMarkBranches = {
        ignored_group: true,
        cb_ignored_group: true,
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

    if (
      payload &&
      typeof payload === 'object' &&
      (payload.action === 'auth_visit' ||
        payload.action === 'profile_update' ||
        payload.action === 'profile_delete' ||
        payload.action === 'leaderboard_get')
    ) {
      setDebugBranch_('internal_' + payload.action);
      const cfg = getConfig_();
      if (!verifyInternalWorkerSecret_(cfg, payload.internal_secret)) {
        flushDebug_();
        return jsonOutput_({ ok: false, error: 'forbidden' });
      }
      if (payload.action === 'auth_visit') {
        const res = handleAuthVisit_(cfg, payload);
        flushDebug_();
        return jsonOutput_(res);
      }
      if (payload.action === 'profile_delete') {
        const res = handleProfileDelete_(cfg, payload);
        flushDebug_();
        return jsonOutput_(res);
      }
      if (payload.action === 'leaderboard_get') {
        const res = handleLeaderboardGet_(cfg);
        flushDebug_();
        return jsonOutput_(res);
      }
      const res = handleProfileUpdate_(cfg, payload);
      flushDebug_();
      return jsonOutput_(res);
    }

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
    hasGeminiKey: Boolean(cfg.geminiApiKey),
    proofreadFolderId: cfg.proofreadFolderId,
    journalSheetId: cfg.journalSheetId,
    repo: cfg.repo,
  });
}

// ============================================================================
// Настройка и диагностика
// ============================================================================

function setupWebhook() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  if (!cfg.webAppUrl) throw new Error('Не задано свойство скрипта WEB_APP_URL');

  const allowDirectGas = String(PropertiesService.getScriptProperties().getProperty('ALLOW_DIRECT_GAS_WEBHOOK') || '').trim().toUpperCase() === 'TRUE';
  if (/script\.google\.com/i.test(cfg.webAppUrl) && !allowDirectGas) {
    throw new Error(
      'STOP: WEB_APP_URL указывает напрямую на script.google.com (Apps Script отдаёт 302 Found, из-за чего Telegram бесконечно повторяет сообщения и бот спамит!). ' +
      'Ставьте webhook ТОЛЬКО через Cloudflare Worker: https://ato-tg-bot.sovkovegor18.workers.dev/?setup=<TG_WEBHOOK_SECRET>'
    );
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
      { command: 'article', description: 'Прислать статью (редакция спарка / корректура)' },
      { command: 'done', description: 'Сохранить собранную статью' },
      { command: 'cancel', description: 'Отменить текущее действие' },
      { command: 'photos', description: 'Подобрать фото для статьи' },
      { command: 'post', description: 'Черновик поста в Telegram' },
      { command: 'queue', description: 'Что сейчас в работе (папки)' },
      { command: 'plan', description: 'План выпуска' },
      { command: 'checklist', description: 'Чеклист выпуска' },
      { command: 'newtask', description: 'Новая задача автору' },
      { command: 'digest', description: 'Дедлайны и пинги авторам' },
      { command: 'apply_fixes', description: 'Применить правки (было → стало)' },
      { command: 'proofread', description: 'Автокорректура орфографии (Gemini)' },
      { command: 'help', description: 'Как пользоваться ботом' },
      { command: 'status', description: 'Статус бота, роль и Telegram ID' },
      { command: 'allow', description: 'Добавить/обновить доступ (admin)' },
    ],
  });
  console.log('setMyCommands:', JSON.stringify(cmdRes));

  return { version: APP_VERSION, webhook: whRes, commands: cmdRes };
}

function webhookInfo() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  return tgApi_(cfg.botToken, 'getWebhookInfo', {});
}

function removeWebhook() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство скрипта TG_BOT_TOKEN');
  return tgApi_(cfg.botToken, 'deleteWebhook', { drop_pending_updates: false });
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
    Object.keys(extra).forEach(function(k) { LAST_DEBUG_CTX_[k] = extra[k]; });
  }
}

function flushDebug_() {
  if (!LAST_DEBUG_CTX_ || LAST_DEBUG_CTX_.branch === 'dedup_already_replied') return;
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
  if (!cfg.botToken) return { ok: false, error: 'missing TG_BOT_TOKEN' };
  const dbg = initDebugCtx_();
  dbg.branch = 'manual_test_send';
  const res = tgSendMessage_(
    cfg,
    OWNER_USER_ID,
    '✅ Тест связи АТО БОТ (' + APP_VERSION + ') прошёл успешно!',
    null,
    buildMenuInlineKeyboard_(ROLE_ADMIN)
  );
  flushDebug_();
  return { httpCode: dbg.tgApiCode, body: dbg.tgApiBody, result: res };
}

// ============================================================================
// Конфигурация, Allowlist и RBAC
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
  return ROLE_LABELS[role] || ROLE_LABELS[ROLE_READER];
}

function getRoleDisplayRu_(role) {
  const map = {
    admin: 'Администратор',
    editor: 'Редактор',
    author: 'Автор',
    smm: 'SMM',
    reader: 'Читатель',
  };
  return map[role] || 'Читатель';
}

function canUseAction_(role, action) {
  if (role === ROLE_ADMIN) return true;
  if (role === ROLE_EDITOR) {
    return (
      action === 'article' || action === 'done' || action === 'cancel' ||
      action === 'photos' || action === 'queue' || action === 'plan' ||
      action === 'plan_status' || action === 'move' || action === 'ready' ||
      action === 'questions' || action === 'digest' ||
      action === 'checklist' || action === 'newtask' || action === 'apply_fixes' ||
      action === 'proofread' || action === 'status' || action === 'help'
    );
  }
  if (role === ROLE_AUTHOR) {
    return action === 'article' || action === 'done' || action === 'cancel' || action === 'photos' || action === 'status' || action === 'help';
  }
  if (role === ROLE_SMM) {
    return action === 'post' || action === 'cancel' || action === 'status' || action === 'help';
  }
  if (role === ROLE_READER) {
    return action === 'wisdom' || action === 'reader_ask' || action === 'reader_sub' || action === 'cancel';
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
  const userRoles = Object.assign({}, sheetAllowed.userRoles || {});
  const userNames = Object.assign({}, sheetAllowed.userNames || {});

  envAllowed.ids.forEach(function(x) { ids.add(x); });
  envAllowed.usernames.forEach(function(x) { usernames.add(x); });
  sheetAllowed.ids.forEach(function(x) { ids.add(x); });
  sheetAllowed.usernames.forEach(function(x) { usernames.add(x); });

  ids.add(OWNER_USER_ID);
  userRoles['id:' + OWNER_USER_ID] = ROLE_ADMIN;

  return {
    botToken: botToken,
    webAppUrl: getProp('WEB_APP_URL'),
    ghToken: ghToken,
    geminiApiKey: getProp('GEMINI_API_KEY'),
    geminiModel: getProp('GEMINI_MODEL', DEFAULT_GEMINI_MODEL),
    repo: getProp('GITHUB_REPOSITORY', DEFAULT_GITHUB_REPO),
    sparkFolderId: getProp('SPARK_EDIT_FOLDER_ID', DEFAULT_SPARK_FOLDER_ID),
    proofreadFolderId: getProp('PROOFREAD_FOLDER_ID', DEFAULT_PROOFREAD_FOLDER_ID),
    layoutFolderId: getProp('LAYOUT_FOLDER_ID', DEFAULT_LAYOUT_FOLDER_ID),
    readyFolderId: getProp('READY_FOLDER_ID', DEFAULT_READY_FOLDER_ID),
    archiveSheetId: archiveSheetId,
    journalSheetId: journalSheetId,
    designerUserId: getProp('DESIGNER_USER_ID') || getProp('LEV_USER_ID') || '',
    quoteCardsBaseUrl: getProp('QUOTE_CARDS_BASE_URL', DEFAULT_QUOTE_CARDS_BASE_URL).replace(/\/+$/, ''),
    testMode: getProp('TEST_MODE', '').toUpperCase() === 'TRUE' || getProp('GITHUB_REPOSITORY', DEFAULT_GITHUB_REPO) === 'test-local/disabled',
    allowedChatId: getProp('TG_INTAKE_CHAT_ID'),
    allowedIds: ids,
    allowedUsernames: usernames,
    userRoles: userRoles,
    userNames: userNames,
    usersList: sheetAllowed.usersList || [],
    allowlistEnabled: true,
    sheetAllowlistCount: sheetAllowed.count,
    sheetAllowlistOk: sheetAllowed.ok,
  };
}

function findAllowlistColumns_(headerRow) {
  const cols = { user_id: 0, username: 1, name: 2, enabled: 3, role: -1, note: 4 };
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
        usersList: parsed.usersList || [],
        count: parsed.count || 0,
        ok: Boolean(parsed.ok),
      };
    } catch (e) {}
  }

  const ids = new Set();
  const usernames = new Set();
  const userRoles = {};
  const userNames = {};
  const usersList = [];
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
          const unameRaw = String(row[cols.username] !== undefined ? row[cols.username] : '').trim();
          const uname = unameRaw.replace(/^@+/, '').toLowerCase();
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
          usersList.push({
            userId: /^-?\d+$/.test(uid) ? uid : '',
            username: uname,
            name: displayName || (uname ? '@' + uname : uid),
            role: role,
          });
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
      usersList: usersList,
      count: count,
      ok: ok,
    }), ALLOWLIST_CACHE_TTL_SECONDS);
  } catch (e) {}

  return { ids: ids, usernames: usernames, userRoles: userRoles, userNames: userNames, usersList: usersList, count: count, ok: ok };
}

function clearAllowlistCache_() {
  try {
    const cache = CacheService.getScriptCache();
    cache.remove(ALLOWLIST_CACHE_KEY);
    cache.remove('tg_allowlist_sheet_v2');
    cache.remove('tg_allowlist_sheet_v1');
  } catch (e) {}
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
      matchedRowIdx = i + 1;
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
    if (/^-?\d+$/.test(token)) ids.add(token);
    else {
      const uname = token.replace(/^@+/, '').toLowerCase();
      if (uname) usernames.add(uname);
    }
  });
  return { ids: ids, usernames: usernames };
}

function getUserAccess_(sender, cfg) {
  if (!sender || typeof sender !== 'object') {
    return { allowed: false, role: ROLE_READER, name: '' };
  }
  const uid = sender.id !== undefined ? String(sender.id).trim() : '';
  const uname = sender.username ? String(sender.username).trim().replace(/^@+/, '').toLowerCase() : '';
  if (uid === OWNER_USER_ID) {
    const ownerName = (cfg.userNames && (cfg.userNames['id:' + uid] || (uname && cfg.userNames['u:' + uname]))) || '';
    return { allowed: true, role: ROLE_ADMIN, name: ownerName };
  }

  const isStaff = (uid && cfg.allowedIds.has(uid)) || (uname && cfg.allowedUsernames.has(uname));
  if (!isStaff) {
    return { allowed: true, role: ROLE_READER, name: extractAuthor_(sender) };
  }

  const role = (uid && cfg.userRoles && cfg.userRoles['id:' + uid]) ||
    (uname && cfg.userRoles && cfg.userRoles['u:' + uname]) ||
    ROLE_AUTHOR;
  const name = (uid && cfg.userNames && cfg.userNames['id:' + uid]) ||
    (uname && cfg.userNames && cfg.userNames['u:' + uname]) ||
    '';
  return { allowed: true, role: role, name: name };
}

function resolveAuthorUser_(authorName, cfg) {
  const q = String(authorName || '').trim().toLowerCase().replace(/^@+/, '');
  if (!q) return null;
  const list = cfg.usersList || [];
  for (let i = 0; i < list.length; i++) {
    const u = list[i];
    if (!u.userId) continue;
    const uName = String(u.name || '').trim().toLowerCase();
    const uHandle = String(u.username || '').trim().toLowerCase();
    if (uName === q || uHandle === q) return u;
    if (q === 'моти' && u.userId === OWNER_USER_ID) return u;
  }
  for (let i = 0; i < list.length; i++) {
    const u = list[i];
    if (!u.userId) continue;
    const uName = String(u.name || '').trim().toLowerCase();
    if (uName && (uName.indexOf(q) !== -1 || q.indexOf(uName) !== -1)) return u;
  }
  return null;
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
// Утилиты кеша, буферов, строк и дат
// ============================================================================

function okText_(txt) {
  return ContentService.createTextOutput(txt || 'ok').setMimeType(ContentService.MimeType.TEXT);
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function isUpdateInFlight_(updateId) {
  return Boolean(CacheService.getScriptCache().get('tg_inflight_' + String(updateId)));
}

function markUpdateInFlight_(updateId) {
  CacheService.getScriptCache().put('tg_inflight_' + String(updateId), '1', 60);
}

function clearUpdateInFlight_(updateId) {
  CacheService.getScriptCache().remove('tg_inflight_' + String(updateId));
}

function hasProcessedUpdate_(updateId) {
  const key = String(updateId);
  if (CacheService.getScriptCache().get('tg_upd_' + key)) return true;
  try {
    const raw = PropertiesService.getScriptProperties().getProperty('PROCESSED_UPDATE_IDS') || '';
    if (raw && (',' + raw + ',').indexOf(',' + key + ',') !== -1) {
      CacheService.getScriptCache().put('tg_upd_' + key, '1', UPDATE_DEDUP_TTL_SECONDS);
      return true;
    }
  } catch (e) {}
  return false;
}

function markUpdateProcessed_(updateId) {
  const key = String(updateId);
  CacheService.getScriptCache().put('tg_upd_' + key, '1', UPDATE_DEDUP_TTL_SECONDS);
  try {
    const lock = LockService.getScriptLock();
    const got = lock.tryLock(1500);
    try {
      const props = PropertiesService.getScriptProperties();
      const raw = props.getProperty('PROCESSED_UPDATE_IDS') || '';
      const arr = raw ? raw.split(',').filter(Boolean) : [];
      if (arr.indexOf(key) === -1) {
        arr.push(key);
        if (arr.length > 200) arr.splice(0, arr.length - 200);
        props.setProperty('PROCESSED_UPDATE_IDS', arr.join(','));
      }
    } finally {
      if (got) lock.releaseLock();
    }
  } catch (e) {}
}

function sha1Hex_(inputStr) {
  const bytes = Utilities.newBlob(String(inputStr || '')).getBytes();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, bytes);
  return digest.map(function(b) {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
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

function getPostWizardKey_(userKey) {
  return 'tg_post_wiz_' + String(userKey);
}

function setPostWizardState_(userKey, state) {
  const cache = CacheService.getScriptCache();
  const key = getPostWizardKey_(userKey);
  if (!state) {
    cache.remove(key);
    return;
  }
  const payload = Object.assign({ ts: Date.now() }, state);
  cache.put(key, JSON.stringify(payload), POST_WIZARD_TTL_SECONDS);
}

function getPostWizardState_(userKey) {
  const raw = CacheService.getScriptCache().get(getPostWizardKey_(userKey));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object') ? parsed : null;
  } catch (e) {
    return null;
  }
}

function clearPostWizardState_(userKey) {
  CacheService.getScriptCache().remove(getPostWizardKey_(userKey));
}

function logPostWizardEvent_(entry) {
  try {
    const props = PropertiesService.getScriptProperties();
    const record = Object.assign({ at: new Date().toISOString() }, entry || {});
    props.setProperty('LAST_POST_WIZARD_LOG', JSON.stringify(record).slice(0, 1500));
  } catch (e) {
    console.warn('logPostWizardEvent_ error:', e);
  }
}

function setArticleDest_(userKey, dest) {
  const val = dest === 'proofread' ? 'proofread' : 'spark';
  CacheService.getScriptCache().put('tg_artdest_' + String(userKey), val, ARTICLE_BUF_TTL_SECONDS);
}

function getArticleDest_(userKey) {
  return CacheService.getScriptCache().get('tg_artdest_' + String(userKey)) || 'spark';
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
  return s ? s.split(/\s+/).filter(Boolean).length : 0;
}

function formatPrintEstimate_(charCount) {
  const pages = charCount / CHARS_PER_PRINT_PAGE;
  if (pages < 0.25) return '< 0,5 полосы';
  return '~' + (Math.round(pages * 10) / 10).toString().replace('.', ',') + ' полос';
}

function normalizeButtonText_(raw) {
  return String(raw || '').toLowerCase()
    .replace(/[^A-Za-z0-9\u0400-\u04FF\u0590-\u05FF\s]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function matchMenuButton_(raw) {
  const norm = normalizeButtonText_(raw);
  if (!norm) return '';
  if (norm === 'прислать статью' || norm === 'статья' || norm === 'отправить статью') return 'article';
  if (norm === 'подобрать фото для статьи' || norm === 'подобрать фото' || norm === 'фото') return 'photos';
  if (norm === 'сделать пост' || norm === 'пост') return 'post';
  if (norm === 'что в работе' || norm === 'очередь' || norm === 'папки') return 'queue';
  if (norm === 'план выпуска' || norm === 'план') return 'plan';
  if (norm === 'чеклист выпуска' || norm === 'чеклист') return 'checklist';
  if (norm === 'новая задача' || norm === 'задача') return 'newtask';
  if (norm === 'дедлайны' || norm === 'дайджест') return 'digest';
  if (norm === 'применить правки') return 'apply_fixes';
  if (norm === 'автокорректура') return 'proofread';
  if (norm === 'вопросы' || norm === 'лента вопросов' || norm === 'анонимные вопросы') return 'questions';
  if (norm === 'рассылка выпуска' || norm === 'рассылка номера' || norm === 'уведомить о выпуске') return 'release_notify';
  if (norm === 'статистика сайта' || norm === 'статистика' || norm === 'аудитория') return 'stats';
  if (norm === 'добавить доступ' || norm === 'доступ') return 'allow_help';
  if (norm === 'как пользоваться' || norm === 'помощь' || norm === 'справка') return 'help';
  if (norm === 'получить мысль' || norm === 'мысль дня' || norm === 'мысль' || norm === 'дай мудрости' || norm === 'цитата') return 'wisdom';
  if (norm === 'анонимный вопрос') return 'reader_ask';
  if (norm === 'новый выпуск') return 'reader_sub';
  if (norm === 'статус') return 'status';
  return '';
}

function sanitizeFilenamePart_(value, fallback, maxLen) {
  const limit = maxLen || 60;
  let cleaned = String(value || '').trim().replace(/[^A-Za-z0-9\u0400-\u04FF\u0590-\u05FF\-]+/g, '_');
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
  try { return Utilities.formatDate(dt, 'Europe/Moscow', 'dd.MM HH:mm'); } catch (e) { return ''; }
}

function extractAuthor_(sender) {
  if (!sender || typeof sender !== 'object') return 'АТО';
  const full = [sender.first_name || '', sender.last_name || ''].join(' ').trim();
  return full || (sender.username ? '@' + sender.username : 'АТО');
}

function resolveDestination_(textOrCaption, cfg, selectedDest) {
  const lower = String(textOrCaption || '').toLowerCase();
  for (let i = 0; i < ROUTING_TAGS.length; i++) {
    if (lower.indexOf(ROUTING_TAGS[i]) !== -1) {
      return { folderId: cfg.layoutFolderId, folderName: 'На вёрстку', isLayout: true, isProofread: false };
    }
  }
  if (selectedDest === 'proofread') {
    return {
      folderId: cfg.proofreadFolderId,
      folderName: 'корректура (чужие статьи)',
      isLayout: false,
      isProofread: true,
    };
  }
  return { folderId: cfg.sparkFolderId, folderName: 'редакция спарка', isLayout: false, isProofread: false };
}

function denyRoleMessage_(cfg, chatId, msgId, role) {
  if (role === ROLE_READER) {
    sendReaderMenu_(cfg, chatId, msgId);
    return;
  }
  tgSendMessage_(cfg, chatId, 'Нет доступа для вашей роли (' + getRoleLabel_(role) + ').', msgId, buildMenuInlineKeyboard_(role));
}

// ============================================================================
// Корректура: применение (было → стало) и опциональная автопроверка Gemini
// ============================================================================

function applyBracketedFixesToText_(text) {
  let count = 0;
  const re = /\(([^()\n]+?)\s*(?:→|->)\s*([^()\n]+?)\)/g;
  const updated = String(text || '').replace(re, function(_match, _oldPart, newPart) {
    count++;
    return String(newPart || '').trim();
  });
  return { text: updated, count: count };
}

function runApplyFixesInProofreadFolder_(cfg) {
  const folder = DriveApp.getFolderById(cfg.proofreadFolderId);
  const files = folder.getFilesByType(MimeType.GOOGLE_DOCS);
  const results = [];
  let totalFixes = 0;

  while (files.hasNext()) {
    const file = files.next();
    const doc = DocumentApp.openById(file.getId());
    const body = doc.getBody();
    const rawText = body.getText();
    const res = applyBracketedFixesToText_(rawText);
    if (res.count > 0) {
      body.setText(res.text);
      doc.saveAndClose();
      totalFixes += res.count;
      results.push({ id: file.getId(), name: file.getName(), count: res.count, url: file.getUrl() });
    } else {
      results.push({ id: file.getId(), name: file.getName(), count: 0, url: file.getUrl() });
    }
  }
  return { totalFixes: totalFixes, files: results };
}

function callGeminiText_(cfg, parts) {
  if (!cfg.geminiApiKey) throw new Error('Не задан GEMINI_API_KEY');
  const model = cfg.geminiModel || DEFAULT_GEMINI_MODEL;
  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.geminiApiKey);
  const resp = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ contents: [{ parts: parts }] }),
    muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  const body = resp.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('Gemini API HTTP ' + code + ': ' + String(body || '').slice(0, 200));
  }
  const data = JSON.parse(body);
  const cand = data && data.candidates && data.candidates[0];
  const outParts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
  return outParts.map(function(p) { return p.text || ''; }).join('').trim();
}

function runProofreadWithGemini_(cfg, chatId, msgId, role) {
  if (!cfg.geminiApiKey) {
    tgSendMessage_(
      cfg,
      chatId,
      '⚠️ GEMINI_API_KEY не задан в Script Properties — автокорректура недоступна.\n' +
      'Вы можете вручную вставить правки (было → стало) в Google Docs и нажать «' + BTN_APPLY_FIXES + '».',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  try {
    const folder = DriveApp.getFolderById(cfg.proofreadFolderId);
    const files = folder.getFilesByType(MimeType.GOOGLE_DOCS);
    const checked = [];
    const systemPrompt =
      'Ты строгий корректор. Проверь ТОЛЬКО орфографию, пунктуацию и явные грамматические ошибки. ' +
      'КАТЕГОРИЧЕСКИ НЕ меняй стиль, тон, лексику и авторский голос. ' +
      'Оформляй каждую найденную правку строго в скобках формата (было → стало) прямо на месте ошибочного фрагмента. ' +
      'Не добавляй пояснений и комментариев — верни только полный текст статьи с такими правками.';

    while (files.hasNext()) {
      const file = files.next();
      const doc = DocumentApp.openById(file.getId());
      const body = doc.getBody();
      const original = body.getText().trim();
      if (!original) continue;
      const marked = callGeminiText_(cfg, [{ text: systemPrompt + '\n\nТЕКСТ:\n' + original }]);
      if (marked) {
        body.setText(marked);
        doc.saveAndClose();
        checked.push('• ' + file.getName() + ' — правки размечены');
      }
    }

    const reply = checked.length
      ? ('🔎 Автокорректура завершена (проверьте скобки и нажмите «' + BTN_APPLY_FIXES + '»):\n' + checked.join('\n'))
      : 'В папке «корректура (чужие статьи)» нет непустых Google Docs для проверки.';
    tgSendMessage_(cfg, chatId, reply, msgId, buildMenuInlineKeyboard_(role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка автокорректуры: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

// ============================================================================
// Роль reader: анонимные вопросы и подписка на новый выпуск
// ============================================================================

function loadQuestionReplyRoutes_() {
  const raw = PropertiesService.getScriptProperties().getProperty(READER_QUESTION_ROUTES_PROP) || '';
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const out = {};
    Object.keys(parsed).forEach(function(k) {
      const entry = parsed[k];
      if (!entry || !entry.c) return;
      const ts = Number(entry.t) || 0;
      if (ts && (now - ts) > QUESTION_REPLY_MAX_AGE_MS) return;
      out[String(k)] = { c: String(entry.c), t: ts || now };
    });
    return out;
  } catch (e) {
    return {};
  }
}

function persistQuestionReplyRoutes_(routes) {
  const keys = Object.keys(routes || {}).sort(function(a, b) {
    return (Number(routes[a].t) || 0) - (Number(routes[b].t) || 0);
  });
  while (keys.length > QUESTION_REPLY_MAX_ROUTES) {
    const oldest = keys.shift();
    delete routes[oldest];
  }
  const props = PropertiesService.getScriptProperties();
  if (!Object.keys(routes).length) props.deleteProperty(READER_QUESTION_ROUTES_PROP);
  else props.setProperty(READER_QUESTION_ROUTES_PROP, JSON.stringify(routes));
}

function saveQuestionReplyRoute_(rowNum, chatId) {
  const r = String(Number(rowNum) || '');
  const cid = String(chatId || '').trim();
  if (!r || !cid) return;
  const routes = loadQuestionReplyRoutes_();
  routes[r] = { c: cid, t: Date.now() };
  persistQuestionReplyRoutes_(routes);
}

function getQuestionReplyRoute_(rowNum) {
  const routes = loadQuestionReplyRoutes_();
  return routes[String(Number(rowNum) || '')] || null;
}

function deleteQuestionReplyRoute_(rowNum) {
  const r = String(Number(rowNum) || '');
  if (!r) return false;
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const routes = loadQuestionReplyRoutes_();
    if (!routes[r]) return false;
    delete routes[r];
    persistQuestionReplyRoutes_(routes);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function getQuestionReplyRowKey_(userKey) { return 'tg_qreply_row_' + userKey; }
function getQuestionReplyDraftKey_(userKey, nonce) { return 'tg_qreply_draft_' + userKey + '_' + nonce; }
function clearQuestionReplyState_(userKey, nonce) {
  const cache = CacheService.getScriptCache();
  cache.remove(getQuestionReplyRowKey_(userKey));
  if (nonce) cache.remove(getQuestionReplyDraftKey_(userKey, nonce));
}

function saveReaderQuestion_(cfg, questionText, replyChatId) {
  const clean = String(questionText || '').trim();
  if (clean.length < 3) throw new Error('Вопрос слишком короткий.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
    let sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(READER_QUESTIONS_SHEET_NAME);
      sheet.appendRow(['дата', 'текст', 'статус', 'ответ']);
    }
    sheet.appendRow([formatDateMoscow_(), clean, 'Новый']);
    const rowNum = sheet.getLastRow();
    if (replyChatId) {
      saveQuestionReplyRoute_(rowNum, replyChatId);
    }
    return rowNum;
  } finally {
    lock.releaseLock();
  }
}

function toggleReleaseSubscription_(cfg, userId) {
  const uid = String(userId || '').trim();
  if (!uid) throw new Error('Не удалось определить user_id.');
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  let sheet = ss.getSheetByName(RELEASE_SUBSCRIBERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(RELEASE_SUBSCRIBERS_SHEET_NAME);
    sheet.appendRow(['user_id', 'subscribed', 'updated_at']);
  }
  const rows = sheet.getDataRange().getValues();
  const today = formatDateMoscow_();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === uid) {
      const cur = String(rows[i][1] || '').trim().toUpperCase() === 'TRUE';
      const next = !cur;
      sheet.getRange(i + 1, 2).setValue(next ? 'TRUE' : 'FALSE');
      sheet.getRange(i + 1, 3).setValue(today);
      return next;
    }
  }
  sheet.appendRow([uid, 'TRUE', today]);
  return true;
}

// ============================================================================
// Авторизация через Telegram, стрик и профиль читателя (лист Users)
// ============================================================================

function getInternalApiSecret_(cfg) {
  const props = PropertiesService.getScriptProperties();
  const explicit = String(props.getProperty('GAS_INTERNAL_SECRET') || '').trim();
  if (explicit) return explicit;
  if (cfg && cfg.botToken) {
    return sha256Hex_(cfg.botToken + ':ato-gas-internal');
  }
  return '';
}

function verifyInternalWorkerSecret_(cfg, provided) {
  const expected = getInternalApiSecret_(cfg);
  const actual = String(provided || '').trim();
  if (!expected || !actual || expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }
  return diff === 0;
}

function getMoscowVisitDates_() {
  const now = new Date();
  const todayMsk = Utilities.formatDate(now, 'Europe/Moscow', 'yyyy-MM-dd');
  const parts = todayMsk.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const yesterdayUtc = new Date(Date.UTC(y, m - 1, d) - 86400000);
  const yesterdayMsk = Utilities.formatDate(yesterdayUtc, 'UTC', 'yyyy-MM-dd');
  return {
    todayMsk: todayMsk,
    yesterdayMsk: yesterdayMsk,
    nowIso: now.toISOString(),
  };
}

function formatSheetDateYmd_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Europe/Moscow', 'yyyy-MM-dd');
  }
  return String(val).trim().slice(0, 10);
}

function getOrCreateUsersSheet_(cfg) {
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  let sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(USERS_SHEET_NAME);
    sheet.appendRow(USERS_HEADERS);
    sheet.getRange('A:A').setNumberFormat('@');
    sheet.getRange('J:J').setNumberFormat('@');
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(USERS_HEADERS);
  } else {
    // Безопасная миграция заголовков для существующего листа Users без потери данных
    const headerCount = Math.max(sheet.getLastColumn(), USERS_HEADERS.length);
    const headerRow = sheet.getRange(1, 1, 1, headerCount).getValues()[0];
    if (String(headerRow[14] || '').trim() !== 'show_in_leaderboard') {
      sheet.getRange(1, 15).setValue('show_in_leaderboard');
    }
  }
  return sheet;
}

function buildUserProfileObj_(row) {
  const consentRaw = String(row[13] || '').trim().toUpperCase();
  const consentGiven = consentRaw === 'TRUE';
  const leaderboardRaw = String(row[14] || '').trim().toUpperCase();
  const showInLeaderboard = leaderboardRaw === '' ? true : leaderboardRaw === 'TRUE';
  const displayName = String(row[3] || '').trim();
  const roleStatus = String(row[4] || '').trim();
  const interestsStr = String(row[6] || '').trim();
  const interests = interestsStr
    ? interestsStr.split(',').map(function(x) { return x.trim(); }).filter(Boolean)
    : [];

  return {
    telegram_id: String(row[0] || '').trim(),
    username: String(row[1] || '').trim(),
    first_name: String(row[2] || '').trim(),
    display_name: displayName,
    role_status: roleStatus,
    yeshiva_or_city: String(row[5] || '').trim(),
    interests: interests,
    streak_days: Number(row[7] || 0) || 0,
    best_streak: Number(row[8] || 0) || 0,
    last_visit_date: formatSheetDateYmd_(row[9]),
    total_visits: Number(row[10] || 0) || 0,
    created_at: String(row[11] || '').trim(),
    updated_at: String(row[12] || '').trim(),
    consent_given: consentGiven,
    show_in_leaderboard: showInLeaderboard,
  };
}

function needsProfileSetup_(profile) {
  return !profile.display_name || !profile.role_status || !profile.consent_given;
}

function handleAuthVisit_(cfg, payload) {
  const tgId = String(payload.telegram_id || '').trim();
  if (!/^\d+$/.test(tgId)) {
    return { ok: false, error: 'invalid_telegram_id' };
  }
  const username = String(payload.username || '').trim().replace(/^@/, '').slice(0, 64);
  const firstName = String(payload.first_name || '').trim().slice(0, 64);
  const dates = getMoscowVisitDates_();

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateUsersSheet_(cfg);
    const values = sheet.getDataRange().getValues();

    let foundIdx = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0] || '').trim() === tgId) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx === -1) {
      const newRow = [
        tgId,
        username,
        firstName,
        '',
        '',
        '',
        '',
        1,
        1,
        dates.todayMsk,
        1,
        dates.nowIso,
        dates.nowIso,
        'FALSE',
        'TRUE',
      ];
      sheet.appendRow(newRow);
      const lastRow = sheet.getLastRow();
      sheet.getRange(lastRow, 1).setNumberFormat('@').setValue(tgId);
      sheet.getRange(lastRow, 10).setNumberFormat('@').setValue(dates.todayMsk);
      const profile = buildUserProfileObj_(newRow);
      return {
        ok: true,
        profile: profile,
        is_new_user: true,
        needs_profile: needsProfileSetup_(profile),
      };
    }

    const row = values[foundIdx].slice();
    while (row.length < USERS_HEADERS.length) row.push('');
    if (String(row[14] || '').trim() === '') {
      row[14] = 'TRUE';
    }

    const lastVisit = formatSheetDateYmd_(row[9]);
    let streakDays = Math.max(1, Number(row[7] || 0) || 1);
    let bestStreak = Math.max(streakDays, Number(row[8] || 0) || 1);
    let totalVisits = Math.max(1, Number(row[10] || 0) || 1);
    let dirty = false;

    if (username && String(row[1] || '').trim() !== username) {
      row[1] = username;
      dirty = true;
    }
    if (firstName && String(row[2] || '').trim() !== firstName) {
      row[2] = firstName;
      dirty = true;
    }

    if (lastVisit !== dates.todayMsk) {
      if (lastVisit === dates.yesterdayMsk) {
        streakDays += 1;
        bestStreak = Math.max(bestStreak, streakDays);
      } else {
        streakDays = 1;
        bestStreak = Math.max(bestStreak, 1);
      }
      totalVisits += 1;
      row[7] = streakDays;
      row[8] = bestStreak;
      row[9] = dates.todayMsk;
      row[10] = totalVisits;
      row[12] = dates.nowIso;
      dirty = true;
    } else if (dirty) {
      row[12] = dates.nowIso;
    }

    if (dirty) {
      const rowNum = foundIdx + 1;
      sheet.getRange(rowNum, 1).setNumberFormat('@');
      sheet.getRange(rowNum, 10).setNumberFormat('@');
      sheet.getRange(rowNum, 1, 1, USERS_HEADERS.length).setValues([row]);
    }

    const profile = buildUserProfileObj_(row);
    return {
      ok: true,
      profile: profile,
      is_new_user: false,
      needs_profile: needsProfileSetup_(profile),
    };
  } finally {
    lock.releaseLock();
  }
}

function handleProfileUpdate_(cfg, payload) {
  const tgId = String(payload.telegram_id || '').trim();
  if (!/^\d+$/.test(tgId)) {
    return { ok: false, error: 'invalid_telegram_id' };
  }

  const settingsOnly = payload.settings_only === true;
  const hasLeaderboardFlag = typeof payload.show_in_leaderboard === 'boolean';
  const displayName = String(payload.display_name || '').trim().slice(0, 60);
  const roleStatus = String(payload.role_status || '').trim();
  const yeshivaOrCity = String(payload.yeshiva_or_city || '').trim().slice(0, 80);
  const consentGiven = payload.consent_given === true || String(payload.consent_given || '').trim().toUpperCase() === 'TRUE';

  if (!settingsOnly) {
    if (!displayName) {
      return { ok: false, error: 'invalid_display_name' };
    }
    if (!USER_VALID_ROLE_STATUSES[roleStatus]) {
      return { ok: false, error: 'invalid_role_status' };
    }
    if (!consentGiven) {
      return { ok: false, error: 'consent_required' };
    }
  } else if (!hasLeaderboardFlag) {
    return { ok: false, error: 'invalid_settings_payload' };
  }

  const rawInterests = Array.isArray(payload.interests)
    ? payload.interests
    : String(payload.interests || '').split(',');
  const cleanInterests = [];
  rawInterests.forEach(function(item) {
    const k = String(item || '').trim().toLowerCase();
    if (USER_VALID_INTERESTS[k] && cleanInterests.indexOf(k) === -1) {
      cleanInterests.push(k);
    }
  });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getOrCreateUsersSheet_(cfg);
    const values = sheet.getDataRange().getValues();

    let foundIdx = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0] || '').trim() === tgId) {
        foundIdx = i;
        break;
      }
    }
    if (foundIdx === -1) {
      return { ok: false, error: 'user_not_found' };
    }

    const row = values[foundIdx].slice();
    while (row.length < USERS_HEADERS.length) row.push('');
    const nowIso = new Date().toISOString();

    if (!settingsOnly) {
      row[3] = displayName;
      row[4] = roleStatus;
      row[5] = yeshivaOrCity;
      row[6] = cleanInterests.join(', ');
      row[13] = 'TRUE';
    }
    if (hasLeaderboardFlag) {
      row[14] = payload.show_in_leaderboard ? 'TRUE' : 'FALSE';
    } else if (String(row[14] || '').trim() === '') {
      row[14] = 'TRUE';
    }
    row[12] = nowIso;

    const rowNum = foundIdx + 1;
    sheet.getRange(rowNum, 1).setNumberFormat('@');
    sheet.getRange(rowNum, 10).setNumberFormat('@');
    sheet.getRange(rowNum, 1, 1, USERS_HEADERS.length).setValues([row]);

    const profile = buildUserProfileObj_(row);
    return {
      ok: true,
      profile: profile,
      needs_profile: needsProfileSetup_(profile),
    };
  } finally {
    lock.releaseLock();
  }
}

function handleProfileDelete_(cfg, payload) {
  const tgId = String(payload.telegram_id || '').trim();
  if (!/^\d+$/.test(tgId)) {
    return { ok: false, error: 'invalid_telegram_id' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
    const sheet = ss.getSheetByName(USERS_SHEET_NAME);
    if (!sheet) {
      return { ok: true, deleted: false };
    }
    const values = sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0] || '').trim() === tgId) {
        sheet.deleteRow(i + 1);
        return { ok: true, deleted: true };
      }
    }
    return { ok: true, deleted: false };
  } finally {
    lock.releaseLock();
  }
}

function handleLeaderboardGet_(cfg) {
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) {
    return { ok: true, items: [] };
  }

  const values = sheet.getDataRange().getValues();
  const items = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const leaderboardRaw = String(row[14] || '').trim().toUpperCase();
    const showInLeaderboard = leaderboardRaw === '' ? true : leaderboardRaw !== 'FALSE';
    if (!showInLeaderboard) continue;

    const streakDays = Math.max(0, Number(row[7] || 0) || 0);
    const bestStreak = Math.max(streakDays, Number(row[8] || 0) || 0);
    if (streakDays <= 0 && bestStreak <= 0) continue;

    const displayName = String(row[3] || '').trim() || String(row[2] || '').trim() || 'Читатель АТО';
    const roleStatus = String(row[4] || '').trim();
    items.push({
      display_name: displayName,
      streak_days: streakDays,
      best_streak: bestStreak,
      role_status: roleStatus,
    });
  }

  items.sort(function(a, b) {
    if (b.streak_days !== a.streak_days) return b.streak_days - a.streak_days;
    if (b.best_streak !== a.best_streak) return b.best_streak - a.best_streak;
    return a.display_name.localeCompare(b.display_name, 'ru');
  });

  return { ok: true, items: items.slice(0, 10) };
}

function buildReaderKeyboard_() {
  return {
    inline_keyboard: [
      [{ text: BTN_READER_WISDOM, callback_data: 'wisdom:next' }],
      [{ text: BTN_READER_ASK, callback_data: 'reader:ask' }],
      [{ text: BTN_READER_SUB, callback_data: 'reader:sub' }],
    ],
  };
}

function sendReaderMenu_(cfg, chatId, replyToMessageId) {
  const txt = [
    'Привет! Это бот сообщества АТО.',
    'Нажмите «' + BTN_READER_WISDOM + '», чтобы получить карточку с мыслью из наших статей (со ссылкой на полный текст), задайте анонимный вопрос редакции или подпишитесь на тихое уведомление о новом номере (1 раз в месяц).',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildReaderKeyboard_());
}

function loadQuotesPool_(cfg) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(QUOTES_CACHE_KEY);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) {}
  }

  const out = [];
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(QUOTES_SHEET_NAME);
  if (sheet && sheet.getLastRow() > 1) {
    const values = sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      const row = values[i] || [];
      const text = String(row[0] || '').trim();
      if (!text) continue;
      const source = String(row[1] || '').trim();
      const articleUrl = String(row[2] || '').trim();
      const explicitCard = row[3] !== undefined ? String(row[3] || '').trim() : '';
      const id = 'q_' + sha1Hex_(text.toLowerCase()).slice(0, 10);
      out.push({
        id: id,
        text: text,
        source: source,
        articleUrl: /^https?:\/\//i.test(articleUrl) ? articleUrl : '',
        cardUrl: /^https?:\/\//i.test(explicitCard) ? explicitCard : '',
      });
    }
  }
  if (out.length) {
    try {
      const json = JSON.stringify(out);
      if (json.length < 90000) cache.put(QUOTES_CACHE_KEY, json, QUOTES_CACHE_TTL_SECONDS);
    } catch (e) {}
  }
  return out;
}

function pickNextQuote_(quotes, userKey) {
  if (!quotes || !quotes.length) return null;
  if (quotes.length === 1) return quotes[0];
  const cache = CacheService.getScriptCache();
  const lastKey = 'tg_last_wisdom_' + String(userKey);
  const lastId = cache.get(lastKey) || '';
  let idx = Math.floor(Math.random() * quotes.length);
  if (quotes[idx].id === lastId) idx = (idx + 1) % quotes.length;
  const chosen = quotes[idx];
  try { cache.put(lastKey, chosen.id, 3600); } catch (e) {}
  return chosen;
}

function buildWisdomKeyboard_(quote) {
  const rows = [];
  if (quote && quote.articleUrl) {
    rows.push([{ text: '📖 Читать статью', url: quote.articleUrl }]);
  }
  rows.push([{ text: '🌿 Ещё мысль', callback_data: 'wisdom:next' }]);
  return { inline_keyboard: rows };
}

function sendWisdomCard_(cfg, chatId, replyToMessageId, userKey) {
  try {
    const quotes = loadQuotesPool_(cfg);
    if (!quotes.length) {
      tgSendMessage_(cfg, chatId, 'Подборка мыслей пока пуста — скоро добавим!', replyToMessageId, buildReaderKeyboard_());
      return;
    }
    const q = pickNextQuote_(quotes, userKey);
    const kb = buildWisdomKeyboard_(q);
    const caption = [
      q.source ? ('✦ ' + q.source) : '✦ Мысль дня АТО',
      '@Igud_Talmidei_Haeshivot_5787',
    ].join('\n').slice(0, 1000);

    const cardUrl = q.cardUrl || (cfg.quoteCardsBaseUrl ? (cfg.quoteCardsBaseUrl + '/' + q.id + '.jpg') : '');
    if (cardUrl) {
      const pPayload = {
        chat_id: chatId,
        photo: cardUrl,
        caption: caption,
        reply_markup: kb,
      };
      if (replyToMessageId) pPayload.reply_to_message_id = replyToMessageId;
      const pRes = tgApi_(cfg.botToken, 'sendPhoto', pPayload);
      if (pRes && pRes.ok) return;
    }

    // Аккуратный fallback, если карточка-картинка ещё не сгенерирована
    const fallbackText = [
      '✦ Мысль дня АТО',
      '',
      '“' + q.text + '”',
      '',
      q.source ? ('— ' + q.source) : '',
    ].filter(function(l, i) { return l !== '' || i === 1 || i === 3; }).join('\n');
    tgSendMessage_(cfg, chatId, fallbackText, replyToMessageId, kb);
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Не удалось загрузить мысль: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildReaderKeyboard_());
  }
}

// ============================================================================
// Редакционные фичи v6.5: /questions, /release_notify, готово к сборке, /stats
// ============================================================================

function isTestEnv_(cfg) {
  return Boolean(cfg && (cfg.testMode || String(cfg.repo || '').trim() === 'test-local/disabled'));
}

function getReleaseNotifyStateKey_(userKey) {
  return 'tg_rn_wiz_' + String(userKey);
}

function setReleaseNotifyState_(userKey, state) {
  const cache = CacheService.getScriptCache();
  const key = getReleaseNotifyStateKey_(userKey);
  if (!state) cache.remove(key);
  else cache.put(key, JSON.stringify(Object.assign({ ts: Date.now() }, state)), RELEASE_NOTIFY_TTL_SECONDS);
}

function getReleaseNotifyState_(userKey) {
  const raw = CacheService.getScriptCache().get(getReleaseNotifyStateKey_(userKey));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object') ? parsed : null;
  } catch (e) {
    return null;
  }
}

function clearReleaseNotifyState_(userKey) {
  CacheService.getScriptCache().remove(getReleaseNotifyStateKey_(userKey));
}

function countActiveReleaseSubscribers_(cfg) {
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(RELEASE_SUBSCRIBERS_SHEET_NAME);
  if (!sheet) return { total: 0, ids: [], rows: [] };
  const values = sheet.getDataRange().getValues();
  const ids = [];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const uid = String(values[i][0] || '').trim();
    const sub = String(values[i][1] || '').trim().toUpperCase();
    if (uid && (sub === 'TRUE' || sub === '1' || sub === 'YES' || sub === 'ДА')) {
      ids.push(uid);
      rows.push({ rowNum: i + 1, userId: uid });
    }
  }
  return { total: ids.length, ids: ids, rows: rows };
}

function sendReleaseNotifyPrompt_(cfg, chatId, replyToMessageId) {
  const note = isTestEnv_(cfg)
    ? '\n\n🧪 Тест-режим: рассылка уйдёт ТОЛЬКО тестовому админу.'
    : '';
  const txt = [
    '🔔 Тихая рассылка о выходе нового номера (шаг 1 из 2)',
    'Отправьте одним сообщением короткий текст и ссылку на выпуск.',
    'На следующем шаге вы увидите превью и число активных подписчиков перед отправкой.' + note,
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, {
    inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'rn:cancel' }]],
  });
}

function sendReleaseNotifyPreview_(cfg, chatId, replyToMessageId, text, nonce) {
  let subCount = 0;
  try {
    subCount = countActiveReleaseSubscribers_(cfg).total;
  } catch (e) {
    subCount = 0;
  }
  const modeLine = isTestEnv_(cfg)
    ? '🧪 Тест-режим: фактически отправится только тестовому админу (в таблице активных: ' + subCount + ').'
    : '👥 Активных подписчиков: ' + subCount;
  const preview = [
    '🔔 Превью рассылки о новом выпуске (шаг 2 из 2)',
    modeLine,
    '',
    '——————————',
    text,
    '——————————',
    '',
    'Подтвердить отправку?',
  ].join('\n');
  tgSendMessage_(cfg, chatId, preview, replyToMessageId, {
    inline_keyboard: [
      [{ text: '🚀 Отправить', callback_data: 'rn:send:' + nonce }],
      [{ text: '❌ Отмена', callback_data: 'rn:cancel' }],
    ],
  });
}

function executeReleaseNotify_(cfg, chatId, msgId, userKey, nonce, role) {
  const wiz = getReleaseNotifyState_(userKey);
  if (!wiz || !wiz.text || String(wiz.nonce || '') !== String(nonce || '')) {
    tgSendMessage_(cfg, chatId, 'Черновик рассылки не найден, уже отправлен или истёк.', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  const textToSend = String(wiz.text || '').trim();
  const dedupHash = sha256Hex_('rn|' + textToSend).slice(0, 32);
  const cache = CacheService.getScriptCache();
  const nonceKey = 'tg_rn_nonce_' + String(nonce);
  if (cache.get(nonceKey) || cache.get('tg_rn_dup_' + dedupHash)) {
    clearReleaseNotifyState_(userKey);
    tgSendMessage_(cfg, chatId, '⚠️ Эта рассылка уже была недавно отправлена (антидубль).', msgId, buildMenuInlineKeyboard_(role));
    return;
  }

  // Фиксируем антидубль и сбрасываем сессию ДО начала рассылки
  cache.put(nonceKey, '1', DEDUP_TTL_SECONDS);
  cache.put('tg_rn_dup_' + dedupHash, '1', DEDUP_TTL_SECONDS);
  clearReleaseNotifyState_(userKey);

  let delivered = 0;
  let failed = 0;
  const testMode = isTestEnv_(cfg);

  if (testMode) {
    const res = tgSendMessage_(cfg, OWNER_USER_ID, textToSend, null, buildReaderKeyboard_());
    if (res && res.ok) delivered++;
    else failed++;
    tgSendMessage_(
      cfg,
      chatId,
      '✅ Рассылка завершена (тест-режим: только тестовому админу).\nДоставлено: ' + delivered + ', ошибок/отписок: ' + failed,
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(RELEASE_SUBSCRIBERS_SHEET_NAME);
  if (!sheet) {
    tgSendMessage_(cfg, chatId, 'Лист Release_Subscribers не найден.\nДоставлено: 0, ошибок/отписок: 0', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  const values = sheet.getDataRange().getValues();
  const today = formatDateMoscow_();
  let processed = 0;
  for (let i = 1; i < values.length; i++) {
    const uid = String(values[i][0] || '').trim();
    const sub = String(values[i][1] || '').trim().toUpperCase();
    if (!uid || !(sub === 'TRUE' || sub === '1' || sub === 'YES' || sub === 'ДА')) continue;
    const res = tgSendMessage_(cfg, uid, textToSend, null, buildReaderKeyboard_());
    if (res && res.ok) {
      delivered++;
    } else {
      failed++;
      const errCode = res && res.error_code ? Number(res.error_code) : 0;
      const errDesc = String((res && res.description) || '').toLowerCase();
      if (errCode === 403 || (errCode === 400 && (errDesc.indexOf('chat not found') !== -1 || errDesc.indexOf('deactivated') !== -1 || errDesc.indexOf('blocked') !== -1))) {
        sheet.getRange(i + 1, 2).setValue('FALSE');
        sheet.getRange(i + 1, 3).setValue(today);
      }
    }
    processed++;
    if (processed % 25 === 0) {
      Utilities.sleep(150);
    }
  }

  tgSendMessage_(
    cfg,
    chatId,
    '✅ Рассылка завершена.\nДоставлено: ' + delivered + ', ошибок/отписок: ' + failed,
    msgId,
    buildMenuInlineKeyboard_(role)
  );
}

function formatQuestionDate_(val) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const datePart = Utilities.formatDate(val, 'Europe/Moscow', 'dd.MM.yyyy');
    const timePart = Utilities.formatDate(val, 'Europe/Moscow', 'HH:mm');
    return timePart && timePart !== '00:00' ? (datePart + ' ' + timePart) : datePart;
  }
  const s = String(val).trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return isoMatch[3] + '.' + isoMatch[2] + '.' + isoMatch[1];
  if (/\bGMT[+-]\d{4}\b/i.test(s)) {
    const parsed = new Date(s.replace(/\s*\([^)]*\)\s*$/, ''));
    if (!isNaN(parsed.getTime())) {
      const datePart = Utilities.formatDate(parsed, 'Europe/Moscow', 'dd.MM.yyyy');
      const timePart = Utilities.formatDate(parsed, 'Europe/Moscow', 'HH:mm');
      return timePart && timePart !== '00:00' ? (datePart + ' ' + timePart) : datePart;
    }
  }
  return s;
}

function getNewReaderQuestions_(cfg) {
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  const routes = loadQuestionReplyRoutes_();
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i] || [];
    const dateStr = formatQuestionDate_(row[0]);
    const text = String(row[1] || '').trim();
    const status = String(row[2] || '').trim();
    if (!text) continue;
    const stNorm = status.toLowerCase();
    if (stNorm === '' || stNorm === 'новый') {
      const rNum = i + 1;
      out.push({
        rowNum: rNum,
        date: dateStr || 'без даты',
        text: text,
        status: status || 'Новый',
        canReply: Boolean(routes[String(rNum)] && routes[String(rNum)].c),
      });
    }
  }
  out.reverse(); // свежие сверху
  return out;
}

function updateReaderQuestionStatus_(cfg, rowNum, newStatus) {
  const r = Number(rowNum);
  if (!r || r < 2) throw new Error('Некорректный номер строки вопроса.');
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
  if (!sheet) throw new Error('Лист Reader_Questions не найден.');
  const curText = String(sheet.getRange(r, 2).getValue() || '').trim();
  if (!curText) throw new Error('Вопрос не найден.');
  sheet.getRange(r, 3).setValue(newStatus);
  return { rowNum: r, text: curText, status: newStatus };
}

function sendQuestionsFeed_(cfg, chatId, replyToMessageId, offset, role) {
  try {
    const list = getNewReaderQuestions_(cfg);
    if (!list.length) {
      tgSendMessage_(cfg, chatId, '📭 Новых анонимных вопросов нет.', replyToMessageId, buildMenuInlineKeyboard_(role));
      return;
    }
    const start = Math.max(0, Number(offset) || 0);
    const slice = list.slice(start, start + QUESTIONS_PAGE_SIZE);
    if (!slice.length) {
      tgSendMessage_(cfg, chatId, 'Больше новых вопросов нет.', replyToMessageId, buildMenuInlineKeyboard_(role));
      return;
    }
    const headerLines = [
      '❓ Новые анонимные вопросы (' + (start + 1) + '–' + (start + slice.length) + ' из ' + list.length + '):',
    ];
    if (start === 0) {
      headerLines.push(
        '',
        'Что делают кнопки:',
        '• ↩️ Ответить в ЛС — бот анонимно отправит ваш ответ читателю от своего имени (редакция не видит, кто спросил; связь с чатом сразу удаляется после отправки).',
        '• 📥 Взять в номер — ставит пометку «Взят в номер» и убирает из новых (статья сама НЕ создаётся — чтобы поручить ответ автору, нажмите «➕ Новая задача»).',
        '• 🗄 В архив — скрывает из новых и удаляет связь для ответа в ЛС (сама строка остаётся в таблице).',
        '• 📨 Переслать — отправляет анонимный текст выбранному сотруднику в личку и помечает, кому передан.'
      );
    }
    tgSendMessage_(
      cfg,
      chatId,
      headerLines.join('\n'),
      replyToMessageId
    );
    slice.forEach(function(q) {
      const meta = q.canReply ? ' · 💬 можно ответить в ЛС' : '';
      const foot = q.canReply ? '' : '\n\nℹ️ Личный ответ недоступен (вопрос без привязки к чату).';
      const body = '📩 Вопрос #' + q.rowNum + ' · ' + q.date + meta + '\n\n' + q.text.slice(0, 3400) + foot;
      const kbRows = [
        [
          { text: '📥 Взять в номер', callback_data: 'q:take:' + q.rowNum },
          { text: '🗄 В архив', callback_data: 'q:arch:' + q.rowNum },
        ],
      ];
      if (q.canReply) {
        kbRows.push([
          { text: '↩️ Ответить в ЛС', callback_data: 'q:reply:' + q.rowNum },
          { text: '📨 Переслать', callback_data: 'q:fwd:' + q.rowNum },
        ]);
      } else {
        kbRows.push([{ text: '📨 Переслать', callback_data: 'q:fwd:' + q.rowNum }]);
      }
      tgSendMessage_(cfg, chatId, body, null, { inline_keyboard: kbRows });
    });
    const nextOffset = start + slice.length;
    if (nextOffset < list.length) {
      tgSendMessage_(cfg, chatId, 'Осталось ещё: ' + (list.length - nextOffset), null, {
        inline_keyboard: [
          [{ text: '➡️ Ещё (' + (list.length - nextOffset) + ')', callback_data: 'q:page:' + nextOffset }],
          [{ text: '⬅️ В меню', callback_data: 'menu:home' }],
        ],
      });
    }
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка чтения вопросов: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

function sendQuestionForwardPicker_(cfg, chatId, replyToMessageId, rowNum, role) {
  const users = (cfg.usersList || []).filter(function(u) {
    return Boolean(u.userId) && (u.role === ROLE_ADMIN || u.role === ROLE_EDITOR || u.role === ROLE_AUTHOR);
  });
  if (!users.length) {
    tgSendMessage_(cfg, chatId, 'В Bot_Allowed_Users нет авторов/редакторов с числовым user_id.', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const rows = users.slice(0, 15).map(function(u) {
    return [{ text: u.name + ' (' + u.role + ')', callback_data: 'q:fwdto:' + rowNum + ':' + u.userId }];
  });
  rows.push([{ text: '⬅️ Назад к вопросам', callback_data: 'q:page:0' }]);
  tgSendMessage_(
    cfg,
    chatId,
    'Кому переслать анонимный вопрос #' + rowNum + '?\nБот отправит текст вопроса в личку и пометит в таблице, кто его взял.',
    replyToMessageId,
    { inline_keyboard: rows }
  );
}

function forwardReaderQuestion_(cfg, chatId, replyToMessageId, rowNum, targetUserId, role) {
  const r = Number(rowNum);
  const tid = String(targetUserId || '').trim();
  const targetUser = (cfg.usersList || []).find(function(u) { return String(u.userId) === tid; });
  const targetName = targetUser ? targetUser.name : tid;
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
  if (!sheet) throw new Error('Лист Reader_Questions не найден.');
  const qText = String(sheet.getRange(r, 2).getValue() || '').trim();
  if (!qText) throw new Error('Вопрос #' + r + ' не найден.');

  const destId = isTestEnv_(cfg) ? OWNER_USER_ID : tid;
  const prefix = isTestEnv_(cfg) ? ('[ТЕСТ → ' + targetName + '] ') : '';
  const dmRes = tgSendMessage_(cfg, destId, prefix + '📩 Анонимный вопрос читателя (#' + r + '):\n\n' + qText, null);
  if (!dmRes || !dmRes.ok) {
    tgSendMessage_(cfg, chatId, 'Не удалось переслать вопрос пользователю ' + targetName + '.', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  sheet.getRange(r, 3).setValue('Переслан (' + targetName + ')');
  tgSendMessage_(
    cfg,
    chatId,
    '✅ Вопрос #' + r + ' анонимно переслан в личку: ' + targetName + '.\nСтатус в таблице: «Переслан (' + targetName + ')».',
    replyToMessageId,
    buildMenuInlineKeyboard_(role)
  );
}

function startQuestionReply_(cfg, chatId, replyToMessageId, userKey, rowNum, role) {
  const r = Number(rowNum);
  if (!r || r < 2) throw new Error('Некорректный номер вопроса.');
  const route = getQuestionReplyRoute_(r);
  if (!route) {
    tgSendMessage_(cfg, chatId, 'ℹ️ Для вопроса #' + r + ' нет связи с чатом читателя (возможно, вопрос старый или ответ уже отправлен).', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
  if (!sheet) throw new Error('Лист Reader_Questions не найден.');
  const qText = String(sheet.getRange(r, 2).getValue() || '').trim();
  if (!qText) throw new Error('Вопрос #' + r + ' не найден.');

  CacheService.getScriptCache().put(getQuestionReplyRowKey_(userKey), String(r), QUESTION_REPLY_DRAFT_TTL_SECONDS);
  setPendingAction_(userKey, 'q_reply_text');
  const modeNote = isTestEnv_(cfg) ? '\n\n🧪 Тест-режим: ответ уйдёт ТОЛЬКО тестовому админу.' : '';
  tgSendMessage_(
    cfg,
    chatId,
    '↩️ Анонимный ответ на вопрос #' + r + ' (шаг 1 из 2)\n\n«' + qText.slice(0, 400) + '»\n\n' +
    'Напишите ответ одним сообщением — на следующем шаге покажу превью перед отправкой.\nЧитатель получит его от имени бота (без вашего имени).' + modeNote,
    replyToMessageId,
    { inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'q:rcancel' }]] }
  );
}

function previewQuestionReply_(cfg, chatId, replyToMessageId, userKey, replyText, role) {
  const cache = CacheService.getScriptCache();
  const rawRow = cache.get(getQuestionReplyRowKey_(userKey));
  const r = Number(rawRow);
  if (!r || r < 2) {
    setPendingAction_(userKey, '');
    tgSendMessage_(cfg, chatId, '⏳ Время ожидания ответа истекло. Откройте /questions и нажмите «↩️ Ответить в ЛС» снова.', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const cleanReply = String(replyText || '').trim();
  if (cleanReply.length < 2) {
    tgSendMessage_(cfg, chatId, 'Ответ слишком короткий — напишите текст ответа или нажмите «❌ Отмена».', replyToMessageId, {
      inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'q:rcancel' }]],
    });
    return;
  }
  if (!getQuestionReplyRoute_(r)) {
    clearQuestionReplyState_(userKey);
    setPendingAction_(userKey, '');
    tgSendMessage_(cfg, chatId, 'ℹ️ На вопрос #' + r + ' уже ответили или связь с чатом удалена.', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
  if (!sheet) throw new Error('Лист Reader_Questions не найден.');
  const qText = String(sheet.getRange(r, 2).getValue() || '').trim();
  const qExcerpt = qText.length > 200 ? (qText.slice(0, 200) + '…') : qText;
  const trimmedReply = cleanReply.slice(0, 3500);
  const nonce = 'qr_' + Utilities.getUuid().slice(0, 8);
  cache.put(
    getQuestionReplyDraftKey_(userKey, nonce),
    JSON.stringify({ rowNum: r, text: trimmedReply, qExcerpt: qExcerpt }),
    QUESTION_REPLY_DRAFT_TTL_SECONDS
  );
  cache.remove(getQuestionReplyRowKey_(userKey));
  setPendingAction_(userKey, '');

  const modeNote = isTestEnv_(cfg) ? '\n\n🧪 Тест-режим: сообщение уйдёт только тестовому админу.' : '';
  const preview = [
    '👀 Превью анонимного ответа на вопрос #' + r + ' (шаг 2 из 2):',
    '',
    'Вопрос:',
    '«' + qExcerpt + '»',
    '',
    'Ваш ответ (уйдёт от имени бота, без вашего имени):',
    trimmedReply,
    '',
    'После отправки связь с чатом читателя сразу удаляется.' + modeNote,
  ].join('\n');
  tgSendMessage_(cfg, chatId, preview, replyToMessageId, {
    inline_keyboard: [
      [{ text: '✅ Отправить в ЛС', callback_data: 'q:rsend:' + nonce }],
      [{ text: '❌ Отмена', callback_data: 'q:rcancel:' + nonce }],
    ],
  });
}

function sendQuestionReply_(cfg, chatId, replyToMessageId, userKey, nonce, role) {
  const cleanNonce = String(nonce || '').trim();
  if (!cleanNonce) {
    tgSendMessage_(cfg, chatId, 'Черновик ответа не найден или устарел.', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const cache = CacheService.getScriptCache();
  const draftKey = getQuestionReplyDraftKey_(userKey, cleanNonce);
  const sentKey = 'tg_qreply_sent_' + cleanNonce;
  let draft = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    if (cache.get(sentKey)) {
      tgSendMessage_(cfg, chatId, 'ℹ️ Этот ответ уже был отправлен (антидубль).', replyToMessageId, buildMenuInlineKeyboard_(role));
      return;
    }
    const raw = cache.get(draftKey);
    if (!raw) {
      tgSendMessage_(cfg, chatId, '⏳ Черновик ответа не найден или истёк. Откройте /questions заново.', replyToMessageId, buildMenuInlineKeyboard_(role));
      return;
    }
    draft = JSON.parse(raw);
    cache.remove(draftKey);
    cache.put(sentKey, '1', 3600);
  } finally {
    lock.releaseLock();
  }

  const r = Number(draft && draft.rowNum);
  const route = getQuestionReplyRoute_(r);
  if (!route) {
    tgSendMessage_(cfg, chatId, 'ℹ️ На вопрос #' + r + ' уже ответили (или связь с чатом читателя удалена/истекла).', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const destId = isTestEnv_(cfg) ? OWNER_USER_ID : route.c;
  const prefix = isTestEnv_(cfg) ? ('[ТЕСТ → читатель #' + r + '] ') : '';
  const dmText = prefix + '💬 Ответ редакции АТО на ваш анонимный вопрос:\n\n«' + String(draft.qExcerpt || '') + '»\n\n' + String(draft.text || '');
  const dmRes = tgSendMessage_(cfg, destId, dmText, null);
  if (dmRes && dmRes.ok) {
    deleteQuestionReplyRoute_(r);
    const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
    const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
    if (sheet) {
      if (!String(sheet.getRange(1, 4).getValue() || '').trim()) {
        sheet.getRange(1, 4).setValue('ответ');
      }
      sheet.getRange(r, 3).setValue('Отвечен');
      sheet.getRange(r, 4).setValue(String(draft.text || ''));
    }
    tgSendMessage_(
      cfg,
      chatId,
      '✅ Ответ на вопрос #' + r + ' анонимно отправлен в личку.\nСтатус в таблице: «Отвечен». Связь с чатом читателя удалена.',
      replyToMessageId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  const errCode = Number(dmRes && dmRes.error_code) || 0;
  const errDesc = String((dmRes && dmRes.description) || '');
  if (errCode === 403 || /blocked|deactivated|chat not found/i.test(errDesc)) {
    deleteQuestionReplyRoute_(r);
    const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
    const sheet = ss.getSheetByName(READER_QUESTIONS_SHEET_NAME);
    if (sheet) sheet.getRange(r, 3).setValue('Не доставлен (бот заблокирован)');
    tgSendMessage_(
      cfg,
      chatId,
      '⚠️ Не удалось доставить ответ на вопрос #' + r + ': читатель заблокировал бота или удалил чат. Связь с чатом удалена.',
      replyToMessageId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  // Временная ошибка Telegram: возвращаем черновик и оставляем связь для повтора
  cache.remove(sentKey);
  cache.put(draftKey, JSON.stringify(draft), QUESTION_REPLY_DRAFT_TTL_SECONDS);
  tgSendMessage_(
    cfg,
    chatId,
    '⚠️ Временная ошибка отправки ответа на вопрос #' + r + (errDesc ? (': ' + errDesc) : '') + '. Связь с чатом сохранена — попробуйте ещё раз.',
    replyToMessageId,
    { inline_keyboard: [[{ text: '🔁 Повторить отправку', callback_data: 'q:rsend:' + cleanNonce }], [{ text: '❌ Отмена', callback_data: 'q:rcancel:' + cleanNonce }]] }
  );
}

function sendReadyConfirm_(cfg, chatId, replyToMessageId, fileId, role) {
  try {
    const file = DriveApp.getFileById(fileId);
    const modeNote = isTestEnv_(cfg)
      ? '\n(Тест-режим: папка TEST_готово, уведомление уйдёт только тебе.)'
      : '';
    tgSendMessage_(
      cfg,
      chatId,
      'Перенести «' + file.getName() + '» в «Готово к сборке (Льву)», поставить статус «Готово» в журнале и уведомить дизайнера?' + modeNote,
      replyToMessageId,
      {
        inline_keyboard: [
          [{ text: '✅ Да, передать Льву', callback_data: 'rdy:go:' + fileId }],
          [{ text: '❌ Отмена', callback_data: 'rdy:cancel' }],
        ],
      }
    );
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Не удалось найти файл: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

function executeMoveToReady_(cfg, chatId, replyToMessageId, fileId, role) {
  try {
    const file = DriveApp.getFileById(fileId);
    const readyFolder = DriveApp.getFolderById(cfg.readyFolderId);
    file.moveTo(readyFolder);
    const jRes = journalUpdateStatusByTitle_(cfg, cleanArticleTitleFromFileName_(file.getName()), 'Готово', file.getId());

    const lines = [
      '✅ Перенесено в «Готово к сборке (Льву)»',
      'Файл: ' + file.getName(),
      file.getUrl(),
    ];
    if (jRes && jRes.ok) lines.push('📒 Журнал: строка #' + jRes.row + ' → ' + jRes.status);

    const testMode = isTestEnv_(cfg);
    const designerTarget = testMode ? OWNER_USER_ID : cfg.designerUserId;
    if (designerTarget) {
      const dmPrefix = testMode ? '[ТЕСТ для дизайнера] ' : '';
      const dmTxt = dmPrefix + '📦 Материал готов к сборке:\n' + file.getName() + '\n' + file.getUrl();
      const dmRes = tgSendMessage_(cfg, designerTarget, dmTxt, null);
      if (dmRes && dmRes.ok) {
        lines.push(testMode ? '📨 Уведомление отправлено (тест-режим: тебе).' : '📨 Дизайнер уведомлён.');
      } else {
        lines.push('⚠️ Не удалось отправить уведомление дизайнеру.');
      }
    } else {
      lines.push('ℹ️ DESIGNER_USER_ID не задан в Script Properties — уведомление дизайнеру пропущено.');
    }

    tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка переноса в «Готово к сборке»: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

function parseUsersSheetDate_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Europe/Moscow', 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? (m[1] + '-' + m[2] + '-' + m[3]) : '';
}

function parseUsersInterestsList_(raw) {
  const s = String(raw || '').trim();
  if (!s) return [];
  if (s.charAt(0) === '[') {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) return arr.map(function(x) { return String(x || '').trim(); }).filter(Boolean);
    } catch (e) {}
  }
  return s.split(/[,;]+/).map(function(x) { return x.trim(); }).filter(Boolean);
}

function formatTopCounts_(mapObj, limit) {
  const arr = Object.keys(mapObj).map(function(k) { return mapObj[k]; });
  arr.sort(function(a, b) { return b.count - a.count; });
  return arr.slice(0, limit || 5).map(function(item, idx) {
    return '  ' + (idx + 1) + '. ' + item.label + ' — ' + item.count;
  });
}

function buildAudienceStatsReport_(cfg) {
  const ss = SpreadsheetApp.openById(cfg.archiveSheetId);
  const sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() <= 1) {
    return '📈 Статистика сайта\nЛист Users пока пуст или не создан.';
  }
  const values = sheet.getDataRange().getValues();
  const header = (values[0] || []).map(function(h) { return String(h || '').trim().toLowerCase(); });
  const colIdx = function(name, fallback) {
    const i = header.indexOf(name);
    return i >= 0 ? i : fallback;
  };
  const cDisplay = colIdx('display_name', 3);
  const cFirst = colIdx('first_name', 2);
  const cStatus = colIdx('role_status', 4);
  const cCity = colIdx('yeshiva_or_city', 5);
  const cInterests = colIdx('interests', 6);
  const cStreak = colIdx('streak_days', 7);
  const cLastVisit = colIdx('last_visit_date', 9);
  const cShowLb = header.indexOf('show_in_leaderboard');

  const today = new Date();
  const cutoffDate = new Date(today.getTime() - 6 * 86400000);
  const cutoffYmd = Utilities.formatDate(cutoffDate, 'Europe/Moscow', 'yyyy-MM-dd');

  let total = 0;
  let active7d = 0;
  let streakSum = 0;
  const statuses = {};
  const cities = {};
  const interests = {};
  const leaderboard = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i] || [];
    const hasAny = row.some(function(cell) { return String(cell || '').trim() !== ''; });
    if (!hasAny) continue;
    total++;

    const lastVisit = parseUsersSheetDate_(row[cLastVisit]);
    if (lastVisit && lastVisit >= cutoffYmd) active7d++;

    const rawStatus = String(row[cStatus] || '').trim() || 'Не указан';
    statuses[rawStatus] = (statuses[rawStatus] || 0) + 1;

    const rawCity = String(row[cCity] || '').trim();
    if (rawCity) {
      const ck = rawCity.toLowerCase();
      if (!cities[ck]) cities[ck] = { label: rawCity, count: 0 };
      cities[ck].count++;
    }

    parseUsersInterestsList_(row[cInterests]).forEach(function(it) {
      const ik = it.toLowerCase();
      if (!interests[ik]) interests[ik] = { label: it, count: 0 };
      interests[ik].count++;
    });

    const streak = Math.max(0, Number(row[cStreak] || 0) || 0);
    streakSum += streak;

    const showRaw = cShowLb >= 0 ? String(row[cShowLb] === undefined ? '' : row[cShowLb]).trim().toUpperCase() : 'TRUE';
    const hidden = showRaw === 'FALSE' || showRaw === '0' || showRaw === 'НЕТ' || showRaw === 'NO';
    if (!hidden && streak > 0) {
      const disp = String(row[cDisplay] || '').trim() || String(row[cFirst] || '').trim() || 'Участник';
      leaderboard.push({ name: disp.slice(0, 40), streak: streak });
    }
  }

  if (!total) {
    return '📈 Статистика сайта\nЛист Users пока пуст.';
  }

  const avgStreak = Math.round((streakSum / total) * 10) / 10;
  leaderboard.sort(function(a, b) { return b.streak - a.streak; });

  const lines = [
    '📈 Сводка аудитории сайта',
    '• Всего зарегистрировано: ' + total,
    '• Активных за 7 дней: ' + active7d,
    '• Средний стрик: ' + String(avgStreak).replace('.', ',') + ' дн.',
    '',
    'Статусы:',
  ];
  Object.keys(statuses).sort(function(a, b) { return statuses[b] - statuses[a]; }).forEach(function(st) {
    lines.push('  • ' + st + ': ' + statuses[st]);
  });

  const topCities = formatTopCounts_(cities, 5);
  if (topCities.length) {
    lines.push('', 'Топ-5 городов / ешив:');
    topCities.forEach(function(l) { lines.push(l); });
  }

  const topInterests = formatTopCounts_(interests, 5);
  if (topInterests.length) {
    lines.push('', 'Топ-5 интересов:');
    topInterests.forEach(function(l) { lines.push(l); });
  }

  lines.push('', 'Топ-5 по стрику:');
  if (leaderboard.length) {
    leaderboard.slice(0, 5).forEach(function(u, idx) {
      lines.push('  ' + (idx + 1) + '. ' + u.name + ' — ' + u.streak + ' дн.');
    });
  } else {
    lines.push('  (нет публичных участников со стриком)');
  }

  return lines.join('\n');
}

function sendAudienceStats_(cfg, chatId, replyToMessageId, role) {
  try {
    tgSendMessage_(cfg, chatId, buildAudienceStatsReport_(cfg), replyToMessageId, buildMenuInlineKeyboard_(role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка чтения статистики: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

// ============================================================================
// Редакционный журнал, чеклист, задачи и умные пинги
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
  const cols = { num: 0, rubric: 1, title: 2, author: 3, deadline: 4, releaseDate: 5, status: 6, note: 7, pdf: 8 };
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
  if (headerRowIdx < 0) headerRowIdx = 4;
  return { headerRowIdx: headerRowIdx, cols: cols };
}

function parseDeadlineDaysLeft_(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  let targetDate = null;
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    targetDate = raw;
  } else {
    const s = String(raw).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const dmy = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/);
    const now = new Date();
    if (iso) {
      targetDate = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    } else if (dmy) {
      const y = dmy[3] ? (dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3])) : now.getFullYear();
      targetDate = new Date(y, Number(dmy[2]) - 1, Number(dmy[1]));
    } else {
      return null;
    }
  }
  const todayStr = formatDateMoscow_().split('-');
  const todayUtc = Date.UTC(Number(todayStr[0]), Number(todayStr[1]) - 1, Number(todayStr[2]));
  const targetUtc = Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  return Math.round((targetUtc - todayUtc) / 86400000);
}

function appendJournalNote_(cfg, rowNum, entryText) {
  const ctx = openJournalSheet_(cfg);
  const sheet = ctx.sheet;
  const values = sheet.getDataRange().getValues();
  const layout = findJournalLayout_(values);
  const cols = layout.cols;
  const idx = Number(rowNum) - 1;
  if (isNaN(idx) || idx <= layout.headerRowIdx || idx >= values.length) return null;
  const cur = String(values[idx][cols.note] || '').trim();
  const next = cur ? (cur + '\n' + entryText) : entryText;
  sheet.getRange(Number(rowNum), cols.note + 1).setValue(next);
  return { title: String(values[idx][cols.title] || '').trim(), note: next };
}

function journalUpsertArticle_(cfg, title, authorName, driveUrl, targetStatus, rubric, deadline) {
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

    let matchRowNum = -1;
    let firstEmptyRowNum = -1;
    let maxNum = 0;

    for (let r = layout.headerRowIdx + 1; r < values.length; r++) {
      const row = values[r] || [];
      const numVal = Number(row[cols.num]);
      if (!isNaN(numVal) && numVal > maxNum) maxNum = numVal;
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
      if (authorName) sheet.getRange(matchRowNum, cols.author + 1).setValue(authorName);
      if (rubric) sheet.getRange(matchRowNum, cols.rubric + 1).setValue(rubric);
      if (deadline) sheet.getRange(matchRowNum, cols.deadline + 1).setValue(deadline);
      if (driveUrl) {
        const curNote = String(values[matchRowNum - 1][cols.note] || '').trim();
        if (curNote.indexOf(driveUrl) === -1) {
          sheet.getRange(matchRowNum, cols.note + 1).setValue(curNote ? (curNote + '\nDrive: ' + driveUrl) : ('Drive: ' + driveUrl));
        }
      }
      return { ok: true, action: 'updated', row: matchRowNum, title: cleanTitle, status: status };
    }

    const insertRow = firstEmptyRowNum > 0 ? firstEmptyRowNum : (values.length + 1);
    const existingNum = (firstEmptyRowNum > 0 && values[firstEmptyRowNum - 1])
      ? String(values[firstEmptyRowNum - 1][cols.num] || '').trim()
      : '';
    if (!existingNum) sheet.getRange(insertRow, cols.num + 1).setValue(maxNum + 1);
    sheet.getRange(insertRow, cols.title + 1).setValue(cleanTitle);
    if (rubric) sheet.getRange(insertRow, cols.rubric + 1).setValue(rubric);
    if (authorName) sheet.getRange(insertRow, cols.author + 1).setValue(authorName);
    if (deadline) sheet.getRange(insertRow, cols.deadline + 1).setValue(deadline);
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
    if ((normTitle && normalizeTitleKey_(r[0] || '') === normTitle) || String(r[4] || '').trim() === rowObj.pdfLink) {
      return { synced: false, reason: 'already_exists' };
    }
  }
  exportSheet.appendRow([rowObj.title, rowObj.rubric || '', rowObj.author || '', rowObj.note || '', rowObj.pdfLink]);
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
  if (!title) throw new Error('В выбранной строке нет названия статьи.');

  sheet.getRange(Number(rowNum), cols.status + 1).setValue(newStatus);

  let siteExportRes = null;
  if (newStatus === 'Опубликовано') {
    const pdfLink = extractDriveOrPdfLink_(row, cols);
    siteExportRes = pdfLink
      ? syncRowToSiteExport_(ctx.ss, {
        title: title,
        rubric: String(row[cols.rubric] || '').trim(),
        author: String(row[cols.author] || '').trim(),
        note: '',
        pdfLink: pdfLink,
      })
      : { synced: false, reason: 'no_pdf_link' };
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
    'Готово': 0,
    'Опубликовано': 0,
    other: 0,
  };

  for (let r = layout.headerRowIdx + 1; r < values.length; r++) {
    const row = values[r] || [];
    const title = String(row[cols.title] !== undefined ? row[cols.title] : '').trim();
    if (!title) continue;
    const status = String(row[cols.status] !== undefined ? row[cols.status] : '').trim();
    const pdfColRaw = String(row[cols.pdf] !== undefined ? row[cols.pdf] : '').trim();
    const item = {
      rowNum: r + 1,
      num: String(row[cols.num] !== undefined ? row[cols.num] : '').trim(),
      rubric: String(row[cols.rubric] !== undefined ? row[cols.rubric] : '').trim(),
      title: title,
      author: String(row[cols.author] !== undefined ? row[cols.author] : '').trim(),
      deadline: row[cols.deadline],
      daysLeft: parseDeadlineDaysLeft_(row[cols.deadline]),
      status: status || 'Без статуса',
      rawStatus: status,
      note: String(row[cols.note] !== undefined ? row[cols.note] : '').trim(),
      pdfLink: extractDriveOrPdfLink_(row, cols),
      hasPdfCol: /^https?:\/\//i.test(pdfColRaw),
    };
    articles.push(item);
    if (counts[status] !== undefined) counts[status]++;
    else counts.other++;
  }

  const total = articles.length;
  const readyCount = counts['Опубликовано'] + counts['Готово'];
  return {
    total: total,
    published: counts['Опубликовано'],
    readyCount: readyCount,
    readinessPct: total > 0 ? Math.round((readyCount / total) * 100) : 0,
    counts: counts,
    articles: articles,
  };
}

function buildChecklistText_(data) {
  const notReady = data.articles.filter(function(a) {
    return a.rawStatus !== 'Опубликовано' && a.rawStatus !== 'Готово';
  });
  const missingPdf = data.articles.filter(function(a) { return !a.hasPdfCol; });

  const lines = [
    '✅ Чеклист выпуска (Тевет)',
    'Готово/опубликовано: ' + data.readyCount + ' из ' + data.total + ' (' + data.readinessPct + '%)',
    '',
    '⏳ Не в статусе «Готово» / «Опубликовано» (' + notReady.length + '):',
  ];
  if (!notReady.length) {
    lines.push('• Все статьи готовы!');
  } else {
    notReady.forEach(function(a) {
      lines.push('• ' + a.title + ' — ' + a.status + ' (' + (a.author || 'без автора') + ')');
    });
  }
  lines.push('');
  lines.push('📎 Нет ссылки в «Ссылка на PDF» (' + missingPdf.length + '):');
  if (!missingPdf.length) {
    lines.push('• У всех статей есть ссылка на PDF!');
  } else {
    missingPdf.forEach(function(a) {
      lines.push('• ' + a.title + ' (' + (a.author || 'без автора') + ')');
    });
  }
  return lines.join('\n');
}

function buildDeadlineDigestText_(data) {
  const pending = (data.articles || []).filter(function(a) {
    return a.rawStatus === 'Черновик / Идея' || a.rawStatus === 'В работе';
  });
  if (!pending.length) {
    return '📬 Дайджест дедлайнов: все статьи уже вышли из «Черновик / Идея» и «В работе».';
  }
  const lines = [
    '📬 Сводка дедлайнов — Тевет',
    'В работе / черновиках: ' + pending.length,
    '',
  ];
  pending.forEach(function(art) {
    const due = art.daysLeft === null ? '' : (art.daysLeft < 0 ? (' · ПРОСРОЧЕНО ' + Math.abs(art.daysLeft) + ' дн.') : (' · осталось ' + art.daysLeft + ' дн.'));
    lines.push('• ' + art.title + ' [' + art.rawStatus + due + ']');
    lines.push('  Автор: ' + (art.author || 'не назначен'));
    if (art.note) {
      const cleanNote = art.note.replace(/\s+/g, ' ').trim();
      lines.push('  Заметка: ' + (cleanNote.length > 140 ? cleanNote.slice(0, 139) + '…' : cleanNote));
    }
  });
  return lines.join('\n');
}

function buildCheckinKeyboard_(rowNum) {
  return {
    inline_keyboard: [[
      { text: '✅ Успею', callback_data: 'chk:' + rowNum + ':ok' },
      { text: '⏳ Нужен +1 день', callback_data: 'chk:' + rowNum + ':plus1' },
      { text: '🆘 Нужна помощь', callback_data: 'chk:' + rowNum + ':help' },
    ]],
  };
}

function sendSmartDeadlinePings_(cfg, data) {
  let pingedCount = 0;
  const pingedList = [];
  (data.articles || []).forEach(function(art) {
    if (art.rawStatus !== 'Черновик / Идея' && art.rawStatus !== 'В работе') return;
    if (art.daysLeft === null || art.daysLeft > 2) return;
    const authorUser = resolveAuthorUser_(art.author, cfg);
    if (!authorUser || !authorUser.userId) return;
    const whenTxt = art.daysLeft < 0
      ? ('просрочено на ' + Math.abs(art.daysLeft) + ' дн.')
      : (art.daysLeft === 0 ? 'срок сдачи сегодня' : ('до дедлайна ' + art.daysLeft + ' дн.'));
    const txt = '⏰ Напоминание по статье:\n«' + art.title + '»\nСтатус: ' + art.rawStatus + ' (' + whenTxt + ').\nКак идёт работа?';
    tgSendMessage_(cfg, authorUser.userId, txt, null, buildCheckinKeyboard_(art.rowNum));
    pingedCount++;
    pingedList.push(art.title + ' → ' + authorUser.name);
  });
  return { pingedCount: pingedCount, pingedList: pingedList };
}

/**
 * Автоматическая или ручная сводка дедлайнов + личные пинги авторам (триггер по времени).
 */
function sendDeadlineDigest() {
  const cfg = getConfig_();
  if (!cfg.botToken) throw new Error('Не задано свойство TG_BOT_TOKEN');
  const data = readJournalArticles_(cfg);
  const pings = sendSmartDeadlinePings_(cfg, data);
  const text = buildDeadlineDigestText_(data) +
    (pings.pingedCount ? ('\n\n📨 Отправлено личных пингов: ' + pings.pingedCount + '\n• ' + pings.pingedList.join('\n• ')) : '');
  const res = tgSendMessage_(cfg, OWNER_USER_ID, text, null, buildMenuInlineKeyboard_(ROLE_ADMIN));
  return { ok: true, total: data.total, pingedCount: pings.pingedCount, text: text, telegram: res };
}

// ============================================================================
// Telegram API и клавиатуры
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
  try { return JSON.parse(body); } catch (e) { return { ok: false, description: 'Invalid JSON from Telegram' }; }
}

function tgSendMessage_(cfg, chatId, text, replyToMessageId, replyMarkup) {
  const payload = { chat_id: chatId, text: text, disable_web_page_preview: true };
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
  if (role === ROLE_READER) return buildReaderKeyboard_();
  if (role === ROLE_SMM) {
    return {
      inline_keyboard: [
        [{ text: BTN_POST, callback_data: 'menu:post' }, { text: BTN_STATUS, callback_data: 'menu:status' }],
        [{ text: BTN_HELP, callback_data: 'menu:help' }],
      ],
    };
  }
  if (role === ROLE_AUTHOR) {
    return {
      inline_keyboard: [
        [{ text: BTN_ARTICLE, callback_data: 'menu:article' }, { text: BTN_PHOTOS, callback_data: 'menu:photos' }],
        [{ text: BTN_STATUS, callback_data: 'menu:status' }, { text: BTN_HELP, callback_data: 'menu:help' }],
      ],
    };
  }
  if (role === ROLE_EDITOR) {
    return {
      inline_keyboard: [
        [{ text: BTN_ARTICLE, callback_data: 'menu:article' }, { text: BTN_PHOTOS, callback_data: 'menu:photos' }],
        [{ text: BTN_QUEUE, callback_data: 'menu:queue' }, { text: BTN_PLAN, callback_data: 'menu:plan' }],
        [{ text: BTN_CHECKLIST, callback_data: 'menu:checklist' }, { text: BTN_NEWTASK, callback_data: 'menu:newtask' }],
        [{ text: BTN_DIGEST, callback_data: 'menu:digest' }, { text: BTN_APPLY_FIXES, callback_data: 'menu:apply_fixes' }],
        [{ text: BTN_QUESTIONS, callback_data: 'menu:questions' }, { text: BTN_STATUS, callback_data: 'menu:status' }],
        [{ text: BTN_HELP, callback_data: 'menu:help' }],
      ],
    };
  }
  return {
    inline_keyboard: [
      [{ text: BTN_ARTICLE, callback_data: 'menu:article' }, { text: BTN_PHOTOS, callback_data: 'menu:photos' }],
      [{ text: BTN_POST, callback_data: 'menu:post' }, { text: BTN_QUEUE, callback_data: 'menu:queue' }],
      [{ text: BTN_PLAN, callback_data: 'menu:plan' }, { text: BTN_CHECKLIST, callback_data: 'menu:checklist' }],
      [{ text: BTN_NEWTASK, callback_data: 'menu:newtask' }, { text: BTN_DIGEST, callback_data: 'menu:digest' }],
      [{ text: BTN_APPLY_FIXES, callback_data: 'menu:apply_fixes' }, { text: BTN_QUESTIONS, callback_data: 'menu:questions' }],
      [{ text: BTN_RELEASE_NOTIFY, callback_data: 'menu:release_notify' }, { text: BTN_STATS, callback_data: 'menu:stats' }],
      [{ text: BTN_ALLOW_HELP, callback_data: 'menu:allow_help' }, { text: BTN_STATUS, callback_data: 'menu:status' }],
      [{ text: BTN_HELP, callback_data: 'menu:help' }],
    ],
  };
}

function buildArticleBufferKeyboard_(dest) {
  const isProof = dest === 'proofread';
  return {
    inline_keyboard: [
      [
        { text: (isProof ? '⚪ ' : '🟢 ') + 'Редакция спарка', callback_data: 'art:dest:spark' },
        { text: (isProof ? '🟢 ' : '⚪ ') + 'Корректура', callback_data: 'art:dest:proofread' },
      ],
      [
        { text: '✅ Сохранить текст', callback_data: 'art:save' },
        { text: '❌ Отмена', callback_data: 'art:cancel' },
      ],
    ],
  };
}

function buildSavedArticleKeyboard_(fileId, isLayout, role) {
  const rows = [];
  if (canUseAction_(role, 'move')) {
    rows.push([isLayout
      ? { text: '📥 В «редакция спарка»', callback_data: 'mv:spark:' + fileId }
      : { text: '📤 В «На вёрстку»', callback_data: 'mv:layout:' + fileId }]);
  }
  if (canUseAction_(role, 'ready')) {
    rows.push([{ text: '✅ Готово к сборке (Льву)', callback_data: 'rdy:ask:' + fileId }]);
  }
  rows.push([{ text: '🖼 Подобрать фото', callback_data: 'photos_for:' + fileId }]);
  if (canUseAction_(role, 'queue') || canUseAction_(role, 'plan')) {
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
      [{ text: '✨ Обновление сайта', callback_data: 'post:type:site_update' }],
      [{ text: '📰 Новости ешивы', callback_data: 'post:type:news' }],
      [{ text: '📖 Новый выпуск', callback_data: 'post:type:new_issue' }],
      [{ text: '👀 Спойлер', callback_data: 'post:type:spoiler' }],
      [{ text: '❌ Отмена', callback_data: 'post:cancel' }],
    ],
  };
}

function buildPostInputKeyboard_() {
  return {
    inline_keyboard: [
      [{ text: '↩️ Выбрать другой тип', callback_data: 'menu:post' }],
      [{ text: '❌ Отмена', callback_data: 'post:cancel' }],
    ],
  };
}

function buildPostPreviewKeyboard_() {
  return {
    inline_keyboard: [
      [{ text: '🚀 Запустить черновик', callback_data: 'post:launch' }],
      [
        { text: '✏️ Изменить текст', callback_data: 'post:edit' },
        { text: '❌ Отмена', callback_data: 'post:cancel' },
      ],
    ],
  };
}

function buildPlanKeyboard_(articles) {
  const rows = (articles || []).slice(0, 20).map(function(art) {
    const shortTitle = art.title.length > 34 ? (art.title.slice(0, 33) + '…') : art.title;
    return [{ text: '✏️ ' + (art.num ? art.num + '. ' : '') + shortTitle, callback_data: 'plan:pick:' + art.rowNum }];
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

function tgDownloadFileBlob_(botToken, fileId, fallbackName) {
  const info = tgApi_(botToken, 'getFile', { file_id: fileId });
  if (!info || !info.ok || !info.result || !info.result.file_path) {
    throw new Error('Не удалось получить путь файла в Telegram getFile');
  }
  const downloadUrl = 'https://api.telegram.org/file/bot' + botToken + '/' + info.result.file_path;
  const resp = UrlFetchApp.fetch(downloadUrl, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) throw new Error('Ошибка скачивания файла: HTTP ' + resp.getResponseCode());
  const blob = resp.getBlob();
  if (fallbackName) blob.setName(fallbackName);
  return blob;
}

// ============================================================================
// Обработчики Telegram
// ============================================================================

function handleTelegramUpdate_(update) {
  const cfg = getConfig_();
  if (!cfg.botToken) return;
  if (update.callback_query) handleCallbackQuery_(update.callback_query, cfg);
  else if (update.message) handleMessage_(update.message, cfg);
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
  const role = access.role;
  const chatId = chat.id;
  const userKey = sender.id !== undefined ? String(sender.id) : String(chatId);
  const rawData = String(cb.data || '').trim();

  // Мысль дня АТО (доступно всем, включая читателей)
  if (rawData === 'wisdom:next') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_wisdom_next');
    sendWisdomCard_(cfg, chatId, null, userKey);
    return;
  }

  // Публичная роль reader
  if (rawData === 'reader:ask') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_reader_ask');
    setPendingAction_(userKey, 'reader_question');
    tgSendMessage_(
      cfg,
      chatId,
      'Напишите ваш вопрос или идею одним сообщением — я передам её редакции анонимно.\n\n' +
      '🔒 Редакция не видит, кто вы. Бот временно сохраняет технический адрес чата только чтобы один раз прислать вам ответ, и сразу удаляет его после ответа.',
      msg.message_id,
      buildReaderKeyboard_()
    );
    return;
  }
  if (rawData === 'reader:sub') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_reader_sub');
    try {
      const subscribed = toggleReleaseSubscription_(cfg, userKey);
      tgSendMessage_(
        cfg,
        chatId,
        subscribed
          ? '🔔 Вы подписаны! Пришлём 1 тихое уведомление, когда выйдет новый номер.'
          : '🔕 Подписка на уведомления о новом выпуске отключена.',
        msg.message_id,
        buildReaderKeyboard_()
      );
    } catch (err) {
      tgSendMessage_(cfg, chatId, 'Не удалось обновить подписку: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildReaderKeyboard_());
    }
    return;
  }

  // Подтверждение и чекин по задачам (доступно назначенным авторам)
  if (rawData.indexOf('task:ack:') === 0) {
    tgAnswerCallback_(cfg, cb.id, 'Принято!');
    setDebugBranch_('cb_task_ack');
    const rowNum = rawData.slice('task:ack:'.length);
    try {
      appendJournalNote_(cfg, rowNum, 'Принял (' + formatDateMoscow_() + ')');
      tgSendMessage_(cfg, chatId, '✅ Отлично, отметили в журнале, что вы приняли задачу.', msg.message_id);
    } catch (err) {
      tgSendMessage_(cfg, chatId, 'Не удалось отметить принятие: ' + (err && err.message ? err.message : String(err)), msg.message_id);
    }
    return;
  }
  if (rawData.indexOf('chk:') === 0) {
    tgAnswerCallback_(cfg, cb.id, 'Ответ записан');
    setDebugBranch_('cb_checkin');
    const parts = rawData.split(':');
    const rowNum = parts[1];
    const kind = parts[2];
    const labelMap = { ok: 'Успею', plus1: 'Нужен +1 день', help: 'Нужна помощь' };
    const lbl = labelMap[kind] || kind;
    try {
      appendJournalNote_(cfg, rowNum, 'Чекин (' + formatDateMoscow_() + '): ' + lbl);
      tgSendMessage_(cfg, chatId, 'Спасибо! Записали в журнал: ' + lbl + '.', msg.message_id);
    } catch (err) {
      tgSendMessage_(cfg, chatId, 'Не удалось записать чекин: ' + (err && err.message ? err.message : String(err)), msg.message_id);
    }
    return;
  }

  if (role === ROLE_READER) {
    setDebugBranch_('cb_reader_denied');
    tgAnswerCallback_(cfg, cb.id, 'Доступно только для редакции');
    return;
  }

  // Лента анонимных вопросов (только admin / editor)
  if (rawData.indexOf('q:') === 0) {
    if (!canUseAction_(role, 'questions')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    const parts = rawData.split(':');
    const qAct = parts[1] || '';
    if (qAct === 'page') {
      tgAnswerCallback_(cfg, cb.id, '');
      setDebugBranch_('cb_q_page');
      sendQuestionsFeed_(cfg, chatId, msg.message_id, Number(parts[2]) || 0, role);
      return;
    }
    if (qAct === 'take') {
      tgAnswerCallback_(cfg, cb.id, 'Взят в номер');
      setDebugBranch_('cb_q_take');
      try {
        const res = updateReaderQuestionStatus_(cfg, parts[2], 'Взят в номер');
        const replyHint = getQuestionReplyRoute_(res.rowNum)
          ? '\n(Если хотите ещё ответить читателю лично — нажмите «↩️ Ответить в ЛС» до того, как вопрос уйдёт из новых.)'
          : '';
        tgSendMessage_(
          cfg,
          chatId,
          '📥 Вопрос #' + res.rowNum + ' отмечен: «Взят в номер» и убран из новых.\nВ план статей он сам не добавляется — чтобы поручить ответ автору, нажмите «➕ Новая задача» (/newtask).' + replyHint,
          msg.message_id,
          buildMenuInlineKeyboard_(role)
        );
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка обновления вопроса: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    if (qAct === 'arch') {
      tgAnswerCallback_(cfg, cb.id, 'В архив');
      setDebugBranch_('cb_q_arch');
      try {
        const res = updateReaderQuestionStatus_(cfg, parts[2], 'В архиве');
        const hadRoute = deleteQuestionReplyRoute_(res.rowNum);
        tgSendMessage_(
          cfg,
          chatId,
          '🗄 Вопрос #' + res.rowNum + ' убран в архив (из списка новых скрыт, в таблице сохранён' + (hadRoute ? '; связь с чатом читателя удалена' : '') + ').',
          msg.message_id,
          buildMenuInlineKeyboard_(role)
        );
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка архивирования вопроса: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    if (qAct === 'reply') {
      tgAnswerCallback_(cfg, cb.id, '');
      setDebugBranch_('cb_q_reply');
      try {
        startQuestionReply_(cfg, chatId, msg.message_id, userKey, parts[2], role);
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка подготовки ответа: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    if (qAct === 'rsend') {
      tgAnswerCallback_(cfg, cb.id, 'Отправляю...');
      setDebugBranch_('cb_q_rsend');
      try {
        sendQuestionReply_(cfg, chatId, msg.message_id, userKey, parts[2], role);
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка отправки ответа: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    if (qAct === 'rcancel') {
      tgAnswerCallback_(cfg, cb.id, 'Отменено');
      setDebugBranch_('cb_q_rcancel');
      clearQuestionReplyState_(userKey, parts[2]);
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, '❌ Отправка анонимного ответа отменена.', msg.message_id, buildMenuInlineKeyboard_(role));
      return;
    }
    if (qAct === 'fwd') {
      tgAnswerCallback_(cfg, cb.id, '');
      setDebugBranch_('cb_q_fwd');
      sendQuestionForwardPicker_(cfg, chatId, msg.message_id, parts[2], role);
      return;
    }
    if (qAct === 'fwdto') {
      tgAnswerCallback_(cfg, cb.id, 'Пересылаю...');
      setDebugBranch_('cb_q_fwdto');
      try {
        forwardReaderQuestion_(cfg, chatId, msg.message_id, parts[2], parts[3], role);
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка пересылки вопроса: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }

  // Тихая рассылка о новом выпуске (только admin)
  if (rawData.indexOf('rn:') === 0) {
    if (!canUseAction_(role, 'release_notify')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    const parts = rawData.split(':');
    const rnAct = parts[1] || '';
    if (rnAct === 'cancel') {
      tgAnswerCallback_(cfg, cb.id, 'Отменено');
      setDebugBranch_('cb_rn_cancel');
      clearReleaseNotifyState_(userKey);
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, 'Рассылка отменена.', msg.message_id, buildMenuInlineKeyboard_(role));
      return;
    }
    if (rnAct === 'send') {
      tgAnswerCallback_(cfg, cb.id, 'Запускаю рассылку...');
      setDebugBranch_('cb_rn_send');
      setPendingAction_(userKey, '');
      executeReleaseNotify_(cfg, chatId, msg.message_id, userKey, parts.slice(2).join(':'), role);
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }

  // Подтверждение переноса «Готово к сборке (Льву)» (admin / editor)
  if (rawData.indexOf('rdy:') === 0) {
    if (!canUseAction_(role, 'ready')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    const parts = rawData.split(':');
    const rAct = parts[1] || '';
    if (rAct === 'cancel') {
      tgAnswerCallback_(cfg, cb.id, 'Отменено');
      setDebugBranch_('cb_rdy_cancel');
      tgSendMessage_(cfg, chatId, 'Перенос отменён.', msg.message_id, buildMenuInlineKeyboard_(role));
      return;
    }
    if (rAct === 'ask') {
      tgAnswerCallback_(cfg, cb.id, '');
      setDebugBranch_('cb_rdy_ask');
      sendReadyConfirm_(cfg, chatId, msg.message_id, parts.slice(2).join(':'), role);
      return;
    }
    if (rAct === 'go') {
      tgAnswerCallback_(cfg, cb.id, 'Переношу...');
      setDebugBranch_('cb_rdy_go');
      executeMoveToReady_(cfg, chatId, msg.message_id, parts.slice(2).join(':'), role);
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    return;
  }

  // Перемещение файла
  if (rawData.indexOf('mv:') === 0) {
    if (!canUseAction_(role, 'move')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    const parts = rawData.split(':');
    if (parts[1] === 'ready') {
      setDebugBranch_('cb_rdy_ask');
      sendReadyConfirm_(cfg, chatId, msg.message_id, parts.slice(2).join(':'), role);
      return;
    }
    setDebugBranch_('cb_move_' + parts[1]);
    handleMoveFile_(cfg, chatId, msg.message_id, parts.slice(2).join(':'), parts[1], role);
    return;
  }

  // Выбор автора для /newtask
  if (rawData.indexOf('nt:author:') === 0) {
    if (!canUseAction_(role, 'newtask')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_newtask_author');
    const targetId = rawData.slice('nt:author:'.length);
    CacheService.getScriptCache().put('tg_nt_author_' + userKey, targetId, PENDING_TTL_SECONDS);
    setPendingAction_(userKey, 'newtask_details');
    tgSendMessage_(
      cfg,
      chatId,
      'Отправьте задачу в формате:\nНазвание | Рубрика | Дедлайн (YYYY-MM-DD)\nПример: 20 Тевета | Даты этого месяца | 2026-12-25',
      msg.message_id,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  // План выпуска
  if (rawData.indexOf('plan:') === 0) {
    if (!canUseAction_(role, 'plan_status')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    const parts = rawData.split(':');
    if (parts[1] === 'pick') {
      setDebugBranch_('cb_plan_pick');
      const data = readJournalArticles_(cfg);
      const found = data.articles.find(function(a) { return String(a.rowNum) === String(parts[2]); });
      if (!found) {
        tgSendMessage_(cfg, chatId, 'Статья не найдена в журнале.', msg.message_id, buildPlanKeyboard_(data.articles));
        return;
      }
      tgSendMessage_(cfg, chatId, 'Выберите новый статус для:\n«' + found.title + '»\nТекущий: ' + found.status, msg.message_id, buildPlanStatusKeyboard_(found.rowNum));
      return;
    }
    if (parts[1] === 'set') {
      setDebugBranch_('cb_plan_set');
      const newStatus = STATUS_BY_CODE[parts[3]];
      if (!newStatus) return;
      try {
        const res = journalSetStatusByRow_(cfg, parts[2], newStatus);
        let note = '';
        if (res.siteExport && res.siteExport.synced) note = '\n🌐 Синхронизировано в Site_Export.';
        else if (res.siteExport && res.siteExport.reason === 'already_exists') note = '\n🌐 Уже есть в Site_Export.';
        else if (res.siteExport && res.siteExport.reason === 'no_pdf_link') note = '\nℹ️ Нет ссылки на PDF/Drive — в Site_Export не добавлено.';
        tgSendMessage_(cfg, chatId, '✅ Статус обновлён: «' + res.title + '» → ' + res.status + note, msg.message_id, buildMenuInlineKeyboard_(role));
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Ошибка обновления статуса: ' + (err && err.message ? err.message : String(err)), msg.message_id, buildMenuInlineKeyboard_(role));
      }
      return;
    }
    return;
  }

  // Выбор папки статьи: art:dest:spark / art:dest:proofread
  if (rawData.indexOf('art:dest:') === 0) {
    if (!canUseAction_(role, 'article')) {
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    const dest = rawData.slice('art:dest:'.length) === 'proofread' ? 'proofread' : 'spark';
    setArticleDest_(userKey, dest);
    tgAnswerCallback_(cfg, cb.id, dest === 'proofread' ? 'Папка: корректура' : 'Папка: редакция спарка');
    setDebugBranch_('cb_art_dest_' + dest);
    tgSendMessage_(
      cfg,
      chatId,
      'Папка выбрана: «' + (dest === 'proofread' ? 'корректура (чужие статьи — только орфография)' : 'редакция спарка (мой стиль)') + '».\nПришлите текст/файл/голосовое или нажмите «✅ Сохранить статью».',
      msg.message_id,
      buildArticleBufferKeyboard_(dest)
    );
    return;
  }

  if (rawData.indexOf('photos_for:') === 0) {
    if (!canUseAction_(role, 'photos')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_photos_for');
    handlePhotosForFile_(cfg, chatId, msg.message_id, rawData.slice('photos_for:'.length).trim(), role);
    return;
  }

  if (rawData === 'art:save') {
    if (!canUseAction_(role, 'article')) {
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

  if (rawData.indexOf('post:') === 0) {
    if (!canUseAction_(role, 'post')) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    const sub = rawData.slice(5);
    setDebugBranch_('cb_post_' + sub.replace(/:/g, '_'));
    if (sub === 'cancel') {
      tgAnswerCallback_(cfg, cb.id, 'Отменено');
      clearPostWizardState_(userKey);
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, 'Создание поста отменено.', msg.message_id, buildMenuInlineKeyboard_(role));
      return;
    }
    if (sub.indexOf('type:') === 0) {
      const mode = sub.slice('type:'.length);
      if (POST_WIZARD_TYPES[mode]) {
        tgAnswerCallback_(cfg, cb.id, POST_WIZARD_TYPES[mode].label);
        setPostWizardState_(userKey, { step: 'await_text', mode: mode, text: '' });
        setPendingAction_(userKey, 'post_wizard_text');
        sendPostPrompt_(cfg, chatId, msg.message_id, mode);
        return;
      }
    }
    if (sub === 'edit') {
      const wiz = getPostWizardState_(userKey);
      if (!wiz || !wiz.mode || !POST_WIZARD_TYPES[wiz.mode]) {
        tgAnswerCallback_(cfg, cb.id, 'Сессия истекла');
        clearPostWizardState_(userKey);
        setPendingAction_(userKey, '');
        sendPostMenu_(cfg, chatId, msg.message_id);
        return;
      }
      tgAnswerCallback_(cfg, cb.id, 'Введите новый текст');
      setPostWizardState_(userKey, { step: 'await_text', mode: wiz.mode, text: '' });
      setPendingAction_(userKey, 'post_wizard_text');
      sendPostPrompt_(cfg, chatId, msg.message_id, wiz.mode);
      return;
    }
    if (sub === 'launch') {
      const wiz = getPostWizardState_(userKey);
      if (!wiz || !wiz.mode || !POST_WIZARD_TYPES[wiz.mode] || !wiz.text) {
        tgAnswerCallback_(cfg, cb.id, 'Черновик не найден или истёк');
        clearPostWizardState_(userKey);
        setPendingAction_(userKey, '');
        sendPostMenu_(cfg, chatId, msg.message_id);
        return;
      }
      tgAnswerCallback_(cfg, cb.id, 'Запускаю черновик...');
      const mode = wiz.mode;
      const textToSend = wiz.text;
      clearPostWizardState_(userKey);
      setPendingAction_(userKey, '');
      launchPostWizardDraft_(cfg, chatId, msg.message_id, mode, textToSend, role);
      return;
    }
    // Совместимость со старыми кнопками post:article / post:date / post:site_update
    tgAnswerCallback_(cfg, cb.id, '');
    if (sub === 'article' || sub === 'date' || sub === 'site_update') {
      if (sub === 'site_update') {
        setPostWizardState_(userKey, { step: 'await_text', mode: 'site_update', text: '' });
        setPendingAction_(userKey, 'post_wizard_text');
      } else {
        setPendingAction_(userKey, 'post_' + sub);
      }
      sendPostPrompt_(cfg, chatId, msg.message_id, sub);
    } else {
      sendPostMenu_(cfg, chatId, msg.message_id);
    }
    return;
  }

  const action = rawData.toLowerCase().indexOf('menu:') === 0 ? rawData.toLowerCase().slice(5) : rawData.toLowerCase();
  if (action === 'article' || action === 'photos' || action === 'post' || action === 'queue' || action === 'plan' || action === 'checklist' || action === 'newtask' || action === 'digest' || action === 'apply_fixes' || action === 'proofread' || action === 'questions' || action === 'release_notify' || action === 'stats' || action === 'allow_help') {
    const perm = action === 'allow_help' ? 'allow' : action;
    if (!canUseAction_(role, perm)) {
      setDebugBranch_('cb_denied_role');
      tgAnswerCallback_(cfg, cb.id, 'Нет доступа для вашей роли');
      return;
    }
    tgAnswerCallback_(cfg, cb.id, '');
    clearPostWizardState_(userKey);
    clearReleaseNotifyState_(userKey);
    clearQuestionReplyState_(userKey);
    setPendingAction_(userKey, '');
    setDebugBranch_('cb_' + action);
    if (action === 'article') {
      clearArticleBuffer_(userKey);
      setArticleDest_(userKey, 'spark');
      setPendingAction_(userKey, 'article');
      sendArticlePrompt_(cfg, chatId, msg.message_id, 'spark');
    } else if (action === 'photos') {
      setPendingAction_(userKey, 'photos');
      sendPhotosPrompt_(cfg, chatId, msg.message_id, role);
    } else if (action === 'post') sendPostMenu_(cfg, chatId, msg.message_id);
    else if (action === 'queue') sendQueueOverview_(cfg, chatId, msg.message_id, role);
    else if (action === 'plan') sendPlanOverview_(cfg, chatId, msg.message_id);
    else if (action === 'checklist') sendChecklist_(cfg, chatId, msg.message_id, role);
    else if (action === 'newtask') sendNewTaskAuthorPicker_(cfg, chatId, msg.message_id, role);
    else if (action === 'digest') sendDigestWithPings_(cfg, chatId, msg.message_id, role);
    else if (action === 'apply_fixes') sendApplyFixesReport_(cfg, chatId, msg.message_id, role);
    else if (action === 'proofread') runProofreadWithGemini_(cfg, chatId, msg.message_id, role);
    else if (action === 'questions') sendQuestionsFeed_(cfg, chatId, msg.message_id, 0, role);
    else if (action === 'release_notify') { setPendingAction_(userKey, 'release_notify_text'); sendReleaseNotifyPrompt_(cfg, chatId, msg.message_id); }
    else if (action === 'stats') sendAudienceStats_(cfg, chatId, msg.message_id, role);
    else if (action === 'allow_help') sendAllowHelp_(cfg, chatId, msg.message_id, role);
    return;
  }
  if (action === 'help') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_help');
    sendHelp_(cfg, chatId, msg.message_id, role);
    return;
  }
  if (action === 'status') {
    tgAnswerCallback_(cfg, cb.id, '');
    setDebugBranch_('cb_status');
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
  const role = access.role;
  const chatId = chat.id;
  const msgId = msg.message_id;
  const userKey = sender.id !== undefined ? String(sender.id) : String(chatId);
  const doc = msg.document || null;
  const photoArr = (Array.isArray(msg.photo) && msg.photo.length) ? msg.photo : null;
  const voice = msg.voice || null;
  const caption = String(msg.caption || '').trim();
  const text = String(msg.text || '').trim();

  // Публичная роль reader: только анонимный вопрос и подписка на выпуск
  if (role === ROLE_READER) {
    if (getPendingAction_(userKey) === 'reader_question' && text && !text.startsWith('/')) {
      setDebugBranch_('reader_question_saved');
      setPendingAction_(userKey, '');
      try {
        saveReaderQuestion_(cfg, text, chatId);
        tgSendMessage_(
          cfg,
          chatId,
          '✅ Спасибо! Ваш вопрос сохранён анонимно.\nКогда редакция ответит, я пришлю ответ сюда в личку (и сразу удалю связь с вашим чатом).',
          msgId,
          buildReaderKeyboard_()
        );
      } catch (err) {
        tgSendMessage_(cfg, chatId, 'Не удалось сохранить вопрос: ' + (err && err.message ? err.message : String(err)), msgId, buildReaderKeyboard_());
      }
      return;
    }
    const rBtn = matchMenuButton_(text);
    if (rBtn === 'wisdom' || /^\/(?:wisdom|thought)(?:@\w+)?(?:\s|$)/i.test(text)) {
      setDebugBranch_('reader_wisdom');
      sendWisdomCard_(cfg, chatId, msgId, userKey);
      return;
    }
    if (rBtn === 'reader_ask' || /^\/start(?:@\w+)?\s+anon\b/i.test(text)) {
      setDebugBranch_('reader_ask_prompt');
      setPendingAction_(userKey, 'reader_question');
      tgSendMessage_(
        cfg,
        chatId,
        'Напишите ваш вопрос или идею одним сообщением — я передам её редакции анонимно.\n\n' +
        '🔒 Редакция не видит, кто вы. Бот временно сохраняет технический адрес чата только чтобы один раз прислать вам ответ, и сразу удаляет его после ответа.',
        msgId,
        buildReaderKeyboard_()
      );
      return;
    }
    if (rBtn === 'reader_sub') {
      setDebugBranch_('reader_sub_toggle');
      const sub = toggleReleaseSubscription_(cfg, userKey);
      tgSendMessage_(cfg, chatId, sub ? '🔔 Вы подписаны на уведомление о новом выпуске!' : '🔕 Подписка отключена.', msgId, buildReaderKeyboard_());
      return;
    }
    setDebugBranch_('reader_menu');
    sendReaderMenu_(cfg, chatId, msgId);
    return;
  }

  // Голосовое сообщение (voice)
  if (voice) {
    if (!canUseAction_(role, 'article')) {
      setDebugBranch_('denied_role_voice');
      denyRoleMessage_(cfg, chatId, msgId, role);
      return;
    }
    setDebugBranch_('voice_article');
    saveVoiceSubmission_(cfg, chatId, msgId, sender, voice, caption, role, userKey);
    return;
  }

  // Фото (сжатые изображения из Telegram): сохраняем ТОЛЬКО в режиме /article или с подписью /article,
  // чтобы случайные картинки не засоряли папки редакции
  if (photoArr) {
    if (!canUseAction_(role, 'article')) {
      setDebugBranch_('denied_role_photo');
      denyRoleMessage_(cfg, chatId, msgId, role);
      return;
    }
    const photoObj = photoArr[photoArr.length - 1];
    const pCapMatch = caption.match(/^\/article(?:@\w+)?(?:\s+([\s\S]*))?$/i);
    if (pCapMatch) {
      setDebugBranch_('photo_article_cmd');
      clearArticleBuffer_(userKey);
      setPendingAction_(userKey, '');
      savePhotoSubmission_(cfg, chatId, msgId, sender, photoObj, (pCapMatch[1] || '').trim(), role, getArticleDest_(userKey), false, userKey);
      return;
    }
    if (getPendingAction_(userKey) === 'article') {
      setDebugBranch_('photo_article_pending');
      savePhotoSubmission_(cfg, chatId, msgId, sender, photoObj, caption, role, getArticleDest_(userKey), true, userKey);
      return;
    }
    setDebugBranch_('photo_hint');
    tgSendMessage_(
      cfg,
      chatId,
      '📷 Чтобы сохранить фото в папку редакции, сначала нажмите «' + BTN_ARTICLE + '» или добавьте /article в подпись к фото.\n' +
      'Так случайные картинки не засоряют папки.',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return;
  }

  // Файл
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
      saveDocumentSubmission_(cfg, chatId, msgId, sender, doc, (capMatch[1] || '').trim(), role, getArticleDest_(userKey), userKey);
      return;
    }
    if (getPendingAction_(userKey) === 'article') {
      setDebugBranch_('doc_article_pending');
      clearArticleBuffer_(userKey);
      const ok = saveDocumentSubmission_(cfg, chatId, msgId, sender, doc, caption, role, getArticleDest_(userKey), userKey);
      if (ok) setPendingAction_(userKey, '');
      return;
    }
    setDebugBranch_('doc_hint');
    tgSendMessage_(cfg, chatId, 'Чтобы прислать файл статьи, нажмите «' + BTN_ARTICLE + '» или /article.', msgId, buildMenuInlineKeyboard_(role));
    return;
  }

  if (!text) return;

  // Команды
  const cmdMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (cmdMatch) {
    const cmd = cmdMatch[1].toLowerCase();
    const args = (cmdMatch[2] || '').trim();

    if (cmd === 'start' || cmd === 'menu') {
      setDebugBranch_('cmd_' + cmd);
      clearQuestionReplyState_(userKey);
      setPendingAction_(userKey, '');
      clearArticleBuffer_(userKey);
      sendMenu_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'help') { setDebugBranch_('cmd_help'); sendHelp_(cfg, chatId, msgId, role); return; }
    if (cmd === 'status') { setDebugBranch_('cmd_status'); sendStatus_(cfg, chatId, sender, msgId, role); return; }
    if (cmd === 'cancel') {
      setDebugBranch_('cmd_cancel');
      clearArticleBuffer_(userKey);
      clearPostWizardState_(userKey);
      clearReleaseNotifyState_(userKey);
      clearQuestionReplyState_(userKey);
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, 'Действие отменено.', msgId, buildMenuInlineKeyboard_(role));
      return;
    }
    if (cmd === 'done') {
      if (!canUseAction_(role, 'done')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_done');
      flushBufferedArticle_(cfg, chatId, msgId, sender, userKey, role);
      return;
    }
    if (cmd === 'article') {
      if (!canUseAction_(role, 'article')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      if (args) {
        setDebugBranch_('cmd_article_args');
        clearArticleBuffer_(userKey);
        setPendingAction_(userKey, '');
        saveTextSubmission_(cfg, chatId, msgId, sender, args, role, getArticleDest_(userKey));
      } else {
        setDebugBranch_('cmd_article_prompt');
        clearArticleBuffer_(userKey);
        setArticleDest_(userKey, 'spark');
        setPendingAction_(userKey, 'article');
        sendArticlePrompt_(cfg, chatId, msgId, 'spark');
      }
      return;
    }
    if (cmd === 'photos') {
      if (!canUseAction_(role, 'photos')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      if (args) { setDebugBranch_('cmd_photos_args'); runPhotoDispatch_(cfg, chatId, msgId, args, role); }
      else { setDebugBranch_('cmd_photos_prompt'); setPendingAction_(userKey, 'photos'); sendPhotosPrompt_(cfg, chatId, msgId, role); }
      return;
    }
    if (cmd === 'post') {
      if (!canUseAction_(role, 'post')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_post');
      handlePostCommand_(cfg, chatId, msgId, userKey, args, role);
      return;
    }
    if (cmd === 'queue') {
      if (!canUseAction_(role, 'queue')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_queue');
      sendQueueOverview_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'plan') {
      if (!canUseAction_(role, 'plan')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_plan');
      sendPlanOverview_(cfg, chatId, msgId);
      return;
    }
    if (cmd === 'checklist') {
      if (!canUseAction_(role, 'checklist')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_checklist');
      sendChecklist_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'newtask') {
      if (!canUseAction_(role, 'newtask')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_newtask');
      sendNewTaskAuthorPicker_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'digest') {
      if (!canUseAction_(role, 'digest')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_digest');
      sendDigestWithPings_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'apply_fixes') {
      if (!canUseAction_(role, 'apply_fixes')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_apply_fixes');
      sendApplyFixesReport_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'proofread') {
      if (!canUseAction_(role, 'proofread')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_proofread');
      runProofreadWithGemini_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'questions') {
      if (!canUseAction_(role, 'questions')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_questions');
      sendQuestionsFeed_(cfg, chatId, msgId, 0, role);
      return;
    }
    if (cmd === 'release_notify') {
      if (!canUseAction_(role, 'release_notify')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_release_notify');
      clearReleaseNotifyState_(userKey);
      setPendingAction_(userKey, 'release_notify_text');
      sendReleaseNotifyPrompt_(cfg, chatId, msgId);
      return;
    }
    if (cmd === 'wisdom' || cmd === 'thought') {
      setDebugBranch_('cmd_wisdom');
      sendWisdomCard_(cfg, chatId, msgId, userKey);
      return;
    }
    if (cmd === 'stats') {
      if (!canUseAction_(role, 'stats')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_stats');
      sendAudienceStats_(cfg, chatId, msgId, role);
      return;
    }
    if (cmd === 'allow') {
      if (!canUseAction_(role, 'allow')) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
      setDebugBranch_('cmd_allow');
      handleAllowCommand_(cfg, chatId, msgId, sender, args, role);
      return;
    }
    return;
  }

  // Текстовые кнопки reply-клавиатуры
  const btnAction = matchMenuButton_(text);
  if (btnAction) {
    const perm = btnAction === 'allow_help' ? 'allow' : btnAction;
    if (!canUseAction_(role, perm)) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'article') { clearArticleBuffer_(userKey); setArticleDest_(userKey, 'spark'); setPendingAction_(userKey, 'article'); sendArticlePrompt_(cfg, chatId, msgId, 'spark'); return; }
    if (btnAction === 'photos') { setPendingAction_(userKey, 'photos'); sendPhotosPrompt_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'post') { sendPostMenu_(cfg, chatId, msgId); return; }
    if (btnAction === 'queue') { sendQueueOverview_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'plan') { sendPlanOverview_(cfg, chatId, msgId); return; }
    if (btnAction === 'checklist') { sendChecklist_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'newtask') { sendNewTaskAuthorPicker_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'digest') { sendDigestWithPings_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'apply_fixes') { sendApplyFixesReport_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'proofread') { runProofreadWithGemini_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'questions') { sendQuestionsFeed_(cfg, chatId, msgId, 0, role); return; }
    if (btnAction === 'release_notify') { clearReleaseNotifyState_(userKey); setPendingAction_(userKey, 'release_notify_text'); sendReleaseNotifyPrompt_(cfg, chatId, msgId); return; }
    if (btnAction === 'wisdom') { sendWisdomCard_(cfg, chatId, msgId, userKey); return; }
    if (btnAction === 'stats') { sendAudienceStats_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'allow_help') { sendAllowHelp_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'help') { sendHelp_(cfg, chatId, msgId, role); return; }
    if (btnAction === 'status') { sendStatus_(cfg, chatId, sender, msgId, role); return; }
  }

  // Активные состояния ожидания
  const pending = getPendingAction_(userKey);
  if (pending === 'q_reply_text' && canUseAction_(role, 'questions')) {
    setDebugBranch_('pending_q_reply_preview');
    try {
      previewQuestionReply_(cfg, chatId, msgId, userKey, text, role);
    } catch (err) {
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, 'Ошибка подготовки ответа: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
    }
    return;
  }
  if (pending === 'release_notify_text' && canUseAction_(role, 'release_notify')) {
    const cleanRn = String(text || '').trim();
    if (cleanRn.length < 5) {
      tgSendMessage_(cfg, chatId, 'Текст слишком короткий — добавьте короткий анонс и ссылку на выпуск или нажмите «❌ Отмена».', msgId, {
        inline_keyboard: [[{ text: '❌ Отмена', callback_data: 'rn:cancel' }]],
      });
      return;
    }
    const nonce = 'rn_' + String(Date.now());
    setDebugBranch_('pending_rn_preview');
    setReleaseNotifyState_(userKey, { text: cleanRn.slice(0, 3000), nonce: nonce });
    setPendingAction_(userKey, '');
    sendReleaseNotifyPreview_(cfg, chatId, msgId, cleanRn.slice(0, 3000), nonce);
    return;
  }
  if (pending === 'newtask_details' && canUseAction_(role, 'newtask')) {
    setDebugBranch_('pending_newtask_details');
    setPendingAction_(userKey, '');
    handleNewTaskDetails_(cfg, chatId, msgId, userKey, text, role);
    return;
  }
  if (pending === 'photos' && canUseAction_(role, 'photos')) {
    setPendingAction_(userKey, '');
    runPhotoDispatch_(cfg, chatId, msgId, text, role);
    return;
  }
  if (pending === 'post_wizard_text' && canUseAction_(role, 'post')) {
    const wiz = getPostWizardState_(userKey);
    if (!wiz || !wiz.mode || !POST_WIZARD_TYPES[wiz.mode]) {
      clearPostWizardState_(userKey);
      setPendingAction_(userKey, '');
      tgSendMessage_(cfg, chatId, '⏳ Время ожидания истекло (15 мин). Выберите тип поста заново:', msgId, buildPostMenuKeyboard_());
      return;
    }
    const cleanText = String(text || '').trim();
    if (cleanText.length < 3) {
      tgSendMessage_(cfg, chatId, 'Текст слишком короткий — напишите суть поста в 1 коротком сообщении или нажмите «❌ Отмена».', msgId, buildPostInputKeyboard_());
      return;
    }
    setDebugBranch_('pending_post_wizard_preview');
    setPostWizardState_(userKey, { step: 'preview', mode: wiz.mode, text: cleanText.slice(0, 1500) });
    setPendingAction_(userKey, '');
    sendPostPreview_(cfg, chatId, msgId, wiz.mode, cleanText.slice(0, 1500));
    return;
  }
  if (pending === 'post_article' && canUseAction_(role, 'post')) {
    setPendingAction_(userKey, '');
    dispatchTgDrafts_(cfg, chatId, msgId, 'article', text, '', role);
    return;
  }
  if (pending === 'post_date' && canUseAction_(role, 'post')) {
    setPendingAction_(userKey, '');
    dispatchTgDrafts_(cfg, chatId, msgId, 'date', text, '', role);
    return;
  }
  if (pending === 'post_site_update' && canUseAction_(role, 'post')) {
    setPendingAction_(userKey, '');
    dispatchTgDrafts_(cfg, chatId, msgId, 'site_update', '', text, role);
    return;
  }
  if (pending === 'article' && canUseAction_(role, 'article')) {
    setDebugBranch_('article_buffer_add');
    const info = appendArticleBuffer_(userKey, text);
    const dest = getArticleDest_(userKey);
    if (!info.ok) {
      tgSendMessage_(cfg, chatId, 'Буфер заполнен. Нажмите «✅ Сохранить статью».', msgId, buildArticleBufferKeyboard_(dest));
      return;
    }
    tgSendMessage_(
      cfg,
      chatId,
      '➕ Часть ' + info.parts + ' добавлена (~' + info.words + ' слов, ' + info.totalChars + ' симв.).\n' +
      'Пришлите продолжение или нажмите «✅ Сохранить статью» (/done).',
      msgId,
      buildArticleBufferKeyboard_(dest)
    );
    return;
  }

  if (text.length < MIN_ARTICLE_TEXT_LEN) {
    setDebugBranch_('ignored_short_noise');
    return;
  }
  setDebugBranch_('hint_no_mode');
  sendMenu_(cfg, chatId, msgId, role);
}

// ============================================================================
// Экраны, отчёты и задачи
// ============================================================================

function sendMenu_(cfg, chatId, replyToMessageId, role) {
  if (role === ROLE_READER) { sendReaderMenu_(cfg, chatId, replyToMessageId); return; }
  const roleIntros = {
    author: 'Здесь можно быстро сдать текст, файл (PDF, Word), фото или голосовое в редакцию — и подобрать иллюстрации к статье.',
    smm: 'Здесь можно за пару кликов собрать черновик поста для канала и сайта — без ручных хэштегов.',
    editor: 'Здесь собрано всё для работы над выпуском: статьи, фото, правки, вопросы читателей, план и сроки.',
    admin: 'Полный пульт редакции: статьи и файлы, вопросы читателей, рассылка выпуска, статистика сайта, посты и доступы.',
  };
  const lines = [
    'Привет! Это редакционный помощник АТО (' + APP_VERSION + '). Ваша роль: ' + getRoleDisplayRu_(role) + '.',
    roleIntros[role] || '',
    '',
    'Нажмите нужную кнопку ниже. Короткая памятка «что для чего» — в кнопке «' + BTN_HELP + '».',
  ].filter(function(l, i) { return l !== '' || i === 2; });
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

function sendArticlePrompt_(cfg, chatId, replyToMessageId, dest) {
  const txt = [
    'Режим приёма открыт на 30 минут.',
    '1) Выберите папку ниже:',
    '• ✍️ Редакция спарка — ваш авторский текст',
    '• 🔎 Корректура — чужой текст (проверяем только ошибки)',
    '2) Пришлите что угодно из этого:',
    '• текст (можно несколькими сообщениями → потом нажмите «✅ Сохранить текст»)',
    '• файл: PDF, Word (.docx/.doc), .txt — сохранится сам сразу после отправки',
    '• фото — сохранится само (можно сразу несколько подряд)',
    '• голосовое сообщение — сохранится само (а при подключённой расшифровке станет текстом)',
    '',
    'Кнопка «✅ Сохранить текст» нужна только для обычного текста. Чтобы закрыть режим — «❌ Отмена».',
  ].join('\n');
  tgSendMessage_(cfg, chatId, txt, replyToMessageId, buildArticleBufferKeyboard_(dest || 'spark'));
}

function sendPhotosPrompt_(cfg, chatId, replyToMessageId, role) {
  tgSendMessage_(cfg, chatId, 'Пришлите название статьи или тему (напр.: 20 Тевета или 19 Кислева | ссылка):', replyToMessageId, buildMenuInlineKeyboard_(role));
}

function sendPostMenu_(cfg, chatId, replyToMessageId) {
  const lines = [
    '📣 Мастер постов АТО',
    'Выберите тип поста (хэштег подставится автоматически):',
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildPostMenuKeyboard_());
}

function sendPostPrompt_(cfg, chatId, replyToMessageId, mode) {
  const meta = POST_WIZARD_TYPES[mode];
  if (meta) {
    const lines = [
      meta.label + ' (хэштег: ' + meta.hashtag + ')',
      meta.hint,
      '',
      meta.example,
      '',
      'Можно отменить командой /cancel или кнопкой ниже.',
    ];
    tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildPostInputKeyboard_());
    return;
  }
  const msg = mode === 'article'
    ? '📰 Пришлите название или номер статьи для поста (напр.: 19 Кислева):'
    : '📅 Пришлите дату или тему для поста (напр.: 10 Тевета):';
  tgSendMessage_(cfg, chatId, msg, replyToMessageId, buildPostInputKeyboard_());
}

function sendPostPreview_(cfg, chatId, replyToMessageId, mode, postText) {
  const meta = POST_WIZARD_TYPES[mode] || { label: mode, hashtag: '' };
  const lines = [
    '📝 Предпросмотр черновика',
    'Тип: ' + meta.label,
    'Хэштег (подставится сам): ' + meta.hashtag,
    '',
    'Текст:',
    postText,
    '',
    'Запустить подготовку черновика?',
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildPostPreviewKeyboard_());
}

function sendChecklist_(cfg, chatId, replyToMessageId, role) {
  try {
    const data = readJournalArticles_(cfg);
    tgSendMessage_(cfg, chatId, buildChecklistText_(data), replyToMessageId, buildMenuInlineKeyboard_(role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка чеклиста: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

function sendDigestWithPings_(cfg, chatId, replyToMessageId, role) {
  try {
    const data = readJournalArticles_(cfg);
    const pings = sendSmartDeadlinePings_(cfg, data);
    const text = buildDeadlineDigestText_(data) +
      (pings.pingedCount ? ('\n\n📨 Личные пинги отправлены: ' + pings.pingedCount + '\n• ' + pings.pingedList.join('\n• ')) : '\n\nℹ️ Срочных пингов (≤2 дн.) сейчас нет.');
    tgSendMessage_(cfg, chatId, text, replyToMessageId, buildMenuInlineKeyboard_(role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка дайджеста: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

function sendApplyFixesReport_(cfg, chatId, replyToMessageId, role) {
  try {
    const res = runApplyFixesInProofreadFolder_(cfg);
    const lines = ['✅ Применение правок (было → стало) в «корректура (чужие статьи)»:', 'Всего применено: ' + res.totalFixes, ''];
    const kbRows = [];
    if (!res.files.length) {
      lines.push('В папке пока нет Google Docs.');
    } else {
      res.files.forEach(function(f) {
        lines.push('• ' + f.name + ': ' + f.count + ' прав.');
        if (f.id && canUseAction_(role, 'ready') && kbRows.length < 8) {
          const shortName = f.name.length > 26 ? (f.name.slice(0, 25) + '…') : f.name;
          kbRows.push([{ text: '✅ Готово к сборке (Льву): ' + shortName, callback_data: 'rdy:ask:' + f.id }]);
        }
      });
    }
    const menuRows = buildMenuInlineKeyboard_(role).inline_keyboard || [];
    tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, { inline_keyboard: kbRows.concat(menuRows) });
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка применения правок: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(role));
  }
}

function sendNewTaskAuthorPicker_(cfg, chatId, replyToMessageId, role) {
  const users = (cfg.usersList || []).filter(function(u) { return Boolean(u.userId); });
  if (!users.length) {
    tgSendMessage_(cfg, chatId, 'В Bot_Allowed_Users нет пользователей с числовым user_id.', replyToMessageId, buildMenuInlineKeyboard_(role));
    return;
  }
  const rows = users.slice(0, 20).map(function(u) {
    return [{ text: u.name + ' (' + u.role + ')', callback_data: 'nt:author:' + u.userId }];
  });
  rows.push([{ text: '⬅️ Назад в меню', callback_data: 'menu:home' }]);
  tgSendMessage_(cfg, chatId, '➕ Новая задача: выберите автора:', replyToMessageId, { inline_keyboard: rows });
}

function handleNewTaskDetails_(cfg, chatId, msgId, userKey, rawText, role) {
  const targetUserId = CacheService.getScriptCache().get('tg_nt_author_' + userKey) || '';
  const targetUser = (cfg.usersList || []).find(function(u) { return u.userId === targetUserId; });
  const parts = String(rawText || '').split('|').map(function(s) { return s.trim(); });
  const title = parts[0] || '';
  const rubric = parts[1] || '';
  const deadline = parts[2] || '';
  if (!title) {
    tgSendMessage_(cfg, chatId, 'Не указано название задачи. Повторите через /newtask.', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  const authorName = targetUser ? targetUser.name : targetUserId;
  const jRes = journalUpsertArticle_(cfg, title, authorName, '', 'В работе', rubric, deadline);
  if (jRes && jRes.ok && targetUserId) {
    const dmTxt = [
      '📌 Новая задача от редакции АТО:',
      'Статья: «' + title + '»',
      rubric ? ('Рубрика: ' + rubric) : '',
      deadline ? ('Дедлайн: ' + deadline) : '',
    ].filter(Boolean).join('\n');
    tgSendMessage_(cfg, targetUserId, dmTxt, null, {
      inline_keyboard: [[{ text: '✅ Принял', callback_data: 'task:ack:' + jRes.row }]],
    });
  }
  tgSendMessage_(
    cfg,
    chatId,
    '✅ Задача добавлена в журнал' + (jRes && jRes.row ? (' (строка #' + jRes.row + ')') : '') + ' и отправлена автору: ' + authorName + '.',
    msgId,
    buildMenuInlineKeyboard_(role)
  );
}

function sendPlanOverview_(cfg, chatId, replyToMessageId) {
  try {
    const data = readJournalArticles_(cfg);
    const lines = [
      '📊 План выпуска — Редакционный журнал (Тевет)',
      'Всего материалов: ' + data.total + ' · Готовность: ' + data.readinessPct + '%',
      '• Опубликовано: ' + data.counts['Опубликовано'],
      '• Готово: ' + data.counts['Готово'],
      '• На дизайне: ' + data.counts['На дизайне'],
      '• На редактуре: ' + data.counts['На редактуре'],
      '• В работе: ' + data.counts['В работе'],
      '• Черновик / Идея: ' + data.counts['Черновик / Идея'],
      '',
    ];
    data.articles.forEach(function(art) {
      lines.push((art.num ? art.num + '. ' : '') + art.title);
      lines.push('   ↳ ' + art.status + ' · ' + (art.author || 'без автора'));
    });
    lines.push('', 'Нажмите на статью ниже, чтобы сменить её статус:');
    tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildPlanKeyboard_(data.articles));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка чтения журнала: ' + (err && err.message ? err.message : String(err)), replyToMessageId, buildMenuInlineKeyboard_(ROLE_ADMIN));
  }
}

function sendStatus_(cfg, chatId, sender, replyToMessageId, role) {
  const uid = sender && sender.id !== undefined ? String(sender.id) : 'неизвестно';
  const uname = sender && sender.username ? '@' + sender.username : 'не задан';
  const lines = [
    'ℹ️ Статус АТО БОТ',
    'Версия: ' + APP_VERSION + ' (webhook <1 сек)',
    '',
    'Ваш Telegram ID: ' + uid,
    'Ваш username: ' + uname,
    'Ваша роль: ' + role + ' (' + getRoleLabel_(role) + ')',
    '',
    'TG_BOT_TOKEN: ' + (cfg.botToken ? '✅' : '❌'),
    'GITHUB_SYNC_PAT: ' + (cfg.ghToken ? '✅' : '❌'),
    'GEMINI_API_KEY: ' + (cfg.geminiApiKey ? '✅' : '⚠️ не задан'),
    'DESIGNER_USER_ID: ' + (cfg.designerUserId ? '✅' : '⚠️ не задан'),
    'Режим: ' + (isTestEnv_(cfg) ? '🧪 TEST' : 'PROD'),
    'Журнал Тевет: ' + (cfg.journalSheetId ? '✅ подключён' : '❌'),
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

function sendAllowHelp_(cfg, chatId, replyToMessageId, role) {
  const lines = [
    '👥 Как добавить или обновить доступ (только admin)',
    '• /allow 123456789 editor Имя — редактор',
    '• /allow @username author Имя — автор',
    '• /allow @username smm Имя — SMM',
    '',
    'Узнать свой Telegram ID человек может через /status.',
  ];
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

function sendHelp_(cfg, chatId, replyToMessageId, role) {
  if (role === ROLE_READER) { sendReaderMenu_(cfg, chatId, replyToMessageId); return; }
  let lines = [];
  if (role === ROLE_AUTHOR) {
    lines = [
      '❓ Что здесь есть (памятка для автора)',
      '',
      '• 📝 Прислать статью — главный способ сдать материал. Можно прислать:',
      '  — обычный текст (хоть в нескольких сообщениях подряд)',
      '  — файл: PDF, Word (.docx/.doc) или .txt',
      '  — фото (сначала нажмите кнопку или подпишите /article — так случайные картинки не засоряют папки)',
      '  — голосовое сообщение',
      '• 🖼 Подобрать фото — бот поможет найти картинки по теме статьи (например: «20 Тевета»).',
      '• ℹ️ Статус — покажет вашу роль и ваш Telegram ID.',
      '',
      'Команды: /article · /done · /photos · /cancel · /status',
    ];
  } else if (role === ROLE_SMM) {
    lines = [
      '❓ Что здесь есть (памятка для SMM)',
      '',
      '• 📣 Сделать пост — помощник в 3 простых шага:',
      '  1) Выбираете тип (Обновление сайта, Новости ешивы, Новый выпуск или Спойлер)',
      '  2) Пишете 1 короткое сообщение своими словами (что случилось, дата или ссылка)',
      '  3) Проверяете превью и нажимаете «🚀 Запустить черновик» — теги добавятся сами',
      '• ℹ️ Статус — покажет вашу роль и ваш Telegram ID.',
      '',
      'Команды: /post · /cancel · /status',
    ];
  } else if (role === ROLE_EDITOR) {
    lines = [
      '❓ Что здесь есть (памятка для редактора)',
      '',
      '• 📝 Прислать статью — принимает текст (частями), PDF, Word, фото и голосовые. Фото сохраняются только в режиме приёма или с подписью /article, чтобы лишнее не засоряло папки.',
      '• 🖼 Подобрать фото — ищет картинки по теме статьи.',
      '• 📂 Что в работе — последние файлы в папках редакции.',
      '• 📊 План выпуска — список статей, процент готовности и быстрая смена статуса.',
      '• ✅ Чеклист выпуска — что уже готово и чего ещё не хватает до сдачи номера.',
      '• ➕ Новая задача — назначить статью автору и отправить ему напоминание в личку.',
      '• ⏰ Дедлайны — сводка по горящим срокам (и пинги авторам, если срок близко).',
      '• ✅ Применить правки — автоматически заменяет пометки (было → стало) в текстах из папки «корректура» и даёт кнопку «Готово к сборке (Льву)».',
      '• ❓ Вопросы — свежие анонимные вопросы от читателей: «↩️ Ответить в ЛС» (анонимный ответ читателю от имени бота с удалением связи), «Взять в номер» (пометить для выпуска, без автозадачи), «В архив» (скрыть, сохранив в таблице) или «Переслать» (сотруднику в личку).',
      '• ℹ️ Статус — ваша роль и Telegram ID.',
      '',
      'Команды: /article · /done · /photos · /queue · /plan · /checklist · /newtask · /digest · /apply_fixes · /questions · /cancel',
    ];
  } else {
    lines = [
      '❓ Что здесь есть (памятка для администратора)',
      '',
      '• 📝 Прислать статью — принимает текст (частями), PDF, Word, фото и голосовые. Фото сохраняются только в режиме приёма или с подписью /article — случайные картинки не засоряют папки.',
      '• 🖼 Подобрать фото — подбор картинок по теме статьи.',
      '• 📣 Сделать пост — пошаговая сборка черновика для канала (без ручных тегов).',
      '• 📂 Что в работе / 📊 План выпуска / ✅ Чеклист выпуска — быстрый обзор папок, статусов и готовности номера.',
      '• ➕ Новая задача / ⏰ Дедлайны — назначить работу автору и проверить горящие сроки.',
      '• ✅ Применить правки — применяет (было → стало) в «корректуре» и даёт кнопку «Готово к сборке (Льву)» с подтверждением и уведомлением дизайнеру.',
      '• ❓ Вопросы — анонимные вопросы читателей: «↩️ Ответить в ЛС» (анонимно от имени бота с удалением связи), «Взять в номер» (пометить для выпуска, без автозадачи), «В архив» (скрыть, сохранив в таблице) или «Переслать» (в личку сотруднику).',
      '• 🔔 Рассылка выпуска — тихое уведомление подписчикам о новом номере с превью и защитой от повтора.',
      '• 📈 Статистика сайта — сводка по читателям (без личных ID и скрытых профилей).',
      '• 👥 Добавить доступ — как выдать роль участнику команды.',
      '',
      'Команды: /article · /photos · /post · /queue · /plan · /checklist · /newtask · /digest · /apply_fixes · /proofread · /questions · /release_notify · /stats · /allow · /status',
    ];
  }
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

function listRecentFilesInFolder_(folderId, limit) {
  const out = [];
  const it = DriveApp.getFolderById(folderId).getFiles();
  while (it.hasNext()) {
    const f = it.next();
    out.push({ name: f.getName(), url: f.getUrl(), updatedMs: f.getLastUpdated().getTime(), updatedStr: formatDateTimeShort_(f.getLastUpdated()) });
  }
  out.sort(function(a, b) { return b.updatedMs - a.updatedMs; });
  return out.slice(0, limit || 5);
}

function sendQueueOverview_(cfg, chatId, replyToMessageId, role) {
  const sections = [
    { label: '📥 редакция спарка', id: cfg.sparkFolderId },
    { label: '🔎 корректура (чужие статьи)', id: cfg.proofreadFolderId },
    { label: '📤 На вёрстку', id: cfg.layoutFolderId },
    { label: '✅ Готово к сборке (Льву)', id: cfg.readyFolderId },
  ];
  const lines = ['📂 Что сейчас в работе (по 5 последних файлов):', ''];
  sections.forEach(function(sec) {
    lines.push(sec.label + ':');
    try {
      const files = listRecentFilesInFolder_(sec.id, 5);
      if (!files.length) lines.push('  (пусто)');
      else files.forEach(function(f, idx) { lines.push('  ' + (idx + 1) + '. ' + f.name + (f.updatedStr ? ' (' + f.updatedStr + ')' : '') + '\n     ' + f.url); });
    } catch (err) {
      lines.push('  ⚠️ ошибка чтения: ' + (err && err.message ? err.message : String(err)));
    }
    lines.push('');
  });
  tgSendMessage_(cfg, chatId, lines.join('\n'), replyToMessageId, buildMenuInlineKeyboard_(role));
}

// ============================================================================
// Сохранение текста, файлов и голосовых сообщений
// ============================================================================

function setLastSavedFileNote_(userKey, fileName) {
  if (!userKey || !fileName) return;
  try {
    CacheService.getScriptCache().put('tg_last_saved_' + String(userKey), String(fileName).slice(0, 120), 900);
  } catch (e) {}
}

function getLastSavedFileNote_(userKey) {
  try {
    return CacheService.getScriptCache().get('tg_last_saved_' + String(userKey)) || '';
  } catch (e) {
    return '';
  }
}

function setSavingFileFlag_(userKey, active) {
  if (!userKey) return;
  try {
    const c = CacheService.getScriptCache();
    const k = 'tg_saving_' + String(userKey);
    if (active) c.put(k, '1', 30);
    else c.remove(k);
  } catch (e) {}
}

function isSavingFileFlag_(userKey) {
  try {
    return Boolean(CacheService.getScriptCache().get('tg_saving_' + String(userKey)));
  } catch (e) {
    return false;
  }
}

function flushBufferedArticle_(cfg, chatId, msgId, sender, userKey, role) {
  const parts = getArticleBuffer_(userKey);
  if (!parts.length) {
    if (isSavingFileFlag_(userKey)) {
      tgSendMessage_(
        cfg,
        chatId,
        '⏳ Файл или фото сейчас сохраняется на Диск — подождите пару секунд, ссылка придёт сама.',
        msgId,
        buildMenuInlineKeyboard_(role)
      );
      return;
    }
    const lastSaved = getLastSavedFileNote_(userKey);
    if (lastSaved) {
      setPendingAction_(userKey, '');
      tgSendMessage_(
        cfg,
        chatId,
        '✅ Всё готово — файл «' + lastSaved + '» уже сохранён выше (дополнительного текста в буфере нет).',
        msgId,
        buildMenuInlineKeyboard_(role)
      );
      return;
    }
    tgSendMessage_(cfg, chatId, 'Буфер текста пуст — сначала пришлите текст статьи (а файлы, фото и голосовые сохраняются сами).', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  const ok = saveTextSubmission_(cfg, chatId, msgId, sender, parts.join('\n\n').trim(), role, getArticleDest_(userKey));
  if (ok) {
    clearArticleBuffer_(userKey);
    setPendingAction_(userKey, '');
  }
}

function saveTextSubmission_(cfg, chatId, msgId, sender, plainText, role, selectedDest) {
  try {
    const textBody = String(plainText || '').trim();
    if (textBody.length < MIN_ARTICLE_TEXT_LEN) {
      tgSendMessage_(cfg, chatId, 'Текст слишком короткий (меньше ' + MIN_ARTICLE_TEXT_LEN + ' симв.).', msgId, buildMenuInlineKeyboard_(role));
      return false;
    }
    const hashHex = sha256Hex_(textBody);
    if (isDuplicateContent_(hashHex)) {
      tgSendMessage_(cfg, chatId, 'Эта статья уже была недавно сохранена (дубликат).', msgId, buildMenuInlineKeyboard_(role));
      return true;
    }
    const dateStr = formatDateMoscow_();
    const authorDisplay = getDisplayAuthorName_(sender, cfg);
    const authorSlug = sanitizeFilenamePart_(authorDisplay, 'АТО', 30);
    const routing = resolveDestination_(textBody, cfg, selectedDest);
    const firstLine = textBody.split('\n')[0].trim();
    const fileName = dateStr + '_' + authorSlug + '_' + sanitizeFilenamePart_(firstLine, 'article', 55) + '.txt';
    const file = DriveApp.getFolderById(routing.folderId).createFile(Utilities.newBlob(textBody, 'text/plain; charset=UTF-8', fileName));
    markContentProcessed_(hashHex);

    const journalStatus = routing.isLayout ? 'На дизайне' : 'На редактуре';
    const jRes = journalUpsertArticle_(cfg, firstLine, authorDisplay, file.getUrl(), journalStatus);
    const lines = [
      '✅ Принято в «' + routing.folderName + '»',
      'Объём: ' + countWords_(textBody) + ' слов · ' + textBody.length + ' симв. (' + formatPrintEstimate_(textBody.length) + ')',
      'Файл: ' + fileName,
      file.getUrl(),
    ];
    if (jRes && jRes.ok) lines.push('📒 Журнал Тевет: строка #' + jRes.row + ' → ' + jRes.status);
    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), routing.isLayout, role));
    return true;
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка сохранения статьи: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
    return false;
  }
}

function saveDocumentSubmission_(cfg, chatId, msgId, sender, doc, captionText, role, selectedDest, userKey) {
  setSavingFileFlag_(userKey, true);
  try {
    const dateStr = formatDateMoscow_();
    const authorDisplay = getDisplayAuthorName_(sender, cfg);
    const authorSlug = sanitizeFilenamePart_(authorDisplay, 'АТО', 30);
    const routing = resolveDestination_(captionText, cfg, selectedDest);
    const originalName = doc.file_name || 'article.txt';
    const baseName = originalName.replace(/\.[^.]+$/, '');
    const extMatch = originalName.match(/(\.[A-Za-z0-9]{1,10})$/);
    const extLower = extMatch ? extMatch[1].toLowerCase() : '';
    const isImageDoc = /^image\//i.test(String(doc.mime_type || '')) || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].indexOf(extLower) !== -1;
    const finalName = dateStr + '_' + authorSlug + '_' + sanitizeFilenamePart_(baseName, 'file', 50) + (extMatch ? extMatch[1] : '');
    const blob = tgDownloadFileBlob_(cfg.botToken, doc.file_id, finalName);
    const bytes = blob.getBytes();
    const hashHex = sha256Hex_(bytes);
    if (isDuplicateContent_(hashHex)) {
      tgSendMessage_(cfg, chatId, 'Этот файл уже был недавно сохранён (дубликат).', msgId, buildMenuInlineKeyboard_(role));
      return true;
    }
    const file = DriveApp.getFolderById(routing.folderId).createFile(blob).setName(finalName);
    markContentProcessed_(hashHex);
    setLastSavedFileNote_(userKey, finalName);
    const lines = [
      (isImageDoc ? '🖼 Изображение сохранено в «' : '✅ Принято в «') + routing.folderName + '»',
      'Файл: ' + finalName,
      file.getUrl(),
    ];
    if (!isImageDoc) {
      const jRes = journalUpsertArticle_(cfg, baseName, authorDisplay, file.getUrl(), routing.isLayout ? 'На дизайне' : 'На редактуре');
      if (jRes && jRes.ok) lines.push('📒 Журнал Тевет: строка #' + jRes.row + ' → ' + jRes.status);
    }
    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), routing.isLayout, role));
    return true;
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка сохранения файла: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
    return false;
  } finally {
    setSavingFileFlag_(userKey, false);
  }
}

function savePhotoSubmission_(cfg, chatId, msgId, sender, photoObj, captionText, role, selectedDest, keepOpen, userKey) {
  setSavingFileFlag_(userKey, true);
  try {
    const dateStr = formatDateMoscow_();
    const authorDisplay = getDisplayAuthorName_(sender, cfg);
    const authorSlug = sanitizeFilenamePart_(authorDisplay, 'АТО', 30);
    const routing = resolveDestination_(captionText, cfg, selectedDest);
    const nameHint = captionText ? sanitizeFilenamePart_(captionText, 'img', 40) : String(msgId || Date.now());
    const finalName = dateStr + '_' + authorSlug + '_photo_' + nameHint + '.jpg';
    const blob = tgDownloadFileBlob_(cfg.botToken, photoObj.file_id, finalName);
    const bytes = blob.getBytes();
    const hashHex = sha256Hex_(bytes);
    if (isDuplicateContent_(hashHex)) {
      tgSendMessage_(cfg, chatId, 'Это фото уже было недавно сохранено (дубликат).', msgId, buildMenuInlineKeyboard_(role));
      return true;
    }
    const file = DriveApp.getFolderById(routing.folderId).createFile(blob).setName(finalName);
    markContentProcessed_(hashHex);
    setLastSavedFileNote_(userKey, finalName);
    const lines = [
      '📷 Фото сохранено в «' + routing.folderName + '»',
      'Файл: ' + finalName,
      file.getUrl(),
    ];
    if (keepOpen) {
      lines.push('', 'Можете прислать ещё фото/файл или нажать «❌ Отмена» (/cancel), чтобы закрыть режим приёма.');
    }
    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), routing.isLayout, role));
    return true;
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка сохранения фото: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
    return false;
  } finally {
    setSavingFileFlag_(userKey, false);
  }
}

function saveVoiceSubmission_(cfg, chatId, msgId, sender, voice, captionText, role, userKey) {
  setSavingFileFlag_(userKey, true);
  try {
    const dateStr = formatDateMoscow_();
    const authorDisplay = getDisplayAuthorName_(sender, cfg);
    const authorSlug = sanitizeFilenamePart_(authorDisplay, 'АТО', 30);
    // Черновики голосовых всегда складываются в «редакция спарка» (на тесте — TEST_спарк)
    const sparkFolder = DriveApp.getFolderById(cfg.sparkFolderId);
    const audioName = dateStr + '_' + authorSlug + '_voice_' + String(msgId || Date.now()) + '.ogg';
    const blob = tgDownloadFileBlob_(cfg.botToken, voice.file_id, audioName);
    const audioFile = sparkFolder.createFile(blob).setName(audioName);

    const lines = ['🎙 Голосовое сохранено в «редакция спарка»:', audioFile.getUrl()];
    let targetFileId = audioFile.getId();
    if (cfg.geminiApiKey) {
      try {
        const b64 = Utilities.base64Encode(blob.getBytes());
        const prompt =
          'Расшифруй это голосовое сообщение в чистый русский текст с правильной пунктуацией и абзацами. ' +
          'СТРОГО без искажения смысла, без переписывания стиля, без выдумывания деталей и без комментариев от себя.';
        const transcript = callGeminiText_(cfg, [
          { text: prompt },
          { inlineData: { mimeType: voice.mime_type || 'audio/ogg', data: b64 } },
        ]);
        if (transcript) {
          const docName = dateStr + '_' + authorSlug + '_черновик_голос_' + String(msgId || Date.now());
          const doc = DocumentApp.create(docName);
          doc.getBody().setText(transcript);
          doc.saveAndClose();
          const docFile = DriveApp.getFileById(doc.getId());
          docFile.moveTo(sparkFolder);
          targetFileId = docFile.getId();
          const excerpt = transcript.length > 350 ? (transcript.slice(0, 349).trim() + '…') : transcript;
          lines.push('📝 Черновик (Google Doc): ' + docFile.getUrl());
          lines.push('', 'Отрывок:', excerpt);
        } else {
          lines.push('⚠️ Gemini вернул пустую расшифровку — аудио сохранено.');
        }
      } catch (tErr) {
        lines.push('⚠️ Расшифровка не удалась: ' + (tErr && tErr.message ? tErr.message : String(tErr)));
      }
    } else {
      lines.push('ℹ️ Для авторасшифровки голосовых в Google Doc нужен GEMINI_API_KEY в Script Properties / секретах Worker.');
    }
    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(targetFileId, false, role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка сохранения голосового: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  } finally {
    setSavingFileFlag_(userKey, false);
  }
}

function handleMoveFile_(cfg, chatId, msgId, fileId, target, role) {
  try {
    const file = DriveApp.getFileById(fileId);
    const isToLayout = target === 'layout';
    const destId = isToLayout ? cfg.layoutFolderId : cfg.sparkFolderId;
    const destName = isToLayout ? 'На вёрстку' : 'редакция спарка';
    file.moveTo(DriveApp.getFolderById(destId));
    const newStatus = isToLayout ? 'На дизайне' : 'На редактуре';
    const jRes = journalUpdateStatusByTitle_(cfg, cleanArticleTitleFromFileName_(file.getName()), newStatus, file.getId());
    const lines = ['📂 Перенесено в «' + destName + '»', 'Файл: ' + file.getName(), file.getUrl()];
    if (jRes && jRes.ok) lines.push('📒 Журнал Тевет: строка #' + jRes.row + ' → ' + jRes.status);
    tgSendMessage_(cfg, chatId, lines.join('\n'), msgId, buildSavedArticleKeyboard_(file.getId(), isToLayout, role));
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Не удалось перенести файл: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

function handlePhotosForFile_(cfg, chatId, msgId, fileId, role) {
  try {
    const file = DriveApp.getFileById(fileId);
    runPhotoDispatch_(cfg, chatId, msgId, cleanArticleTitleFromFileName_(file.getName()) || file.getName(), role);
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка получения имени файла: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

// ============================================================================
// GitHub Actions & /allow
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
    return { title: s.replace(url, '').trim() || url, source: url };
  }
  return { title: s, source: '' };
}

function runPhotoDispatch_(cfg, chatId, msgId, rawArgs, role) {
  const parsed = parsePhotoArgs_(rawArgs);
  if (!parsed.title) {
    tgSendMessage_(cfg, chatId, 'Укажите название статьи, например: /photos 19 Кислева', msgId, buildMenuInlineKeyboard_(role));
    return;
  }
  dispatchGithubWorkflow_(cfg, chatId, msgId, FIND_PHOTOS_WORKFLOW, {
    article_title: parsed.title,
    article_source: parsed.source || parsed.title,
    rubric: 'Авто',
    photo_count: '6',
  }, '🖼 Запустил подбор фото для «' + parsed.title + '».', role);
}

function handlePostCommand_(cfg, chatId, msgId, _userKey, args, role) {
  if (!args) { sendPostMenu_(cfg, chatId, msgId); return; }
  const m = args.match(/^(article|date|site_update|news|new_issue|spoiler)(?:\s+([\s\S]*))?$/i);
  if (!m) { sendPostMenu_(cfg, chatId, msgId); return; }
  const mode = m[1].toLowerCase();
  const rest = (m[2] || '').trim();
  if (POST_WIZARD_TYPES[mode]) {
    if (!rest) {
      setPostWizardState_(_userKey, { step: 'await_text', mode: mode, text: '' });
      setPendingAction_(_userKey, 'post_wizard_text');
      sendPostPrompt_(cfg, chatId, msgId, mode);
      return;
    }
    launchPostWizardDraft_(cfg, chatId, msgId, mode, rest, role);
    return;
  }
  dispatchTgDrafts_(cfg, chatId, msgId, mode, rest, '', role);
}

function launchPostWizardDraft_(cfg, chatId, msgId, mode, rawText, role) {
  const meta = POST_WIZARD_TYPES[mode];
  const label = meta ? meta.shortLabel : mode;
  const hashtag = meta ? meta.hashtag : '';
  const cleanText = String(rawText || '').trim();
  const notesWithTag = hashtag && cleanText.indexOf(hashtag) === -1
    ? (cleanText + '\n' + hashtag)
    : cleanText;
  logPostWizardEvent_({ mode: mode, hashtag: hashtag, len: cleanText.length, role: role, status: 'dispatching' });
  dispatchTgDrafts_(cfg, chatId, msgId, mode, '', notesWithTag, role, label);
}

function dispatchTgDrafts_(cfg, chatId, msgId, postMode, articleQuery, updateNotes, role, labelOverride) {
  const labels = {
    article: 'пост к статье',
    date: 'пост к дате',
    site_update: 'обновление сайта',
    news: 'новости ешивы',
    new_issue: 'новый выпуск',
    spoiler: 'спойлер',
  };
  const label = labelOverride || labels[postMode] || postMode;
  const preview = articleQuery || updateNotes;
  const shortPreview = preview.length > 140 ? (preview.slice(0, 139) + '…') : preview;
  const ok = dispatchGithubWorkflow_(cfg, chatId, msgId, TG_DRAFTS_WORKFLOW, {
    post_mode: postMode || 'auto',
    article_query: articleQuery || '',
    update_notes: updateNotes || '',
    force_resend: 'false',
  }, '📣 Запустил черновик (' + label + ')' + (shortPreview ? ': «' + shortPreview + '»' : '') + '.', role);
  if (ok === false && (postMode === 'news' || postMode === 'new_issue' || postMode === 'spoiler')) {
    logPostWizardEvent_({ mode: postMode, role: role, status: 'dispatch_failed' });
  } else if (ok === true) {
    logPostWizardEvent_({ mode: postMode, role: role, status: 'dispatched' });
  }
}

function dispatchGithubWorkflow_(cfg, chatId, msgId, workflowFile, inputs, successPrefix, role) {
  if (!cfg.ghToken) {
    tgSendMessage_(
      cfg,
      chatId,
      '⚠️ Не задан GITHUB_SYNC_PAT в Script Properties (Настройки проекта → Свойства скрипта).\nДобавьте токен с правом Actions: Read and write, и кнопка заработает.',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return false;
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
      return true;
    }
    let ghMsg = '';
    try {
      const bodyText = resp.getContentText() || '';
      const parsed = bodyText ? JSON.parse(bodyText) : null;
      ghMsg = parsed && parsed.message ? String(parsed.message) : bodyText.slice(0, 200);
    } catch (e) {
      ghMsg = '';
    }
    let hint = '';
    if (code === 422) {
      hint = '\nПодсказка: проверьте входные параметры (inputs / post_mode) в .github/workflows/' + workflowFile + '.';
    } else if (code === 401 || code === 403) {
      hint = '\nПодсказка: проверьте права GITHUB_SYNC_PAT (Actions: Read and write).';
    } else if (code === 404) {
      hint = '\nПодсказка: убедитесь, что файл .github/workflows/' + workflowFile + ' существует в ветке main.';
    }
    tgSendMessage_(
      cfg,
      chatId,
      'Не удалось запустить ' + workflowFile + ' (HTTP ' + code + ').' + (ghMsg ? '\nGitHub: ' + ghMsg : '') + hint,
      msgId,
      buildMenuInlineKeyboard_(role)
    );
    return false;
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка вызова GitHub API: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
    return false;
  }
}

function handleAllowCommand_(cfg, chatId, msgId, _sender, args, role) {
  if (role !== ROLE_ADMIN) { denyRoleMessage_(cfg, chatId, msgId, role); return; }
  if (!args) { sendAllowHelp_(cfg, chatId, msgId, role); return; }
  const parts = args.split(/\s+/);
  const target = parts[0];
  let roleArg = ROLE_AUTHOR;
  let nameStart = 1;
  if (parts.length > 1 && VALID_ROLES[parts[1].toLowerCase()]) {
    roleArg = parts[1].toLowerCase();
    nameStart = 2;
  }
  const nameArg = parts.slice(nameStart).join(' ').trim();
  try {
    const res = upsertAllowedUser_(cfg, target, roleArg, nameArg);
    tgSendMessage_(
      cfg,
      chatId,
      '✅ ' + (res.updated ? 'Обновлён' : 'Добавлен') + ' в Bot_Allowed_Users: ' + (res.userId || res.username) +
      ' · роль: ' + res.role + ' (' + getRoleLabel_(res.role) + ')' + (res.name ? ' · ' + res.name : '') + '\nКеш сброшен.',
      msgId,
      buildMenuInlineKeyboard_(role)
    );
  } catch (err) {
    tgSendMessage_(cfg, chatId, 'Ошибка обновления Bot_Allowed_Users: ' + (err && err.message ? err.message : String(err)), msgId, buildMenuInlineKeyboard_(role));
  }
}

function handleLegacyUpload_(payload) {
  const cfg = getConfig_();
  const folderId = payload.folderId || cfg.sparkFolderId;
  const fileName = String(payload.fileName || 'article.txt');
  const mimeType = payload.mimeType || 'application/octet-stream';
  const blob = payload.contentBase64
    ? Utilities.newBlob(Utilities.base64Decode(payload.contentBase64), mimeType, fileName)
    : Utilities.newBlob(String(payload.content || ''), 'text/plain; charset=UTF-8', fileName);
  const file = DriveApp.getFolderById(folderId).createFile(blob);
  return jsonOutput_({ ok: true, fileId: file.getId(), fileName: file.getName(), url: file.getUrl(), folderId: folderId });
}
