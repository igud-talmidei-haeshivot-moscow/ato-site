/**
 * АТО БОТ — Cloudflare Worker (edge-прокси перед gas_article_intake.gs v6.2_ux).
 *
 * Зачем:
 * - Мгновенный HTTP 200 OK для Telegram (без 302-редиректов Apps Script и ложных ретраев).
 * - Ответ ~50–150 мс прямо с edge Cloudflare на /start, /menu, /help, /status, cb:menu:allow_help,
 *   а также прямой запуск GitHub Actions для /photos <тема> и /post <режим> <текст>.
 * - Всё, что требует Google Drive, Google Sheets или буферизации статей, проксируется в
 *   GAS_WEB_APP_URL внутри ctx.waitUntil().
 *
 * Переменные / Secrets в Cloudflare Worker (Settings -> Variables and Secrets):
 * - TG_BOT_TOKEN      (Secret, обязательно)  — токен бота от @BotFather
 * - GAS_WEB_APP_URL   (Text, обязательно)    — URL .../exec вашего Apps Script Web App
 * - GITHUB_SYNC_PAT   (Secret, опционально)  — PAT с правом Actions: Read and write
 * - GITHUB_REPOSITORY (Text, опционально)    — по умолчанию "igud-talmidei-haeshivot-moscow/ato-site"
 * - TG_WEBHOOK_SECRET (Secret, опционально)  — секрет для X-Telegram-Bot-Api-Secret-Token и ?setup=
 * - ADMIN_IDS         (Text, опционально)    — ID админов через запятую, по умолчанию "8799770197"
 * - ROLE_MAP          (Text, опционально)    — JSON-карта ролей, напр. {"123":"author","456":"smm","789":"editor"}
 */

const DEFAULT_REPO = 'igud-talmidei-haeshivot-moscow/ato-site';
const READ_CACHE_TTL_MS = 45000; // 45 сек read-through кэш для queue/plan/status/checklist
const READ_CACHE = new Map();

function getReadCache(key) {
  const entry = READ_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() > entry.exp) {
    READ_CACHE.delete(key);
    return null;
  }
  return entry.val;
}

function setReadCache(key, val, ttlMs = READ_CACHE_TTL_MS) {
  READ_CACHE.set(key, { val, exp: Date.now() + ttlMs });
}

function invalidateReadCache(prefixes = ['queue:', 'plan:', 'checklist:', 'status:']) {
  for (const k of READ_CACHE.keys()) {
    if (prefixes.some((pf) => k.startsWith(pf))) READ_CACHE.delete(k);
  }
}

function isReadOnlyCommand(cmd) {
  return cmd === 'queue' || cmd === 'plan' || cmd === 'checklist' || cmd === 'status';
}

function isMutatingCallback(data) {
  return (
    data.startsWith('mv:') ||
    data.startsWith('rdy:') ||
    data.startsWith('q:') ||
    data.startsWith('rn:') ||
    data.startsWith('plan:set:') ||
    data === 'art:save' ||
    data.startsWith('nt:') ||
    data.startsWith('chk:') ||
    data.startsWith('task:ack:') ||
    data === 'menu:apply_fixes' ||
    data === 'menu:proofread' ||
    data === 'menu:release_notify' ||
    data === 'reader:sub'
  );
}
const DEFAULT_ADMIN_IDS = '8799770197';
const FIND_PHOTOS_WORKFLOW = 'find-photos.yml';
const TG_DRAFTS_WORKFLOW = 'tg-drafts.yml';

const BTN_ARTICLE = '📝 Прислать статью';
const BTN_PHOTOS = '🖼 Подобрать фото';
const BTN_POST = '📣 Сделать пост';
const BTN_QUEUE = '📂 Что в работе';
const BTN_PLAN = '📊 План выпуска';
const BTN_DIGEST = '⏰ Дедлайны';
const BTN_QUESTIONS = '❓ Вопросы';
const BTN_RELEASE_NOTIFY = '🔔 Рассылка выпуска';
const BTN_STATS = '📈 Статистика сайта';
const BTN_ALLOW_HELP = '👥 Добавить доступ';
const BTN_STATUS = 'ℹ️ Статус';
const BTN_HELP = '❓ Как пользоваться';

const ROLE_LABELS_RU = {
  admin: 'Администратор',
  editor: 'Редактор',
  author: 'Автор',
  smm: 'SMM',
};

