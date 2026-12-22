const STATIC_CACHE = "ato-static-v16";
const DATA_CACHE = "ato-data-v1";
const AUDIO_CACHE = "ato-audio-v1";
const OFFLINE_CACHE = "ato-offline-v1";
const MAX_AUDIO_CACHE_ITEMS = 20;

const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css?v=20261221-8",
  "./app.js?v=20261221-8",
  "./data/quiz.json",
  "./data/nigunim_catalog.json",
  "./data/quote_cards/manifest.json",
  "./data/hebrew_course_data.js?v=20261221-8",
  "./hebrew_course.js?v=20261221-8",
  "./logo.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png",
  "./manifest.json"
];

async function trimCache(cache, maxItems) {
  const keys = await cache.keys();
  if (keys.length <= maxItems) return;
  const toDelete = keys.slice(0, keys.length - maxItems);
  await Promise.all(toDelete.map((key) => cache.delete(key)));
}

async function cacheOfflineUrls(urls, replyPort) {
  const cache = await caches.open(OFFLINE_CACHE);
  const uniqueUrls = Array.from(new Set((Array.isArray(urls) ? urls : []).filter(Boolean)));
  const total = uniqueUrls.length;
  let done = 0;
  let savedCount = 0;

  for (const rawUrl of uniqueUrls) {
    let ok = false;
    try {
      const targetUrl = new URL(rawUrl, self.location.href);
      const isSameOrigin = targetUrl.origin === self.location.origin;
      const req = isSameOrigin
        ? new Request(targetUrl.href, { cache: "no-store" })
        : new Request(targetUrl.href, { mode: "cors" });

      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === "opaque")) {
          await cache.put(targetUrl.href, res.clone());
          ok = true;
        }
      } catch (_) {
        if (!isSameOrigin) {
          const opaqueRes = await fetch(new Request(targetUrl.href, { mode: "no-cors" }));
          if (opaqueRes) {
            await cache.put(targetUrl.href, opaqueRes.clone());
            ok = true;
          }
        }
      }
    } catch (_) {
      ok = false;
    }

    done += 1;
    if (ok) savedCount += 1;
    if (replyPort) {
      replyPort.postMessage({
        type: "ATO_OFFLINE_PROGRESS",
        done,
        total,
        savedCount,
        currentUrl: rawUrl,
        ok
      });
    }
  }

  const allKeys = await cache.keys();
  return { total, savedCount, cachedEntries: allKeys.length };
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const allowedCaches = new Set([STATIC_CACHE, DATA_CACHE, AUDIO_CACHE, OFFLINE_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (!allowedCaches.has(key) ? caches.delete(key) : null))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0] ? event.ports[0] : null;

  if (data.type === "ATO_SAVE_OFFLINE") {
    event.waitUntil(
      cacheOfflineUrls(data.urls || [], port)
        .then((summary) => {
          if (port) port.postMessage({ type: "ATO_OFFLINE_DONE", ok: true, ...summary });
        })
        .catch((err) => {
          if (port) port.postMessage({ type: "ATO_OFFLINE_DONE", ok: false, error: String(err && err.message || "offline_failed") });
        })
    );
    return;
  }

  if (data.type === "ATO_CLEAR_OFFLINE") {
    event.waitUntil(
      caches.delete(OFFLINE_CACHE)
        .then((deleted) => {
          if (port) port.postMessage({ type: "ATO_OFFLINE_CLEARED", ok: true, deleted });
        })
        .catch(() => {
          if (port) port.postMessage({ type: "ATO_OFFLINE_CLEARED", ok: false });
        })
    );
    return;
  }

  if (data.type === "ATO_OFFLINE_STATUS") {
    event.waitUntil(
      caches.open(OFFLINE_CACHE)
        .then((cache) => cache.keys())
        .then((keys) => {
          if (port) port.postMessage({ type: "ATO_OFFLINE_STATUS_RESULT", count: keys.length });
        })
        .catch(() => {
          if (port) port.postMessage({ type: "ATO_OFFLINE_STATUS_RESULT", count: 0 });
        })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Никогда не перехватываем API (Worker /api/*, Apps Script, Telegram, аналитику)
  if (
    url.pathname.startsWith("/api/") ||
    url.hostname.endsWith(".workers.dev") ||
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("telegram.org") ||
    url.hostname.includes("yandex.") ||
    url.hostname.includes("mc.yandex.")
  ) {
    return;
  }

  // 1. Локальные MP3-файлы нигунов (Cache-First с ограничением до 20 последних треков + проверка offline-кэша)
  if (url.origin === self.location.origin && url.pathname.includes("/audio/")) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) {
          const touchCopy = cached.clone();
          event.waitUntil(
            cache.delete(req)
              .then(() => cache.put(req, touchCopy))
              .then(() => trimCache(cache, MAX_AUDIO_CACHE_ITEMS))
              .catch(() => {})
          );
          return cached;
        }
        const offlineCache = await caches.open(OFFLINE_CACHE);
        const offlineCached = await offlineCache.match(req);
        if (offlineCached) return offlineCached;

        const networkRes = await fetch(req);
        if (networkRes && networkRes.status === 200) {
          await cache.put(req, networkRes.clone());
          await trimCache(cache, MAX_AUDIO_CACHE_ITEMS);
        }
        return networkRes;
      })
    );
    return;
  }

  // 2. Динамические данные: CSV Google Sheets и API Hebcal (Network-First + fallback на DATA_CACHE и OFFLINE_CACHE)
  if (
    url.hostname.includes("docs.google.com") ||
    url.hostname.includes("hebcal.com")
  ) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
          const offlineCache = await caches.open(OFFLINE_CACHE);
          const offlineMatch = await offlineCache.match(req, { ignoreVary: true });
          if (offlineMatch) return offlineMatch;
          const cached = await cache.match(req, { ignoreVary: true });
          if (cached) return cached;
          throw err;
        }
      })
    );
    return;
  }

  // 3. Каркас приложения (HTML, CSS, JS, logo, manifest, data/quiz.json) — Network-First + офлайн-кэш
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(new Request(req.url, { cache: "no-cache" }));
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
          const offlineCache = await caches.open(OFFLINE_CACHE);
          const offlineMatch = await offlineCache.match(req, { ignoreSearch: req.mode === "navigate" });
          if (offlineMatch) return offlineMatch;
          const cached = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
          if (cached) return cached;
          if (req.mode === "navigate") {
            return (await offlineCache.match("./index.html")) || cache.match("./index.html");
          }
          throw err;
        }
      })
    );
    return;
  }

  // 4. Внешние документы, сохранённые вручную в офлайн-кэш («В дорогу»)
  event.respondWith(
    fetch(req).catch(async (err) => {
      const offlineCache = await caches.open(OFFLINE_CACHE);
      const offlineMatch = await offlineCache.match(req, { ignoreVary: true });
      if (offlineMatch) return offlineMatch;
      throw err;
    })
  );
});