const VALID_ROLES = new Set(['admin', 'editor', 'author', 'smm']);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Health check
    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(`ok (ato-tg-worker, cache=${READ_CACHE.size})`, {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    // 1-click webhook setup: GET /?setup=<TG_WEBHOOK_SECRET>
    if (request.method === 'GET' && url.searchParams.has('setup')) {
      const provided = url.searchParams.get('setup') || '';
      const expected = (env.TG_WEBHOOK_SECRET || '').trim();
      if (expected && provided !== expected) {
        return new Response('forbidden', { status: 403 });
      }
      if (!env.TG_BOT_TOKEN) {
        return new Response('missing TG_BOT_TOKEN', { status: 500 });
      }
      const webhookUrl = `${url.origin}/`;
      const payload = {
        url: webhookUrl,
        allowed_updates: ['message', 'callback_query'],
        drop_pending_updates: true,
      };
      if (expected) {
        payload.secret_token = expected;
      }
      const res = await tgApi(env.TG_BOT_TOKEN, 'setWebhook', payload);
      return new Response(JSON.stringify({ ok: true, webhookUrl, telegram: res }), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }

    if (request.method !== 'POST') {
      return new Response('ok (ato-tg-worker)', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    // Optional secret token verification from Telegram
    const expectedSecret = (env.TG_WEBHOOK_SECRET || '').trim();
    if (expectedSecret) {
      const headerSecret = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
      if (headerSecret !== expectedSecret) {
        return new Response('forbidden', { status: 403 });
      }
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response('ok', { status: 200 });
    }

    // Instant 200 OK to Telegram — zero 302 redirects, zero retries.
    if (update && typeof update === 'object' && (update.message || update.callback_query)) {
      ctx.waitUntil(
        handleUpdate(update, env).catch((err) => {
          console.error('Worker handleUpdate error:', err);
        })
      );
    }

    return new Response('ok', { status: 200 });
  },
};

function parseAdminIds(env) {
  const raw = (env.ADMIN_IDS || DEFAULT_ADMIN_IDS).trim();
  const out = new Set();
  for (const part of raw.split(/[,;\s]+/)) {
    const id = part.trim();
    if (/^-?\d+$/.test(id)) out.add(id);
  }
  return out;
}

function parseRoleMap(env) {
  const raw = (env.ROLE_MAP || '').trim();
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return {};
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
      const role = String(v || '').trim().toLowerCase();
      if (VALID_ROLES.has(role)) clean[String(k).trim()] = role;
    }
    return clean;
  } catch {
    return {};
  }
}

function resolveEdgeRole(sender, env) {
  if (!sender || typeof sender !== 'object') return null;
  const uid = sender.id !== undefined ? String(sender.id).trim() : '';
  if (!uid) return null;
  if (parseAdminIds(env).has(uid)) return 'admin';
  const roleMap = parseRoleMap(env);
  if (roleMap[uid]) return roleMap[uid];
  return null;
}

function buildMenuKeyboard(role) {
  if (role === 'smm') {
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
  if (role === 'author') {
    return {
      inline_keyboard: [
        [
          { text: BTN_ARTICLE, callback_data: 'menu:article' },
          { text: BTN_PHOTOS, callback_data: 'menu:photos' },
        ],
        [
          { text: BTN_STATUS, callback_data: 'menu:status' },
          { text: BTN_HELP, callback_data: 'menu:help' },
        ],
      ],
    };
  }
  if (role === 'editor') {
    return {
      inline_keyboard: [
        [
          { text: BTN_ARTICLE, callback_data: 'menu:article' },
          { text: BTN_PHOTOS, callback_data: 'menu:photos' },
        ],
        [
          { text: BTN_QUEUE, callback_data: 'menu:queue' },
          { text: BTN_PLAN, callback_data: 'menu:plan' },
        ],
        [
          { text: BTN_DIGEST, callback_data: 'menu:digest' },
          { text: BTN_QUESTIONS, callback_data: 'menu:questions' },
        ],
        [
          { text: BTN_STATUS, callback_data: 'menu:status' },
          { text: BTN_HELP, callback_data: 'menu:help' },
        ],
      ],
    };
  }
  return {
    inline_keyboard: [
      [
        { text: BTN_ARTICLE, callback_data: 'menu:article' },
        { text: BTN_PHOTOS, callback_data: 'menu:photos' },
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
        { text: BTN_QUESTIONS, callback_data: 'menu:questions' },
        { text: BTN_STATS, callback_data: 'menu:stats' },
      ],
      [
        { text: BTN_RELEASE_NOTIFY, callback_data: 'menu:release_notify' },
        { text: BTN_ALLOW_HELP, callback_data: 'menu:allow_help' },
      ],
      [
        { text: BTN_STATUS, callback_data: 'menu:status' },
        { text: BTN_HELP, callback_data: 'menu:help' },
      ],
    ],
  };
}

function buildHelpText(role) {
  if (role === 'author') {
    return [
      '❓ Что здесь есть (памятка для автора)',
      '',
      '• 📝 Прислать статью — главный способ сдать материал. Можно прислать:',
      '  — обычный текст (хоть в нескольких сообщениях подряд)',
      '  — файл: PDF, Word (.docx/.doc) или .txt',
      '  — фото (сначала нажмите кнопку или подпишите /article — так случайные картинки не засоряют папки)',
      '  — голосовое сообщение',
      '• 🖼 Подобрать фото — найдёт картинки по теме статьи (напр.: «20 Тевета»).',
      '• ℹ️ Статус — покажет вашу роль и ваш Telegram ID.',
      '',
      'Команды: /article · /done · /photos · /cancel · /status',
    ].join('\n');
  }
  if (role === 'smm') {
    return [
      '❓ Что здесь есть (памятка для SMM)',
      '',
      '• 📣 Сделать пост — помощник в 3 простых шага:',
      '  1) Выбираете тип (Обновление сайта, Новости ешивы, Новый выпуск или Спойлер)',
      '  2) Пишете 1 короткое сообщение своими словами (что случилось, дата или ссылка)',
      '  3) Проверяете превью и нажимаете «🚀 Запустить черновик» — теги добавятся сами',
      '• ℹ️ Статус — покажет вашу роль и ваш Telegram ID.',
      '',
      'Команды: /post · /cancel · /status',
    ].join('\n');
  }
  if (role === 'editor') {
    return [
      '❓ Что здесь есть (памятка для редактора)',
      '',
      '• 📝 Прислать статью — принимает текст (частями), PDF, Word, фото и голосовые. Фото сохраняются только в режиме приёма или с подписью /article, чтобы лишнее не засоряло папки.',
      '• 🖼 Подобрать фото — ищет картинки по теме статьи.',
      '• 📂 Что в работе — последние файлы в папках редакции.',
      '• 📊 План выпуска — список статей, процент готовности и быстрая смена статуса.',
      '• ⏰ Дедлайны — сводка по горящим срокам.',
      '• ✅ Применить правки — заменяет (было → стало) в «корректуре» и даёт кнопку «Готово к сборке (Льву)».',
      '• ❓ Вопросы — свежие анонимные вопросы от читателей.',
      '• ℹ️ Статус — ваша роль и Telegram ID.',
    ].join('\n');
  }
  return [
    '❓ Что здесь есть (памятка для администратора)',
    '',
    '• 📝 Прислать статью — текст (частями), PDF, Word, фото и голосовые. Фото принимаются только в режиме приёма или с подписью /article, чтобы случайные картинки не засоряли папки.',
    '• 🖼 Подобрать фото — подбор картинок по теме статьи.',
    '• 📣 Сделать пост — пошаговая сборка черновика для канала (без ручных тегов).',
    '• 📂 Что в работе / 📊 План выпуска / ⏰ Дедлайны — обзор папок, статусов и сроков.',
    '• ❓ Вопросы — анонимные вопросы читателей (в номер, в архив или переслать автору).',
    '• 🔔 Рассылка выпуска — тихое уведомление подписчикам о новом номере с превью.',
    '• 📈 Статистика сайта — сводка по читателям (без личных ID и скрытых профилей).',
    '• 👥 Добавить доступ — выдать роль участнику команды (/allow).',
  ].join('\n');
}

function buildStatusText(sender, role, env) {
  const uid = sender && sender.id !== undefined ? String(sender.id) : 'неизвестно';
  const uname = sender && sender.username ? `@${sender.username}` : 'не задан';
  const roleLabel = role ? `${role} (${ROLE_LABELS_RU[role] || role})` : 'проверяется через Sheets';
  return [
    'ℹ️ Статус АТО БОТ',
    'Режим: Cloudflare Worker (<100ms)',
    '',
    `Ваш Telegram ID: ${uid}`,
    `Ваш username: ${uname}`,
    `Ваша роль: ${roleLabel}`,
    '',
    `TG_BOT_TOKEN: ${env.TG_BOT_TOKEN ? '✅' : '❌'}`,
    `GAS_WEB_APP_URL: ${env.GAS_WEB_APP_URL ? '✅' : '❌'}`,
    `GITHUB_SYNC_PAT: ${env.GITHUB_SYNC_PAT ? '✅ (edge-запуск активен)' : '⚠️ не задан (через GAS)'}`,
  ].join('\n');
}

function buildAllowHelpText() {
  return [
    '👥 Как добавить или обновить доступ (только admin)',
    '',
    'Скопируйте и отправьте команду:',
    '• /allow 123456789 editor Имя — редактор',
    '• /allow @username author Имя — автор',
    '• /allow @username smm Имя — SMM',
    '',
    'Узнать свой Telegram ID человек может, нажав «ℹ️ Статус» (/status).',
  ].join('\n');
}

function parsePhotoArgs(raw) {
  const s = String(raw || '').trim();
  if (!s) return { title: '', source: '' };
  if (s.includes('|')) {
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

async function tgApi(token, method, payload) {
  const resp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  try {
    return await resp.json();
  } catch {
    return { ok: false, status: resp.status };
  }
}

async function sendMessage(env, chatId, text, replyToMessageId, replyMarkup) {
  const payload = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  };
  if (replyToMessageId) payload.reply_to_message_id = replyToMessageId;
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return tgApi(env.TG_BOT_TOKEN, 'sendMessage', payload);
}

async function answerCallback(env, callbackQueryId, text = '') {
  const payload = { callback_query_id: callbackQueryId };
  if (text) payload.text = text;
  return tgApi(env.TG_BOT_TOKEN, 'answerCallbackQuery', payload);
}

async function dispatchGithubWorkflow(env, chatId, msgId, workflowFile, inputs, successPrefix, role) {
  const repo = (env.GITHUB_REPOSITORY || DEFAULT_REPO).trim();
  const endpoint = `https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/dispatches`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_SYNC_PAT}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'ato-tg-cloudflare-worker/1.0',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main', inputs: inputs || {} }),
  });

  const actionsUrl = `https://github.com/${repo}/actions/workflows/${workflowFile}`;
  if (resp.status === 204 || (resp.status >= 200 && resp.status < 300)) {
    return sendMessage(
      env,
      chatId,
      `${successPrefix}\nСтатус: ${actionsUrl}`,
      msgId,
      buildMenuKeyboard(role)
    );
  }
  const errText = (await resp.text()).slice(0, 200);
  return sendMessage(
    env,
    chatId,
    `Не удалось запустить ${workflowFile} (HTTP ${resp.status}).\n${errText}`,
    msgId,
    buildMenuKeyboard(role)
  );
}

async function forwardToGas(update, env) {
  if (!env.GAS_WEB_APP_URL) {
    console.error('GAS_WEB_APP_URL is not configured');
    return;
  }
  await fetch(env.GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(update),
    redirect: 'follow',
  });
}

async function handleUpdate(update, env) {
  if (!env.TG_BOT_TOKEN) {
    console.error('TG_BOT_TOKEN is not configured');
    return;
  }

  // 1. Callback queries
  if (update.callback_query) {
    const cb = update.callback_query;
    const msg = cb.message || {};
    const chat = msg.chat || {};
    const sender = cb.from || {};

    if (chat.type !== 'private') return; // silently ignore groups/channels

    const data = String(cb.data || '').trim();
    const role = resolveEdgeRole(sender, env);

    // Unknown user -> forward to GAS (Bot_Allowed_Users is source of truth)
    if (!role) {
      await forwardToGas(update, env);
      return;
    }

    if (data === 'menu:status') {
      const ck = `status:${sender.id || chat.id}:${role}`;
      let statusText = getReadCache(ck);
      if (!statusText) {
        statusText = buildStatusText(sender, role, env);
        setReadCache(ck, statusText);
      }
      await Promise.all([
        answerCallback(env, cb.id),
        sendMessage(env, chat.id, statusText, msg.message_id, buildMenuKeyboard(role)),
      ]);
      return;
    }
    if (data === 'menu:help') {
      await Promise.all([
        answerCallback(env, cb.id),
        sendMessage(env, chat.id, buildHelpText(role), msg.message_id, buildMenuKeyboard(role)),
      ]);
      return;
    }
    if (data === 'menu:home') {
      const intro = [
        `Привет! Это редакционный помощник АТО. Ваша роль: ${ROLE_LABELS_RU[role] || role}.`,
        `Выберите действие ниже — подробная инструкция есть в кнопке «${BTN_HELP}».`,
      ].join('\n');
      await Promise.all([
        answerCallback(env, cb.id),
        sendMessage(env, chat.id, intro, msg.message_id, buildMenuKeyboard(role)),
      ]);
      return;
    }
    if (data === 'menu:allow_help') {
      if (role !== 'admin') {
        await answerCallback(env, cb.id, 'Нет доступа для вашей роли');
        return;
      }
      await Promise.all([
        answerCallback(env, cb.id),
        sendMessage(env, chat.id, buildAllowHelpText(), msg.message_id, buildMenuKeyboard(role)),
      ]);
      return;
    }

    if (isMutatingCallback(data)) {
      invalidateReadCache();
    }
    // Read-through cache marker for queue/plan/checklist
    const roMap = { 'menu:queue': 'queue', 'menu:plan': 'plan', 'menu:checklist': 'checklist' };
    if (roMap[data]) {
      setReadCache(`${roMap[data]}:${role}:ts`, Date.now());
    }
    // All stateful / Drive / Sheets callbacks -> answer spinner immediately + forward to GAS
    await Promise.all([
      answerCallback(env, cb.id),
      forwardToGas(update, env),
    ]);
    return;
  }

  // 2. Messages
  if (update.message) {
    const msg = update.message;
    const chat = msg.chat || {};
    const sender = msg.from || {};

    if (chat.type !== 'private') return; // silently ignore groups/channels

    const text = String(msg.text || '').trim();
    const role = resolveEdgeRole(sender, env);

    // Unknown user -> forward to GAS so Bot_Allowed_Users stays single source of truth
    if (!role) {
      await forwardToGas(update, env);
      return;
    }

    const cmdMatch = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
    if (cmdMatch) {
      const cmd = cmdMatch[1].toLowerCase();
      const args = (cmdMatch[2] || '').trim();

      if (cmd === 'status') {
        const ck = `status:${sender.id || chat.id}:${role}`;
        let statusText = getReadCache(ck);
        if (!statusText) {
          statusText = buildStatusText(sender, role, env);
          setReadCache(ck, statusText);
        }
        await sendMessage(env, chat.id, statusText, msg.message_id, buildMenuKeyboard(role));
        return;
      }
      if (cmd === 'start' || cmd === 'menu') {
        const intro = [
          `Привет! Это редакционный помощник АТО. Ваша роль: ${ROLE_LABELS_RU[role] || role}.`,
          `Выберите действие ниже — подробная инструкция есть в кнопке «${BTN_HELP}».`,
        ].join('\n');
        await sendMessage(env, chat.id, intro, msg.message_id, buildMenuKeyboard(role));
        return;
      }
      if (cmd === 'help') {
        await sendMessage(env, chat.id, buildHelpText(role), msg.message_id, buildMenuKeyboard(role));
        return;
      }

      // Direct Edge dispatch: /photos <title> [| url]
      if (cmd === 'photos' && args && env.GITHUB_SYNC_PAT && (role === 'admin' || role === 'editor' || role === 'author')) {
        const parsed = parsePhotoArgs(args);
        if (parsed.title) {
          await dispatchGithubWorkflow(
            env,
            chat.id,
            msg.message_id,
            FIND_PHOTOS_WORKFLOW,
            {
              article_title: parsed.title,
              article_source: parsed.source || parsed.title,
              rubric: 'Авто',
              photo_count: '6',
            },
            `🖼 Запустил подбор фото для «${parsed.title}».`,
            role
          );
          return;
        }
      }

      // Direct Edge dispatch: /post article|date|site_update <text>
      if (cmd === 'post' && args && env.GITHUB_SYNC_PAT && (role === 'admin' || role === 'smm')) {
        const pm = args.match(/^(article|date|site_update)\s+([\s\S]+)$/i);
        if (pm) {
          const postMode = pm[1].toLowerCase();
          const rest = pm[2].trim();
          const labels = {
            article: 'пост к статье',
            date: 'пост к дате',
            site_update: 'анонс обновления сайта',
          };
          await dispatchGithubWorkflow(
            env,
            chat.id,
            msg.message_id,
            TG_DRAFTS_WORKFLOW,
            {
              post_mode: postMode,
              article_query: postMode === 'site_update' ? '' : rest,
              update_notes: postMode === 'site_update' ? rest : '',
              force_resend: 'false',
            },
            `📣 Запустил черновик (${labels[postMode] || postMode}): «${rest}».`,
            role
          );
          return;
        }
      }
    }

    if (cmdMatch) {
      const c = cmdMatch[1].toLowerCase();
      if (isReadOnlyCommand(c)) {
        setReadCache(`${c}:${role}:ts`, Date.now());
      } else if (['article', 'done', 'allow', 'newtask', 'apply_fixes', 'proofread', 'release_notify'].includes(c)) {
        invalidateReadCache();
      }
    } else if (msg.voice || msg.document || msg.photo) {
      invalidateReadCache();
    }
    // Everything involving Drive / Sheets / buffers / interactive state -> GAS
    await forwardToGas(update, env);
  }
}
