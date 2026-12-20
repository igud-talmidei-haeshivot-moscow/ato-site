// ================= ЗАФИКСИРОВАННЫЕ ССЫЛКИ =================
const ARTICLES_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=0&single=true&output=csv";
const ISSUES_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=103090562&single=true&output=csv";
const NIGUNIM_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=1555876785&single=true&output=csv";
const PATRONS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=654627083&single=true&output=csv";
const NEWS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=948146673&single=true&output=csv";
const QUOTES_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=1487106234&single=true&output=csv";
const QUIZZES_CSV_URL = "https://docs.google.com/spreadsheets/d/1LfdjFX7AtPS-s8mzWMTcWnDHw6ABnSsO6uHakRDrdG4/gviz/tq?tqx=out:csv&sheet=Quizzes";
const DONATION_URL = "https://t.me/ATO_Moscow";
const AUTH_API_URL = (typeof window !== "undefined" && window.ATO_AUTH_API_URL
  ? String(window.ATO_AUTH_API_URL)
  : "https://ato-tg-bot.sovkovegor18.workers.dev").trim().replace(/\/+$/, "");
const TG_LOGIN_BOT_USERNAME = "TG_TOKEN_ATObot";
// ===========================================================

let allArticles = [];
let allIssues = [];
let allNigunim = [];
let allPatrons = [];
let allNews = [];
let allQuotes = [];
let currentQuoteIndex = 0;
let currentMode = "ARTICLES";
let currentRubric = "ALL";
let currentAuthor = "ALL";
let currentNigunCollection = "ALL";
let currentNigunCategory = "ALL";
let currentNewsCategory = "ALL";
let currentCalendarFilter = null;
let sheetsLoadFailed = false;

const ATO_BOT_URL = "https://t.me/TG_TOKEN_ATObot";
const BOOKMARKS_STORAGE_KEY = "ato_bookmarks_v1";
const LAST_NIGUN_STORAGE_KEY = "ato_last_nigun_v1";
const QUIZ_BEST_STORAGE_KEY = "ato_quiz_best_v1";

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {}
}

let toastTimer = null;
function showAtoToast(message) {
  const el = document.getElementById("atoToast");
  if (!el || !message) return;
  el.textContent = message;
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("visible");
  }, 2400);
}

function getBookmarksState() {
  const parsed = readJsonStorage(BOOKMARKS_STORAGE_KEY, null);
  return {
    articles: Array.isArray(parsed?.articles) ? parsed.articles : [],
    nigunim: Array.isArray(parsed?.nigunim) ? parsed.nigunim : []
  };
}

function getArticleBookmarkId(item) {
  return item ? `article-${item.id}` : "";
}

function isArticleBookmarked(item) {
  const id = getArticleBookmarkId(item);
  return id ? getBookmarksState().articles.includes(id) : false;
}

function isNigunBookmarked(item) {
  return item?.key ? getBookmarksState().nigunim.includes(item.key) : false;
}

function toggleArticleBookmark(item) {
  const id = getArticleBookmarkId(item);
  if (!id) return false;
  const state = getBookmarksState();
  const exists = state.articles.includes(id);
  state.articles = exists ? state.articles.filter(x => x !== id) : [...state.articles, id];
  writeJsonStorage(BOOKMARKS_STORAGE_KEY, state);
  showAtoToast(exists ? "Удалено из избранного" : "Добавлено в избранное ★");
  if (typeof evaluateAchievements === "function") evaluateAchievements(true);
  return !exists;
}

function toggleNigunBookmark(item) {
  if (!item?.key) return false;
  const state = getBookmarksState();
  const exists = state.nigunim.includes(item.key);
  state.nigunim = exists ? state.nigunim.filter(x => x !== item.key) : [...state.nigunim, item.key];
  writeJsonStorage(BOOKMARKS_STORAGE_KEY, state);
  showAtoToast(exists ? "Нигун удалён из избранного" : "Нигун добавлен в избранное ★");
  if (typeof evaluateAchievements === "function") evaluateAchievements(true);
  return !exists;
}

function toTagSlug(raw) {
  return (raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9а-яё-]+/gi, "-")
    .replace(/^-+|-+$/g, "");
}

function getItemDeepSlug(item, isIssue) {
  const fallback = isIssue ? `issue-${item.id}` : `article-${item.id}`;
  const tags = (item.calendarTags || "")
    .split(",")
    .map(normalizeCalendarTag)
    .filter(Boolean);
  if (tags.length > 0) {
    const primaryTag = tags[0];
    const pool = [...allIssues, ...allArticles];
    const sameTagCount = pool.filter(x =>
      (x.calendarTags || "")
        .split(",")
        .map(normalizeCalendarTag)
        .includes(primaryTag)
    ).length;
    if (sameTagCount === 1) {
      const slug = toTagSlug(primaryTag);
      if (slug) return slug;
    }
  }
  return fallback;
}

function scrollToAndHighlightCard(selectorValue) {
  if (!selectorValue) return;
  requestAnimationFrame(() => {
    const target = document.querySelector(`[data-item-slug="${CSS.escape(selectorValue)}"], [data-item-key="${CSS.escape(selectorValue)}"]`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.add("card-deep-highlight");
    setTimeout(() => target.classList.remove("card-deep-highlight"), 2600);
  });
}

function sanitizeUrl(url) {
  const clean = (url || "").trim();
  if (/^audio\/[a-zA-Z0-9._-]+$/i.test(clean)) return clean;
  return /^https?:\/\//i.test(clean) ? clean : "";
}

function getEmbedPdfUrl(url) {
  const safe = sanitizeUrl(url);
  if (!safe) return "";
  const driveMatch = safe.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }
  return safe;
}

function openPdfReader(title, rawUrl, hashSlug) {
  const safeUrl = sanitizeUrl(rawUrl);
  if (!safeUrl) return;

  if (hashSlug) {
    history.replaceState(null, "", `#${hashSlug}`);
  }

  if (typeof ym === "function") {
    ym(114297805, "reachGoal", "open_pdf", { doc_title: title || "Документ" });
  }

  const modal = document.getElementById("pdfModal");
  const titleEl = document.getElementById("pdfModalTitle");
  const frameEl = document.getElementById("pdfFrame");
  const downloadEl = document.getElementById("pdfDownloadLink");
  const copyBtn = document.getElementById("pdfCopyLinkBtn");

  titleEl.textContent = title || "Просмотр документа";
  downloadEl.href = safeUrl;
  frameEl.src = getEmbedPdfUrl(safeUrl);
  if (copyBtn) copyBtn.textContent = "Скопировать ссылку";

  modal.classList.add("open");
  document.body.style.overflow = "hidden";
}

function closePdfReader() {
  const modal = document.getElementById("pdfModal");
  const frameEl = document.getElementById("pdfFrame");
  modal.classList.remove("open");
  frameEl.src = "";
  document.body.style.overflow = "";

  if (window.location.hash && /^#(issue|article)-/i.test(window.location.hash)) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

function handleHashNavigation() {
  const hash = window.location.hash.replace(/^#/, "").trim();
  if (!hash) return;

  if (/^quizzes$/i.test(hash)) {
    currentMode = "QUIZZES";
    const quizzesBtn = document.querySelector('#mainTabs [data-mode="QUIZZES"]');
    setActiveButton(quizzesBtn);
    renderRubricSubBar(allArticles);
    renderContent();
    return;
  }

  const issueMatch = hash.match(/^issue-(\d+)$/i);
  if (issueMatch) {
    const idx = parseInt(issueMatch[1], 10) - 1;
    const item = allIssues[idx];
    if (item && sanitizeUrl(item.link)) {
      currentMode = "ISSUES";
      const issuesBtn = document.querySelector('#mainTabs [data-mode="ISSUES"]');
      setActiveButton(issuesBtn);
      renderRubricSubBar(allArticles);
      renderContent();
      scrollToAndHighlightCard(`issue-${item.id}`);
      openPdfReader(item.title, item.link, `issue-${idx + 1}`);
    }
    return;
  }

  const articleMatch = hash.match(/^article-(\d+)$/i);
  if (articleMatch) {
    const idx = parseInt(articleMatch[1], 10) - 1;
    const item = allArticles[idx];
    if (item && sanitizeUrl(item.link)) {
      currentMode = "ARTICLES";
      currentRubric = "ALL";
      currentAuthor = "ALL";
      currentCalendarFilter = null;
      const articlesBtn = document.querySelector('#mainTabs [data-mode="ARTICLES"]');
      setActiveButton(articlesBtn);
      renderRubricSubBar(allArticles);
      renderContent();
      scrollToAndHighlightCard(`article-${item.id}`);
      openPdfReader(item.title, item.link, `article-${idx + 1}`);
    }
    return;
  }

  const nigunMatch = hash.match(/^nigun-(\d+)$/i);
  if (nigunMatch) {
    const idx = parseInt(nigunMatch[1], 10) - 1;
    const item = allNigunim[idx];
    if (item && sanitizeUrl(item.audio)) {
     currentMode = "NIGUNIM";
    currentNigunCollection = "ALL";
    currentNigunCategory = "ALL";
    const nigunBtn = document.querySelector('#mainTabs [data-mode="NIGUNIM"]');
      setActiveButton(nigunBtn);
      renderRubricSubBar(allArticles);
      renderContent();
      playNigunFromList(item, allNigunim);
    }
    return;
  }

  const quoteMatch = hash.match(/^quote-(\d+)$/i);
  if (quoteMatch) {
    const idx = parseInt(quoteMatch[1], 10) - 1;
    if (allQuotes[idx]) {
      currentQuoteIndex = idx;
      renderDailyQuote(false);
      const slot = document.getElementById("dailyQuoteSlot");
      if (slot) {
        slot.scrollIntoView({ behavior: "smooth", block: "center" });
        const box = slot.querySelector(".daily-quote-box") || slot;
        box.classList.add("quote-highlighted");
        setTimeout(() => box.classList.remove("quote-highlighted"), 2200);
      }
    }
    return;
  }

  const authorMatch = hash.match(/^author-(.+)$/i);
  if (authorMatch) {
    const requestedSlug = decodeURIComponent(authorMatch[1]).toLowerCase();
    const matched = allArticles.find(a => a.author && toAuthorSlug(a.author).toLowerCase() === requestedSlug);
    if (matched) {
      filterByAuthor(matched.author, false);
    }
    return;
  }

  // Семантические дип-линки: #10-tevet, #vayigash или слаг заголовка
  const requestedTagSlug = toTagSlug(decodeURIComponent(hash));
  if (!requestedTagSlug) return;

  const matchesItemSlug = (item, isIssue) => {
    if (getItemDeepSlug(item, isIssue) === requestedTagSlug) return true;
    const tags = (item.calendarTags || "").split(",").map(normalizeCalendarTag).filter(Boolean);
    if (tags.some(t => toTagSlug(t) === requestedTagSlug)) return true;
    return toTagSlug(item.title) === requestedTagSlug;
  };

  const matchedArticles = allArticles.filter(a => matchesItemSlug(a, false));
  const matchedIssues = allIssues.filter(i => matchesItemSlug(i, true));

  if (matchedArticles.length > 0) {
    currentMode = "ARTICLES";
    currentRubric = "ALL";
    currentAuthor = "ALL";
    currentCalendarFilter = matchedArticles.length > 1
      ? { label: decodeURIComponent(hash).replace(/-/g, " "), keys: new Set(matchedArticles.map(a => `article-${a.id}`)) }
      : null;
    setActiveButton(document.querySelector('#mainTabs [data-mode="ARTICLES"]'));
    renderRubricSubBar(allArticles);
    renderContent();
    const first = matchedArticles[0];
    scrollToAndHighlightCard(`article-${first.id}`);
    if (matchedArticles.length === 1 && sanitizeUrl(first.link)) {
      openPdfReader(first.title, first.link, requestedTagSlug);
    }
  } else if (matchedIssues.length > 0) {
    currentMode = "ISSUES";
    setActiveButton(document.querySelector('#mainTabs [data-mode="ISSUES"]'));
    renderRubricSubBar(allArticles);
    renderContent();
    const first = matchedIssues[0];
    scrollToAndHighlightCard(`issue-${first.id}`);
    if (matchedIssues.length === 1 && sanitizeUrl(first.link)) {
      openPdfReader(first.title, first.link, requestedTagSlug);
    }
  }
}

function toAuthorSlug(authorName) {
  return (authorName || "")
    .trim()
    .replace(/\s+/g, "-");
}

function filterByAuthor(authorName, shouldScroll = true) {
  currentMode = "ARTICLES";
  currentRubric = "ALL";
  currentAuthor = authorName || "ALL";

  const articlesBtn = document.querySelector('#mainTabs [data-mode="ARTICLES"]');
  setActiveButton(articlesBtn);
  renderRubricSubBar(allArticles);
  renderContent();

  if (currentAuthor !== "ALL") {
    history.replaceState(null, "", `#author-${encodeURIComponent(toAuthorSlug(currentAuthor))}`);
    if (shouldScroll) {
      document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } else if (window.location.hash && /^#author-/i.test(window.location.hash)) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

function pluralizeArticles(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} публикация`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} публикации`;
  return `${count} публикаций`;
}

document.getElementById("pdfCloseBtn").addEventListener("click", closePdfReader);
document.getElementById("pdfModal").addEventListener("click", (e) => {
  if (e.target.id === "pdfModal") closePdfReader();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePdfReader();
});
window.addEventListener("hashchange", handleHashNavigation);

const copyLinkBtn = document.getElementById("pdfCopyLinkBtn");
if (copyLinkBtn) {
  copyLinkBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      copyLinkBtn.textContent = "Ссылка скопирована ✓";
      setTimeout(() => {
        copyLinkBtn.textContent = "Скопировать ссылку";
      }, 2200);
    } catch (err) {
      prompt("Скопируйте прямую ссылку на документ:", window.location.href);
    }
  });
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let val = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"' && inQuotes && next === '"') {
      val += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      row.push(val.trim());
      val = "";
    } else if ((ch === '\n' || (ch === '\r' && next === '\n')) && !inQuotes) {
      if (ch === '\r') i++;
      row.push(val.trim());
      rows.push(row);
      row = [];
      val = "";
    } else {
      val += ch;
    }
  }
  if (val.length > 0 || row.length > 0) {
    row.push(val.trim());
    rows.push(row);
  }
  return rows;
}

const normalizeLabel = (str) => {
  const clean = (str || "").replace(/\s+/g, " ").trim();
  return clean ? clean[0].toUpperCase() + clean.slice(1).toLowerCase() : "";
};

function setActiveButton(targetBtn) {
  document.querySelectorAll("#mainTabs .filter-btn").forEach(b => b.classList.remove("active"));
  if (targetBtn) targetBtn.classList.add("active");
  const searchEl = document.getElementById("searchInput");
  searchEl.style.display = (currentMode === "DONATE" || currentMode === "ABOUT" || currentMode === "QUIZZES") ? "none" : "block";
  const placeholders = {
    NIGUNIM: "Поиск нигуна (название или том)...",
    NEWS: "Поиск по новостям и публикациям...",
    ISSUES: "Поиск по выпускам и номерам...",
    ARTICLES: "Поиск по статьям и авторам..."
  };
  searchEl.placeholder = placeholders[currentMode] || placeholders.ARTICLES;
}

function renderRubricSubBar(articles) {
  const subBar = document.getElementById("rubricSubBar");
  if (!subBar) return;

  if (currentMode !== "ARTICLES" || sheetsLoadFailed) {
    subBar.innerHTML = "";
    return;
  }

  const rubrics = ["ALL", ...new Set(articles.map(item => item.rubric).filter(Boolean))];
  const favCount = articles.filter(isArticleBookmarked).length;
  subBar.innerHTML = "";

  rubrics.forEach(rubric => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = currentRubric === rubric ? "sub-btn active" : "sub-btn";
    btn.textContent = rubric === "ALL" ? "Все рубрики" : rubric;
    btn.onclick = () => {
      currentRubric = rubric;
      currentCalendarFilter = null;
      renderRubricSubBar(articles);
      renderContent();
    };
    subBar.appendChild(btn);
  });

  const favBtn = document.createElement("button");
  favBtn.type = "button";
  favBtn.className = currentRubric === "FAVORITES" ? "sub-btn fav-sub-btn active" : "sub-btn fav-sub-btn";
  favBtn.textContent = `★ Избранное (${favCount})`;
  favBtn.onclick = () => {
    currentRubric = "FAVORITES";
    currentCalendarFilter = null;
    renderRubricSubBar(articles);
    renderContent();
  };
  subBar.appendChild(favBtn);
}

function setupFilters(articles) {
  const tabs = document.querySelectorAll("#mainTabs .filter-btn");
  tabs.forEach(btn => {
    btn.onclick = () => {
      currentMode = btn.dataset.mode;
      if (currentMode === "ARTICLES") {
        currentRubric = "ALL";
        currentAuthor = "ALL";
        currentCalendarFilter = null;
        if (window.location.hash && /^#author-/i.test(window.location.hash)) {
          history.replaceState(null, "", window.location.pathname + window.location.search);
        }
      }
      if (currentMode === "NIGUNIM") {
        currentNigunCollection = "ALL";
        currentNigunCategory = "ALL";
      }
      if (currentMode === "NEWS") currentNewsCategory = "ALL";
      setActiveButton(btn);
      renderRubricSubBar(articles);
      renderContent();
    };
  });

  renderRubricSubBar(articles);
}
async function copyShareUrlToClipboard(hashSlug, btnEl, defaultLabel) {
const baseUrl = `${window.location.origin}${window.location.pathname}`;
const fullUrl = hashSlug ? `${baseUrl}#${hashSlug}` : baseUrl;
try {
await navigator.clipboard.writeText(fullUrl);
showAtoToast("Ссылка скопирована ✓");
if (btnEl) {
btnEl.classList.add("copied");
btnEl.textContent = "✓ Скопировано";
setTimeout(() => {
btnEl.classList.remove("copied");
btnEl.textContent = defaultLabel;
}, 2200);
}
} catch (err) {
prompt("Скопируйте прямую ссылку:", fullUrl);
}
}

function truncateAtWord(text, maxLen) {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,.;:!?—–-]+$/, "").trim()}…`;
}

function renderFeaturedIssue() {
const slot = document.getElementById("featuredIssueSlot");
if (!slot) return;
const latest = allIssues.find(item => sanitizeUrl(item.link));
if (!latest) {
slot.innerHTML = "";
return;
}

const slug = `issue-${latest.id}`;
const metaBadge = [latest.type || "Выпуск", latest.period].filter(Boolean).join(" • ");
const shortDesc = truncateAtWord(latest.desc, 195);

slot.innerHTML = `
<section class="featured-issue-banner" aria-label="Свежий выпуск номера">
<div class="featured-issue-content">
<div class="featured-issue-eyebrow">
<span class="featured-pill">★ Свежий номер</span>
<span class="featured-meta">${metaBadge}</span>
</div>
<h2 class="featured-issue-title">${latest.title}</h2>
${shortDesc ? `<p class="featured-issue-desc">${shortDesc}</p>` : ""}
</div>
<div class="featured-issue-actions" id="featuredIssueActions"></div>
</section>
`;

const actionsEl = document.getElementById("featuredIssueActions");

const readBtn = document.createElement("button");
readBtn.type = "button";
readBtn.className = "featured-btn primary";
readBtn.textContent = "Читать выпуск →";
readBtn.onclick = () => openPdfReader(latest.title, latest.link, slug);
actionsEl.appendChild(readBtn);

const shareBtn = document.createElement("button");
shareBtn.type = "button";
shareBtn.className = "featured-btn secondary";
shareBtn.textContent = "Поделиться";
shareBtn.onclick = () => copyShareUrlToClipboard(slug, shareBtn, "Поделиться");
actionsEl.appendChild(shareBtn);

const allBtn = document.createElement("button");
allBtn.type = "button";
allBtn.className = "featured-btn ghost";
allBtn.textContent = `Все выпуски (${allIssues.length})`;
allBtn.onclick = () => {
const issuesTab = document.querySelector('#mainTabs [data-mode="ISSUES"]');
if (issuesTab) issuesTab.click();
document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
};
actionsEl.appendChild(allBtn);
}
const HEBREW_MONTHS_RU = {
  nisan: "Нисана", iyyar: "Ияра", sivan: "Сивана", tamuz: "Тамуза",
  av: "Ава", elul: "Элула", tishrei: "Тишрея", cheshvan: "Хешвана",
  kislev: "Кислева", tevet: "Тевета", shvat: "Швата", adar: "Адара",
  "adar i": "Адара I", "adar ii": "Адара II"
};

const PARASHA_RU_MAP = {
  "parashat bereshit": "Берешит", "parashat noach": "Ноах", "parashat lech-lecha": "Лех-Леха",
  "parashat vayera": "Ваера", "parashat chayei sara": "Хаей Сара", "parashat toldot": "Толдот",
  "parashat vayetze": "Ваеце", "parashat vayishlach": "Ваишлах", "parashat vayeshev": "Ваешев",
  "parashat miketz": "Микец", "parashat vayigash": "Ваигаш", "parashat vayechi": "Ваехи",
  "parashat shemot": "Шмот", "parashat vaera": "Ваэра", "parashat bo": "Бо",
  "parashat beshalach": "Бешалах", "parashat yitro": "Итро", "parashat mishpatim": "Мишпатим",
  "parashat terumah": "Трума", "parashat tetzaveh": "Тецаве", "parashat ki tisa": "Ки Тиса",
  "parashat vayakhel": "Ваякгель", "parashat pekudei": "Пкудей", "parashat vayikra": "Ваикра",
  "parashat tzav": "Цав", "parashat shmini": "Шмини", "parashat tazria": "Тазриа",
  "parashat metzora": "Мецора", "parashat achrei mot": "Ахарей Мот", "parashat kedoshim": "Кдошим",
  "parashat emor": "Эмор", "parashat behar": "Бегар", "parashat bechukotai": "Бехукотай",
  "parashat bamidbar": "Бемидбар", "parashat naso": "Насо", "parashat beha'alotcha": "Бегаалотха",
  "parashat sh'lach": "Шлах", "parashat korach": "Корах", "parashat chukat": "Хукат",
  "parashat balak": "Балак", "parashat pinchas": "Пинхас", "parashat matot": "Матот",
  "parashat masei": "Масей", "parashat devarim": "Дварим", "parashat vaetchanan": "Ваэтханан",
  "parashat eikev": "Экев", "parashat re'eh": "Рээ", "parashat shoftim": "Шофтим",
  "parashat ki teitzei": "Ки Теце", "parashat ki tavo": "Ки Таво", "parashat nitzavim": "Ницавим",
  "parashat vayeilech": "Ваелех", "parashat ha'azinu": "Гаазину", "parashat vezot haberakhah": "Везот Габраха"
};

function normalizeCalendarTag(raw) {
  return (raw || "")
    .toLowerCase()
    .replace(/parshat\s+/g, "parashat ")
    .replace(/vayeira/g, "vayera")
    .replace(/vayetzei/g, "vayetze")
    .replace(/heshvan/g, "cheshvan")
    .replace(/kislew/g, "kislev")
    .replace(/teves/g, "tevet")
    .replace(/sh'vat|shevat/g, "shvat")
    .replace(/tishri/g, "tishrei")
    .replace(/\s+/g, " ")
    .trim();
}

function getMskDateYMD(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

async function renderCalendarContextWidget() {
  const slot = document.getElementById("calendarContextSlot");
  const zmanimDateEl = document.getElementById("zmanimHebrewDate");
  if (!slot && !zmanimDateEl) return;

  try {
    const todayYMD = getMskDateYMD(0);
    const weekEndYMD = getMskDateYMD(7);
    const [gy, gm, gd] = todayYMD.split("-");

    const upcomingRequests = [1, 2, 3, 4, 5, 6].map(offset => {
      const [ny, nm, nd] = getMskDateYMD(offset).split("-");
      return fetch(`https://www.hebcal.com/converter?cfg=json&gy=${ny}&gm=${nm}&gd=${nd}&g2h=1`)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null);
    });

    const [convRes, calRes, ...upcomingResults] = await Promise.all([
      fetch(`https://www.hebcal.com/converter?cfg=json&gy=${gy}&gm=${gm}&gd=${gd}&g2h=1`),
      fetch(`https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=on&chabad=on&s=on&geonameid=524901&start=${todayYMD}&end=${weekEndYMD}`),
      ...upcomingRequests
    ]);

    if (!convRes.ok) return;
    const convData = await convRes.json();

    const hmNorm = normalizeCalendarTag(convData.hm || "");
    const hd = convData.hd;
    const todayTag = `${hd} ${hmNorm}`;
    const monthTag = `month ${hmNorm}`;
    const todayRuLabel = `${hd} ${HEBREW_MONTHS_RU[hmNorm] || convData.hm}`;

    const upcomingDateTags = new Map();
    upcomingResults.forEach(nextData => {
      if (!nextData || !nextData.hd || !nextData.hm) return;
      const nhm = normalizeCalendarTag(nextData.hm);
      const nTag = `${nextData.hd} ${nhm}`;
      if (nTag !== todayTag && !upcomingDateTags.has(nTag)) {
        upcomingDateTags.set(nTag, `${nextData.hd} ${HEBREW_MONTHS_RU[nhm] || nextData.hm}`);
      }
    });

    let currentParashaTag = "";
    let currentParashaRu = "";
    const holidayTags = new Set();

    if (calRes.ok) {
      const calData = await calRes.json();
      for (const ev of (calData.items || [])) {
        const normTitle = normalizeCalendarTag(ev.title || "");
        if (ev.category === "parashat" && !currentParashaTag) {
          currentParashaTag = normTitle;
          currentParashaRu = PARASHA_RU_MAP[normTitle] || ev.title.replace(/^Parashat\s+/i, "");
        }
        if (ev.category === "holiday") {
          holidayTags.add(normTitle);
          if (normTitle.includes("chanukah")) holidayTags.add("chanukah");
          if (normTitle.includes("sukkot")) holidayTags.add("sukkot");
          if (normTitle.includes("yom kippur")) holidayTags.add("yom kippur");
        }
      }
    }

    // Показываем еврейскую дату и главу недели в верхней плашке Зманим всегда
    if (zmanimDateEl) {
      const metaParts = [todayRuLabel];
      if (currentParashaRu) metaParts.push(`Глава ${currentParashaRu}`);
      zmanimDateEl.textContent = metaParts.join(" • ");
    }

    if (!slot) return;

    const pool = [
      ...allIssues.map(item => ({
        isIssue: true,
        id: item.id,
        title: item.title,
        sub: [item.type || "Выпуск", item.period].filter(Boolean).join(" • "),
        link: item.link,
        tags: (item.calendarTags || "").split(",").map(normalizeCalendarTag).filter(Boolean)
      })),
      ...allArticles.map(item => ({
        isIssue: false,
        id: item.id,
        title: item.title,
        sub: [item.rubric, item.author].filter(Boolean).join(" • "),
        link: item.link,
        tags: (item.calendarTags || "").split(",").map(normalizeCalendarTag).filter(Boolean)
      }))
    ].filter(x => x.tags.length > 0 && sanitizeUrl(x.link));

    const matched = [];
    const usedKeys = new Set();

    const tryAddMatch = (item, badgeText, priority) => {
      const key = `${item.isIssue ? "I" : "A"}-${item.id}`;
      if (usedKeys.has(key)) return;
      usedKeys.add(key);
      matched.push({ ...item, badgeText, priority });
    };

    const currentDateTopicMatches = [];
    const todayLower = todayRuLabel.toLowerCase();
    const parashaLower = currentParashaRu ? currentParashaRu.toLowerCase() : "";

    pool.forEach(item => {
      const titleLower = (item.title || "").toLowerCase();
      const matchedToday = item.tags.includes(todayTag);
      const matchedParasha = Boolean(currentParashaTag && item.tags.includes(currentParashaTag));

      if (matchedToday) {
        const badge = titleLower.includes(todayLower) ? "Сегодня" : `Сегодня • ${todayRuLabel}`;
        tryAddMatch(item, badge, 1);
      }
      if (matchedParasha) {
        const badge = (parashaLower && titleLower.includes(parashaLower))
          ? "Глава недели"
          : `Глава ${currentParashaRu}`;
        tryAddMatch(item, badge, 2);
      }
      if (matchedToday || matchedParasha) {
        currentDateTopicMatches.push(item);
      }
      for (const hTag of holidayTags) {
        if (item.tags.includes(hTag)) {
          tryAddMatch(item, "К празднику", 2);
        }
      }
      for (const [uTag, uRu] of upcomingDateTags.entries()) {
        if (item.tags.includes(uTag)) {
          const badge = titleLower.includes(uRu.toLowerCase()) ? "Скоро" : uRu;
          tryAddMatch(item, badge, 3);
        }
      }
      if (item.tags.includes(monthTag)) {
        tryAddMatch(item, item.isIssue ? "Выпуск месяца" : "Тема месяца", 4);
      }
    });

    // Дополнительное совпадение по тексту/заголовку статей для текущей даты Тевета или главы
    const articleDateMatches = allArticles.filter(a => {
      const hay = `${a.calendarTags || ""} ${a.title || ""} ${a.desc || ""}`.toLowerCase();
      return (todayTag && hay.includes(todayTag)) ||
        (todayLower && hay.includes(todayLower)) ||
        (currentParashaTag && hay.includes(normalizeCalendarTag(currentParashaTag))) ||
        (parashaLower && hay.includes(parashaLower));
    });

    const jumpKeys = new Set();
    currentDateTopicMatches.forEach(m => {
      if (!m.isIssue) jumpKeys.add(`article-${m.id}`);
    });
    articleDateMatches.forEach(a => jumpKeys.add(`article-${a.id}`));

    if (matched.length === 0 && jumpKeys.size === 0) {
      slot.innerHTML = "";
      return;
    }

    matched.sort((a, b) => a.priority - b.priority);
    const topItems = matched.slice(0, 3);

    slot.innerHTML = `
      <section class="calendar-strip" aria-label="Актуально к дате и неделе">
        <div class="calendar-strip-label">
          <span class="diamond"></span>
          <span>Актуально:</span>
        </div>
        <div class="calendar-strip-items" id="calendarContextGrid"></div>
      </section>
    `;

    const gridEl = document.getElementById("calendarContextGrid");
    topItems.forEach(item => {
      const slug = item.isIssue ? `issue-${item.id}` : getItemDeepSlug(item, false);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "calendar-strip-chip";
      chip.title = item.sub ? `${item.title} (${item.sub})` : item.title;
      chip.innerHTML = `
        <span class="calendar-chip-tag">${item.badgeText}</span>
        <span class="calendar-chip-title">${item.title}</span>
        <span class="calendar-chip-arrow">→</span>
      `;
      chip.onclick = () => openPdfReader(item.title, item.link, slug);
      gridEl.appendChild(chip);
    });

    if (jumpKeys.size > 0) {
      const jumpLabel = currentParashaRu ? `Глава ${currentParashaRu}` : todayRuLabel;
      const jumpBtn = document.createElement("button");
      jumpBtn.type = "button";
      jumpBtn.className = "calendar-strip-jump";
      jumpBtn.textContent = `К материалам: ${jumpLabel} (${jumpKeys.size}) →`;
      jumpBtn.onclick = () => {
        currentMode = "ARTICLES";
        currentRubric = "ALL";
        currentAuthor = "ALL";
        currentCalendarFilter = { label: jumpLabel, keys: jumpKeys };
        setActiveButton(document.querySelector('#mainTabs [data-mode="ARTICLES"]'));
        renderRubricSubBar(allArticles);
        renderContent();
        document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      gridEl.appendChild(jumpBtn);
    }
  } catch (err) {
    console.warn("Calendar context widget skipped:", err);
    if (slot) slot.innerHTML = "";
  }
}

function buildQuotesPool(manualQuotes, articles) {
  if (manualQuotes.length > 0) return manualQuotes;

  return articles
    .filter(a => a.rubric.toLowerCase() === "суть томима" && a.desc)
    .map((a, idx) => ({
      id: idx + 1,
      text: a.desc,
      source: a.author ? `«${a.title}» • ${a.author}` : `«${a.title}»`,
      title: a.title,
      link: a.link,
      articleId: a.id
    }));
}

function escapeQuoteHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderDailyQuote(excludeCurrent = false, forcedIndex = null) {
  const slot = document.getElementById("dailyQuoteSlot");
  if (!slot || allQuotes.length === 0) return;

  if (forcedIndex !== null && forcedIndex >= 0 && forcedIndex < allQuotes.length) {
    currentQuoteIndex = forcedIndex;
  } else if (allQuotes.length === 1) {
    currentQuoteIndex = 0;
  } else {
    let nextIndex = Math.floor(Math.random() * allQuotes.length);
    if (excludeCurrent && nextIndex === currentQuoteIndex) {
      nextIndex = (nextIndex + 1) % allQuotes.length;
    }
    currentQuoteIndex = nextIndex;
  }

  const item = allQuotes[currentQuoteIndex];
  const quoteSlug = `quote-${item.id || currentQuoteIndex + 1}`;
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const quoteShareUrl = `${baseUrl}#${quoteSlug}`;
  const counterLabel = allQuotes.length > 1 ? `${currentQuoteIndex + 1} / ${allQuotes.length}` : "";
  const metaParts = [];
  if (item.date) metaParts.push(String(item.date));
  if (counterLabel) metaParts.push(counterLabel);
  const metaHtml = metaParts.length
    ? `<span class="daily-quote-counter">${escapeQuoteHtml(metaParts.join(" · "))}</span>`
    : "";

  if (forcedIndex !== null || /^#quote-\d+$/i.test(window.location.hash)) {
    history.replaceState(null, "", `#${quoteSlug}`);
  }

  slot.innerHTML = `
    <section class="daily-quote-box" aria-label="Мысль дня">
      <div class="daily-quote-top">
        <div class="daily-quote-head">
          <div class="daily-quote-label">
            <span class="diamond"></span>
            <span>Мысль дня</span>
          </div>
          <div class="daily-quote-subtitle">Сильная цитата из материалов АТО</div>
        </div>
        ${metaHtml}
      </div>
      <blockquote class="daily-quote-text">«${escapeQuoteHtml(item.text.replace(/^[«"]|[»"]$/g, ""))}»</blockquote>
      <div class="daily-quote-bottom">
        <div class="daily-quote-source">— ${escapeQuoteHtml(item.source)}</div>
        <div class="daily-quote-actions" id="dailyQuoteActions"></div>
      </div>
    </section>
  `;

  const actionsEl = document.getElementById("dailyQuoteActions");

  if (sanitizeUrl(item.link)) {
    const readBtn = document.createElement("button");
    readBtn.type = "button";
    readBtn.className = "quote-btn primary";
    readBtn.textContent = "Читать статью →";
    const slug = item.articleId ? `article-${item.articleId}` : "";
    readBtn.onclick = () => openPdfReader(item.title || item.source, item.link, slug);
    actionsEl.appendChild(readBtn);
  }

  if (sanitizeUrl(item.audio)) {
    const audioBtn = document.createElement("button");
    audioBtn.type = "button";
    audioBtn.className = "quote-btn";
    audioBtn.textContent = "Слушать ♫";
    audioBtn.onclick = () => window.open(sanitizeUrl(item.audio), "_blank", "noopener,noreferrer");
    actionsEl.appendChild(audioBtn);
  }

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.className = "quote-btn";
  shareBtn.textContent = "Поделиться цитатой";
  shareBtn.onclick = async () => {
    const shareText = `«${item.text.replace(/^[«"]|[»"]$/g, "")}»\n\n— ${item.source} (Сообщество АТО • Москва)\nОткрыть цитату на сайте: ${quoteShareUrl}`;
    try {
      await navigator.clipboard.writeText(shareText);
      shareBtn.textContent = "Ссылка и цитата скопированы ✓";
      setTimeout(() => { shareBtn.textContent = "Поделиться цитатой"; }, 2200);
    } catch (e) {
      prompt("Скопируйте цитату для отправки:", shareText);
    }
  };
  actionsEl.appendChild(shareBtn);

  if (allQuotes.length > 1) {
    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "quote-btn icon-nav";
    prevBtn.textContent = "←";
    prevBtn.title = "Предыдущая мысль";
    prevBtn.setAttribute("aria-label", "Предыдущая мысль");
    prevBtn.onclick = () => renderDailyQuote(false, (currentQuoteIndex - 1 + allQuotes.length) % allQuotes.length);
    actionsEl.appendChild(prevBtn);

    const nextSeqBtn = document.createElement("button");
    nextSeqBtn.type = "button";
    nextSeqBtn.className = "quote-btn icon-nav";
    nextSeqBtn.textContent = "→";
    nextSeqBtn.title = "Следующая мысль";
    nextSeqBtn.setAttribute("aria-label", "Следующая мысль");
    nextSeqBtn.onclick = () => renderDailyQuote(false, (currentQuoteIndex + 1) % allQuotes.length);
    actionsEl.appendChild(nextSeqBtn);

    const randomBtn = document.createElement("button");
    randomBtn.type = "button";
    randomBtn.className = "quote-btn";
    randomBtn.textContent = "Ещё мысль ↻";
    randomBtn.onclick = () => renderDailyQuote(true);
    actionsEl.appendChild(randomBtn);
  }
}

// ================= КАСТОМНЫЙ АУДИОПЛЕЕР НИГУНОВ =================
const nigunAudio = new Audio();
nigunAudio.preload = "metadata";

let currentPlaylist = [];
let currentTrackIndex = -1;
let currentTrackKey = "";
let isShuffleMode = false;
let repeatMode = "OFF"; // "OFF" | "ALL" | "ONE"

function formatAudioTime(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function resolveAudioSrc(rawUrl) {
  const safe = sanitizeUrl(rawUrl);
  if (!safe) return "";
  const driveMatch = safe.match(/(?:drive\.google\.com\/file\/d\/|[?&]id=)([a-zA-Z0-9_-]+)/);
  if (driveMatch) {
    return `audio/${driveMatch[1]}.mp3`;
  }
  return safe;
}

function updateActiveTrackHighlight() {
  document.querySelectorAll(".nigun-row").forEach(row => {
    const isCurrent = row.dataset.trackKey === currentTrackKey;
    row.classList.toggle("playing", isCurrent && !nigunAudio.paused);
    row.classList.toggle("active-track", isCurrent);
    const btn = row.querySelector(".nigun-row-play");
    if (btn) {
      btn.textContent = (isCurrent && !nigunAudio.paused) ? "❚❚" : "▶";
    }
  });
}

const NIGUN_ARTICLE_ALIASES = {
  "mitteler rebbe's kaplye": "дем миттелер ребес капела"
};

function resolveNigunArticle(track) {
  if (!track) return null;
  const rawLink = sanitizeUrl(track.articleLink);
  const normTitle = (track.title || "").toLowerCase().trim();
  const aliasTitle = NIGUN_ARTICLE_ALIASES[normTitle] || normTitle;

  const matchedArticle = allArticles.find(a => {
    const aLink = sanitizeUrl(a.link);
    if (rawLink && aLink && rawLink === aLink) return true;
    const aTitle = (a.title || "").toLowerCase().trim();
    return aTitle && (aTitle === normTitle || aTitle === aliasTitle);
  });

  const finalUrl = rawLink || (matchedArticle ? sanitizeUrl(matchedArticle.link) : "");
  if (!finalUrl) return null;

  return {
    url: finalUrl,
    title: matchedArticle ? matchedArticle.title : (track.title || "Статья о нигуне"),
    slug: matchedArticle ? `article-${matchedArticle.id}` : ""
  };
}

let currentTrackObject = null;
let resumeBannerDismissed = false;
let pendingAudioSeekTime = null;
let lastSavedAudioTime = -1;
let mediaSessionBound = false;

function saveLastNigunState(track, position, duration) {
  if (!track || !track.audio) return;
  const safePos = isFinite(position) && position > 0 ? Math.floor(position) : 0;
  const safeDur = isFinite(duration) && duration > 0 ? Math.floor(duration) : 0;
  const normalizedPos = (safeDur > 5 && safeDur - safePos < 3) ? 0 : safePos;
  writeJsonStorage(LAST_NIGUN_STORAGE_KEY, {
    key: track.key || "",
    id: track.id || null,
    title: track.title || "Нигун",
    category: track.category || "Сообщество АТО",
    audio: track.audio,
    articleLink: track.articleLink || "",
    position: normalizedPos,
    duration: safeDur,
    updatedAt: Date.now()
  });
}

function updateMediaSessionMetadata(track) {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined" || !track) return;
  try {
    const absLogo = new URL("logo.png", window.location.href).href;
    const abs192 = new URL("icon-192.png", window.location.href).href;
    const abs512 = new URL("icon-512.png", window.location.href).href;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || "Нигун",
      artist: track.category || "Сообщество АТО",
      album: "Игуд Талмидей а-Ешивот • תשפ״ז",
      artwork: [
        { src: abs192, sizes: "192x192", type: "image/png" },
        { src: abs512, sizes: "512x512", type: "image/png" },
        { src: absLogo, sizes: "512x341", type: "image/png" }
      ]
    });
  } catch (_) {}
}

function syncMediaSessionPlaybackState() {
  if (!("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.playbackState = !nigunAudio.src
      ? "none"
      : (nigunAudio.paused ? "paused" : "playing");
  } catch (_) {}
}

function setupMediaSessionHandlers() {
  if (mediaSessionBound || !("mediaSession" in navigator)) return;
  mediaSessionBound = true;
  const playBtn = document.getElementById("nigunPlayPauseBtn");
  const handlers = {
    play: () => {
      if (!nigunAudio.src) return;
      nigunAudio.play().then(() => {
        if (playBtn) playBtn.textContent = "❚❚";
        updateActiveTrackHighlight();
        syncMediaSessionPlaybackState();
      }).catch(() => {});
    },
    pause: () => {
      nigunAudio.pause();
      if (playBtn) playBtn.textContent = "▶";
      updateActiveTrackHighlight();
      syncMediaSessionPlaybackState();
    },
    previoustrack: () => playPrevTrack(),
    nexttrack: () => playNextTrack(false),
    seekto: (details) => {
      if (details && isFinite(details.seekTime) && isFinite(nigunAudio.duration)) {
        nigunAudio.currentTime = Math.max(0, Math.min(details.seekTime, nigunAudio.duration));
      }
    }
  };
  Object.entries(handlers).forEach(([action, fn]) => {
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch (_) {}
  });
}

function renderResumeNigunBanner() {
  const slot = document.getElementById("resumeNigunSlot");
  if (!slot) return;
  const saved = readJsonStorage(LAST_NIGUN_STORAGE_KEY, null);
  if (!saved || !saved.audio || resumeBannerDismissed || currentTrackKey) {
    slot.innerHTML = "";
    return;
  }

  const timeInfo = saved.position > 0
    ? ` (${formatAudioTime(saved.position)}${saved.duration > 0 ? ` / ${formatAudioTime(saved.duration)}` : ""})`
    : "";

  slot.innerHTML = "";
  const banner = document.createElement("section");
  banner.className = "resume-nigun-banner";
  banner.setAttribute("aria-label", "Продолжить прослушивание нигуна");

  const info = document.createElement("div");
  info.className = "resume-nigun-info";

  const label = document.createElement("span");
  label.className = "resume-nigun-pill";
  label.textContent = "♪ Продолжить слушать";

  const trackName = document.createElement("span");
  trackName.className = "resume-nigun-title";
  trackName.textContent = `${saved.title || "Нигун"}${timeInfo}`;

  info.append(label, trackName);

  const actions = document.createElement("div");
  actions.className = "resume-nigun-actions";

  const resumeBtn = document.createElement("button");
  resumeBtn.type = "button";
  resumeBtn.className = "quote-btn primary";
  resumeBtn.textContent = "▶ Продолжить";
  resumeBtn.onclick = () => {
    const matched = allNigunim.find(t => (saved.key && t.key === saved.key) || (saved.audio && t.audio === saved.audio));
    pendingAudioSeekTime = saved.position > 0 ? saved.position : null;
    resumeBannerDismissed = true;
    slot.innerHTML = "";
    if (matched) {
      playNigunFromList(matched, allNigunim);
    } else {
      playNigunFromList(saved, [saved]);
    }
  };

  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "resume-nigun-close";
  dismissBtn.setAttribute("aria-label", "Скрыть плашку");
  dismissBtn.title = "Скрыть";
  dismissBtn.textContent = "✕";
  dismissBtn.onclick = () => {
    resumeBannerDismissed = true;
    slot.innerHTML = "";
  };

  actions.append(resumeBtn, dismissBtn);
  banner.append(info, actions);
  slot.appendChild(banner);
}

function playTrackObject(track) {
  if (!track) return;
  const src = resolveAudioSrc(track.audio);
  if (!src) return;

  setupMediaSessionHandlers();
  currentTrackObject = track;
  lastSavedAudioTime = -1;

  const bar = document.getElementById("nigunPlayerBar");
  const titleEl = document.getElementById("nigunPlayerTitle");
  const catEl = document.getElementById("nigunPlayerCategory");
  const articleEl = document.getElementById("nigunArticleLink");
  const playBtn = document.getElementById("nigunPlayPauseBtn");
  const progressEl = document.getElementById("nigunProgress");
  const curTimeEl = document.getElementById("nigunCurrentTime");
  const durTimeEl = document.getElementById("nigunDurationTime");
  const downloadBtn = document.getElementById("nigunDownloadBtn");

  currentTrackKey = track.key || src;
  titleEl.textContent = track.title || "Нигун";
  catEl.textContent = track.category ? `♪ ${track.category}` : "♪ Нигун";
  progressEl.value = 0;
  curTimeEl.textContent = "0:00";
  durTimeEl.textContent = "...";
  playBtn.textContent = "❚❚";

  const resumeSlot = document.getElementById("resumeNigunSlot");
  if (resumeSlot) resumeSlot.innerHTML = "";

  updateMediaSessionMetadata(track);
  saveLastNigunState(track, pendingAudioSeekTime || 0, 0);
  if (typeof recordNigunPlay === "function") recordNigunPlay(track.key || src);

  if (downloadBtn) {
    downloadBtn.href = src;
    downloadBtn.setAttribute("download", `${(track.title || "nigun").replace(/[\\/:*?"<>|]/g, "_")}.mp3`);
  }

const resolvedArticle = resolveNigunArticle(track);
  if (articleEl) {
    if (resolvedArticle) {
      articleEl.style.display = "inline-block";
      articleEl.href = resolvedArticle.url;
      articleEl.title = `Открыть статью: ${resolvedArticle.title}`;
      articleEl.onclick = (e) => {
        e.preventDefault();
        openPdfReader(resolvedArticle.title, resolvedArticle.url, resolvedArticle.slug);
      };
    } else {
      articleEl.style.display = "none";
      articleEl.onclick = null;
    }
  }

  if (track.id) {
    history.replaceState(null, "", `#nigun-${track.id}`);
  }

  nigunAudio.src = src;
  nigunAudio.play()
    .then(() => {
      playBtn.textContent = "❚❚";
      updateActiveTrackHighlight();
      syncMediaSessionPlaybackState();
    })
    .catch(() => {
      playBtn.textContent = "▶";
      durTimeEl.textContent = "Ошибка файла";
      updateActiveTrackHighlight();
      syncMediaSessionPlaybackState();
    });

  bar.classList.add("open");
  document.body.classList.add("player-open");
  updateActiveTrackHighlight();
}

function playNigunFromList(track, list) {
  currentPlaylist = Array.isArray(list) && list.length > 0 ? list : [track];
  currentTrackIndex = currentPlaylist.findIndex(t => (t.key || t.audio) === (track.key || track.audio));
  if (currentTrackIndex < 0) currentTrackIndex = 0;
  playTrackObject(currentPlaylist[currentTrackIndex]);
}

function openNigunPlayer(title, rawAudioUrl) {
  const singleTrack = {
    key: `article-${rawAudioUrl}`,
    title: title || "Нигун месяца",
    category: "Нигун к статье",
    audio: rawAudioUrl,
    articleLink: ""
  };
  playNigunFromList(singleTrack, [singleTrack]);
}

function playNextTrack(autoTriggered = false) {
  if (currentPlaylist.length === 0) return;

  if (autoTriggered && repeatMode === "ONE") {
    nigunAudio.currentTime = 0;
    nigunAudio.play();
    return;
  }

  if (isShuffleMode && currentPlaylist.length > 1) {
    let nextIdx = Math.floor(Math.random() * currentPlaylist.length);
    if (nextIdx === currentTrackIndex) {
      nextIdx = (nextIdx + 1) % currentPlaylist.length;
    }
    currentTrackIndex = nextIdx;
    playTrackObject(currentPlaylist[currentTrackIndex]);
    return;
  }

  if (currentTrackIndex + 1 < currentPlaylist.length) {
    currentTrackIndex++;
    playTrackObject(currentPlaylist[currentTrackIndex]);
  } else if (repeatMode === "ALL") {
    currentTrackIndex = 0;
    playTrackObject(currentPlaylist[currentTrackIndex]);
  } else {
    const playBtn = document.getElementById("nigunPlayPauseBtn");
    if (playBtn) playBtn.textContent = "▶";
    updateActiveTrackHighlight();
  }
}

function playPrevTrack() {
  if (currentPlaylist.length === 0) return;
  if (nigunAudio.currentTime > 4) {
    nigunAudio.currentTime = 0;
    return;
  }
  if (currentTrackIndex > 0) {
    currentTrackIndex--;
  } else {
    currentTrackIndex = currentPlaylist.length - 1;
  }
  playTrackObject(currentPlaylist[currentTrackIndex]);
}

function closeNigunPlayer() {
  if (currentTrackObject && isFinite(nigunAudio.currentTime)) {
    saveLastNigunState(currentTrackObject, nigunAudio.currentTime, nigunAudio.duration);
  }
  nigunAudio.pause();
  nigunAudio.src = "";
  currentTrackKey = "";
  currentTrackObject = null;
  pendingAudioSeekTime = null;
  syncMediaSessionPlaybackState();
  const bar = document.getElementById("nigunPlayerBar");
  if (bar) bar.classList.remove("open");
  document.body.classList.remove("player-open");
  updateActiveTrackHighlight();
  if (window.location.hash && /^#nigun-/i.test(window.location.hash)) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

const playPauseBtn = document.getElementById("nigunPlayPauseBtn");
const prevTrackBtn = document.getElementById("nigunPrevBtn");
const nextTrackBtn = document.getElementById("nigunNextBtn");
const shuffleTrackBtn = document.getElementById("nigunShuffleBtn");
const repeatTrackBtn = document.getElementById("nigunRepeatBtn");
const progressSlider = document.getElementById("nigunProgress");
const volumeSlider = document.getElementById("nigunVolume");
const curTimeLabel = document.getElementById("nigunCurrentTime");
const durTimeLabel = document.getElementById("nigunDurationTime");

if (playPauseBtn) {
  playPauseBtn.addEventListener("click", () => {
    if (!nigunAudio.src) return;
    if (nigunAudio.paused) {
      nigunAudio.play();
      playPauseBtn.textContent = "❚❚";
    } else {
      nigunAudio.pause();
      playPauseBtn.textContent = "▶";
    }
    updateActiveTrackHighlight();
  });
}

if (prevTrackBtn) prevTrackBtn.addEventListener("click", playPrevTrack);
if (nextTrackBtn) nextTrackBtn.addEventListener("click", () => playNextTrack(false));

if (shuffleTrackBtn) {
  shuffleTrackBtn.addEventListener("click", () => {
    isShuffleMode = !isShuffleMode;
    shuffleTrackBtn.classList.toggle("active", isShuffleMode);
    shuffleTrackBtn.title = isShuffleMode ? "Перемешивание: вкл" : "Перемешать";
  });
}

if (repeatTrackBtn) {
  repeatTrackBtn.addEventListener("click", () => {
    if (repeatMode === "OFF") {
      repeatMode = "ALL";
      repeatTrackBtn.classList.add("active");
      repeatTrackBtn.textContent = "↻";
      repeatTrackBtn.title = "Повтор: весь список";
    } else if (repeatMode === "ALL") {
      repeatMode = "ONE";
      repeatTrackBtn.classList.add("active");
      repeatTrackBtn.textContent = "↻1";
      repeatTrackBtn.title = "Повтор: один нигун";
    } else {
      repeatMode = "OFF";
      repeatTrackBtn.classList.remove("active");
      repeatTrackBtn.textContent = "↻";
      repeatTrackBtn.title = "Повтор: выкл";
    }
  });
}

nigunAudio.addEventListener("timeupdate", () => {
  if (!isFinite(nigunAudio.duration)) return;
  progressSlider.value = (nigunAudio.currentTime / nigunAudio.duration) * 100;
  curTimeLabel.textContent = formatAudioTime(nigunAudio.currentTime);
  durTimeLabel.textContent = formatAudioTime(nigunAudio.duration);
  if (currentTrackObject && Math.abs(nigunAudio.currentTime - lastSavedAudioTime) >= 3) {
    lastSavedAudioTime = nigunAudio.currentTime;
    saveLastNigunState(currentTrackObject, nigunAudio.currentTime, nigunAudio.duration);
  }
});

nigunAudio.addEventListener("loadedmetadata", () => {
  if (pendingAudioSeekTime !== null && isFinite(nigunAudio.duration)) {
    nigunAudio.currentTime = Math.max(0, Math.min(pendingAudioSeekTime, Math.max(0, nigunAudio.duration - 2)));
    pendingAudioSeekTime = null;
  }
  curTimeLabel.textContent = formatAudioTime(nigunAudio.currentTime);
  durTimeLabel.textContent = formatAudioTime(nigunAudio.duration);
});

nigunAudio.addEventListener("play", syncMediaSessionPlaybackState);
nigunAudio.addEventListener("pause", () => {
  syncMediaSessionPlaybackState();
  if (currentTrackObject && isFinite(nigunAudio.currentTime)) {
    saveLastNigunState(currentTrackObject, nigunAudio.currentTime, nigunAudio.duration);
  }
});

nigunAudio.addEventListener("ended", () => {
  syncMediaSessionPlaybackState();
  playNextTrack(true);
});

window.addEventListener("pagehide", () => {
  if (currentTrackObject && isFinite(nigunAudio.currentTime)) {
    saveLastNigunState(currentTrackObject, nigunAudio.currentTime, nigunAudio.duration);
  }
});

if (progressSlider) {
  progressSlider.addEventListener("input", () => {
    if (isFinite(nigunAudio.duration)) {
      nigunAudio.currentTime = (progressSlider.value / 100) * nigunAudio.duration;
    }
  });
}

if (volumeSlider) {
  volumeSlider.addEventListener("input", () => {
    nigunAudio.volume = parseFloat(volumeSlider.value);
  });
}

function syncPlayerLayoutOffset() {
  const bar = document.getElementById("nigunPlayerBar");
  const scrollBtn = document.getElementById("scrollTopBtn");
  const footerEl = document.querySelector("footer");
  if (!bar || !document.body.classList.contains("player-open")) {
    if (scrollBtn) scrollBtn.style.bottom = "";
    if (footerEl) footerEl.style.paddingBottom = "";
    return;
  }
  const barHeight = bar.offsetHeight || 0;
  if (barHeight > 0) {
    if (scrollBtn) scrollBtn.style.bottom = `${barHeight + 14}px`;
    if (footerEl) footerEl.style.paddingBottom = `${barHeight + 24}px`;
  }
}

window.addEventListener("resize", syncPlayerLayoutOffset, { passive: true });
const playerBarEl = document.getElementById("nigunPlayerBar");
if (playerBarEl && typeof ResizeObserver !== "undefined") {
  new ResizeObserver(syncPlayerLayoutOffset).observe(playerBarEl);
}

const nigunCloseBtn = document.getElementById("nigunPlayerClose");
if (nigunCloseBtn) {
  nigunCloseBtn.addEventListener("click", () => {
    closeNigunPlayer();
    syncPlayerLayoutOffset();
  });
}
// ================================================================
// Горячие клавиши плеера: Space (пуск/пауза), ← / → (перемотка ±5 сек)
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;

  const activeEl = document.activeElement;
  const tagName = activeEl ? activeEl.tagName : "";
  if (
    activeEl?.id === "searchInput" ||
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    activeEl?.isContentEditable
  ) {
    return;
  }

  const pdfModal = document.getElementById("pdfModal");
  if (pdfModal && pdfModal.classList.contains("open")) return;

  if (!nigunAudio.src) return;

  if (e.code === "Space") {
    e.preventDefault();
    if (nigunAudio.paused) {
      nigunAudio.play();
      if (playPauseBtn) playPauseBtn.textContent = "❚❚";
    } else {
      nigunAudio.pause();
      if (playPauseBtn) playPauseBtn.textContent = "▶";
    }
    updateActiveTrackHighlight();
  } else if (e.code === "ArrowLeft") {
    e.preventDefault();
    if (isFinite(nigunAudio.duration)) {
      nigunAudio.currentTime = Math.max(0, nigunAudio.currentTime - 5);
    }
  } else if (e.code === "ArrowRight") {
    e.preventDefault();
    if (isFinite(nigunAudio.duration)) {
      nigunAudio.currentTime = Math.min(nigunAudio.duration, nigunAudio.currentTime + 5);
    }
  }
});
// ================================================================
// ================================================================

function parseNigunCategory(rawCat) {
  const clean = (rawCat || "").replace(/\s+/g, " ").trim();
  if (!clean) return { collection: "Прочее", subCategory: "" };

  if (clean.includes("/")) {
    const [colPart, ...subParts] = clean.split("/");
    return {
      collection: normalizeLabel(colPart) || "Прочее",
      subCategory: normalizeLabel(subParts.join("/"))
    };
  }

  if (/^том\b/i.test(clean)) {
    return {
      collection: "Нихоах",
      subCategory: normalizeLabel(clean)
    };
  }

  return {
    collection: normalizeLabel(clean),
    subCategory: ""
  };
}

function renderNigunimSection(area, query) {
  area.innerHTML = "";

  const enriched = allNigunim.map(item => {
    const meta = parseNigunCategory(item.category);
    return {
      ...item,
      collection: meta.collection,
      subCategory: meta.subCategory
    };
  });

  const collectionCounts = new Map();
  enriched.forEach(item => {
    collectionCounts.set(item.collection, (collectionCounts.get(item.collection) || 0) + 1);
  });
  const collections = [...collectionCounts.keys()];

  if (currentNigunCollection !== "ALL" && currentNigunCollection !== "FAVORITES" && !collectionCounts.has(currentNigunCollection)) {
    currentNigunCollection = "ALL";
    currentNigunCategory = "ALL";
  }

  const favNigunCount = enriched.filter(isNigunBookmarked).length;

  // 1-й уровень: Все нигуним | Нихоах | (будущие сборники) | Избранное
  const collectionsBar = document.createElement("div");
  collectionsBar.className = "sub-filters nigun-collections-bar";

  ["ALL", ...collections].forEach(col => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = currentNigunCollection === col ? "sub-btn active" : "sub-btn";
    btn.textContent = col === "ALL"
      ? `Все нигуним (${enriched.length})`
      : `${col} (${collectionCounts.get(col)})`;
    btn.onclick = () => {
      currentNigunCollection = col;
      currentNigunCategory = "ALL";
      renderContent();
    };
    collectionsBar.appendChild(btn);
  });

  const favColBtn = document.createElement("button");
  favColBtn.type = "button";
  favColBtn.className = currentNigunCollection === "FAVORITES" ? "sub-btn fav-sub-btn active" : "sub-btn fav-sub-btn";
  favColBtn.textContent = `★ Избранное (${favNigunCount})`;
  favColBtn.onclick = () => {
    currentNigunCollection = "FAVORITES";
    currentNigunCategory = "ALL";
    renderContent();
  };
  collectionsBar.appendChild(favColBtn);
  area.appendChild(collectionsBar);

  // 2-й уровень: Тома / подкатегории (показывается только внутри выбранного сборника)
  if (currentNigunCollection !== "ALL" && currentNigunCollection !== "FAVORITES") {
    const inCollection = enriched.filter(item => item.collection === currentNigunCollection);
    const uniqueSubCats = [...new Set(inCollection.map(item => item.subCategory).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));

    if (uniqueSubCats.length > 0) {
      if (currentNigunCategory !== "ALL" && !uniqueSubCats.includes(currentNigunCategory)) {
        currentNigunCategory = "ALL";
      }

      const volumesBar = document.createElement("div");
      volumesBar.className = "sub-filters nigun-volumes-bar";

      ["ALL", ...uniqueSubCats].forEach(sub => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = currentNigunCategory === sub ? "sub-btn active" : "sub-btn";
        btn.textContent = sub === "ALL" ? `Все тома (${inCollection.length})` : sub;
        btn.onclick = () => {
          currentNigunCategory = sub;
          renderContent();
        };
        volumesBar.appendChild(btn);
      });
      area.appendChild(volumesBar);
    }
  }

  const filtered = enriched.filter(item => {
    const matchCollection = currentNigunCollection === "ALL"
      || (currentNigunCollection === "FAVORITES" ? isNigunBookmarked(item) : item.collection === currentNigunCollection);
    const matchSub = currentNigunCollection === "FAVORITES" || currentNigunCategory === "ALL" || item.subCategory === currentNigunCategory;
    const matchQuery = !query ||
      item.title.toLowerCase().includes(query) ||
      item.collection.toLowerCase().includes(query) ||
      item.subCategory.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);
    return matchCollection && matchSub && matchQuery;
  });

  if (filtered.length === 0) {
    const emptyBox = document.createElement("div");
    emptyBox.className = "status-box";
    emptyBox.textContent = currentNigunCollection === "FAVORITES"
      ? "В избранном пока нет нигунов. Нажмите ☆ рядом с любым нигуном, чтобы сохранить его."
      : "Нигуны по вашему запросу не найдены";
    area.appendChild(emptyBox);
    return;
  }

  const toolbar = document.createElement("div");
  toolbar.className = "nigun-list-toolbar";

  const countInfo = document.createElement("div");
  countInfo.className = "nigun-count-info";
  countInfo.textContent = `Найдено нигунов: ${filtered.length}`;

  const playAllBtn = document.createElement("button");
  playAllBtn.type = "button";
  playAllBtn.className = "quote-btn primary";
  playAllBtn.textContent = "▶ Слушать всё подряд";
  playAllBtn.onclick = () => playNigunFromList(filtered[0], filtered);

  toolbar.append(countInfo, playAllBtn);
  area.appendChild(toolbar);

  const listWrap = document.createElement("div");
  listWrap.className = "nigun-list";

  filtered.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "nigun-row";
    row.dataset.trackKey = item.key;

    if (item.key === currentTrackKey) {
      row.classList.add("active-track");
      if (!nigunAudio.paused) row.classList.add("playing");
    }

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "nigun-row-play";
    playBtn.setAttribute("aria-label", `Слушать ${item.title}`);
    playBtn.textContent = (item.key === currentTrackKey && !nigunAudio.paused) ? "❚❚" : "▶";
    playBtn.onclick = () => {
      if (item.key === currentTrackKey && nigunAudio.src) {
        if (nigunAudio.paused) {
          nigunAudio.play();
        } else {
          nigunAudio.pause();
        }
        const barBtn = document.getElementById("nigunPlayPauseBtn");
        if (barBtn) barBtn.textContent = nigunAudio.paused ? "▶" : "❚❚";
        updateActiveTrackHighlight();
      } else {
        playNigunFromList(item, filtered);
      }
    };

    const numEl = document.createElement("span");
    numEl.className = "nigun-row-num";
    numEl.textContent = String(index + 1).padStart(2, "0");

    const infoWrap = document.createElement("div");
    infoWrap.className = "nigun-row-info";
    infoWrap.onclick = () => playNigunFromList(item, filtered);

    const titleEl = document.createElement("div");
    titleEl.className = "nigun-row-title";
    titleEl.textContent = item.title;
    infoWrap.appendChild(titleEl);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "nigun-row-actions";

    const tagLabel = currentNigunCollection === "ALL"
      ? (item.subCategory ? `${item.collection} • ${item.subCategory}` : item.collection)
      : (item.subCategory || item.collection);

    if (tagLabel) {
      const tagEl = document.createElement("span");
      tagEl.className = "nigun-row-tag";
      tagEl.textContent = tagLabel;
      actionsWrap.appendChild(tagEl);
    }

    const resolvedArticle = resolveNigunArticle(item);
    if (resolvedArticle) {
      const artBtn = document.createElement("button");
      artBtn.type = "button";
      artBtn.className = "nigun-row-article";
      artBtn.title = `Читать статью: ${resolvedArticle.title}`;
      artBtn.textContent = "Статья →";
      artBtn.onclick = (e) => {
        e.stopPropagation();
        openPdfReader(resolvedArticle.title, resolvedArticle.url, resolvedArticle.slug);
      };
      actionsWrap.appendChild(artBtn);
    }

    const bookmarked = isNigunBookmarked(item);
    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = bookmarked ? "bookmark-btn nigun-row-bookmark active" : "bookmark-btn nigun-row-bookmark";
    favBtn.title = bookmarked ? "Убрать из избранного" : "В избранное";
    favBtn.setAttribute("aria-label", bookmarked ? `Убрать ${item.title} из избранного` : `Добавить ${item.title} в избранное`);
    favBtn.setAttribute("aria-pressed", bookmarked ? "true" : "false");
    favBtn.textContent = bookmarked ? "★" : "☆";
    favBtn.onclick = (e) => {
      e.stopPropagation();
      toggleNigunBookmark(item);
      renderContent();
    };
    actionsWrap.appendChild(favBtn);

    const shareBtn = document.createElement("button");
    shareBtn.type = "button";
    shareBtn.className = "nigun-row-share";
    shareBtn.title = "Скопировать прямую ссылку на нигун";
    shareBtn.setAttribute("aria-label", `Скопировать ссылку на нигун ${item.title}`);
    shareBtn.textContent = "Скопировать ссылку";
    shareBtn.onclick = (e) => {
      e.stopPropagation();
      copyShareUrlToClipboard(item.key, shareBtn, "Скопировать ссылку");
    };
    actionsWrap.appendChild(shareBtn);

    const resolvedSrc = resolveAudioSrc(item.audio);
    if (resolvedSrc) {
      const dlLink = document.createElement("a");
      dlLink.href = resolvedSrc;
      dlLink.setAttribute("download", `${item.title.replace(/[\\/:*?"<>|]/g, "_")}.mp3`);
      dlLink.className = "nigun-row-dl";
      dlLink.title = "Скачать MP3";
      dlLink.textContent = "⬇";
      dlLink.onclick = (e) => e.stopPropagation();
      actionsWrap.appendChild(dlLink);
    }

    row.append(playBtn, numEl, infoWrap, actionsWrap);
    listWrap.appendChild(row);
  });

  area.appendChild(listWrap);
}
function buildCardElement(item, isIssue, animIndex) {
const card = document.createElement("article");
card.className = isIssue ? "card issue-card" : "card";
card.style.animationDelay = `${Math.min(animIndex * 55, 450)}ms`;
const itemKey = `${isIssue ? "issue" : "article"}-${item.id}`;
const slug = getItemDeepSlug(item, isIssue);
card.dataset.itemKey = itemKey;
card.dataset.itemSlug = slug;

const topWrapper = document.createElement("div");
const cardTop = document.createElement("div");
cardTop.className = "card-top";

const leftSpan = document.createElement("span");
leftSpan.className = "card-top-badge";
leftSpan.textContent = isIssue ? (item.type || "Выпуск") : (item.rubric || "Статья");

let rightEl;
if (!isIssue && item.author) {
  rightEl = document.createElement("button");
  rightEl.type = "button";
  rightEl.className = "card-top-meta author-top-btn";
  rightEl.title = `Показать все статьи автора: ${item.author}`;
  rightEl.textContent = item.author;
  rightEl.onclick = (e) => {
    e.stopPropagation();
    filterByAuthor(item.author, true);
  };
} else {
  rightEl = document.createElement("span");
  rightEl.className = "card-top-meta";
  rightEl.textContent = isIssue ? (item.period || "") : "";
}

cardTop.append(leftSpan, rightEl);
const cardBody = document.createElement("div");
cardBody.className = "card-body";

const titleEl = document.createElement("h2");
titleEl.className = "card-title";
titleEl.textContent = item.title;
cardBody.appendChild(titleEl);

if (item.desc) {
const descEl = document.createElement("p");
descEl.className = "card-desc";
descEl.textContent = item.desc;
cardBody.appendChild(descEl);
}

topWrapper.append(cardTop, cardBody);

const cardFooter = document.createElement("div");
cardFooter.className = "card-footer";

const actionsRow = document.createElement("div");
actionsRow.className = "card-footer-actions";

const safeLink = sanitizeUrl(item.link);

if (safeLink || !isIssue) {
const primaryRow = document.createElement("div");
primaryRow.className = "card-primary-row";

if (safeLink) {
  const readBtn = document.createElement("button");
  readBtn.type = "button";
  readBtn.className = "read-btn";
  readBtn.textContent = isIssue ? "Читать выпуск →" : "Читать материал →";
  readBtn.onclick = () => openPdfReader(item.title, safeLink, slug);
  primaryRow.appendChild(readBtn);

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.className = "card-share-btn";
  shareBtn.title = "Скопировать прямую ссылку";
  shareBtn.setAttribute("aria-label", "Скопировать ссылку");
  shareBtn.textContent = "Скопировать ссылку";
  shareBtn.onclick = () => copyShareUrlToClipboard(slug, shareBtn, "Скопировать ссылку");
  primaryRow.appendChild(shareBtn);
} else {
  const stubEl = document.createElement("span");
  stubEl.className = "read-btn";
  stubEl.style.opacity = "0.5";
  stubEl.style.cursor = "default";
  stubEl.textContent = "Файл готовится";
  primaryRow.appendChild(stubEl);
}

if (!isIssue) {
  const bookmarked = isArticleBookmarked(item);
  const favBtn = document.createElement("button");
  favBtn.type = "button";
  favBtn.className = bookmarked ? "bookmark-btn card-bookmark-btn active" : "bookmark-btn card-bookmark-btn";
  favBtn.title = bookmarked ? "Убрать из избранного" : "Добавить в избранное";
  favBtn.setAttribute("aria-label", bookmarked ? "Убрать из избранного" : "Добавить в избранное");
  favBtn.setAttribute("aria-pressed", bookmarked ? "true" : "false");
  favBtn.textContent = bookmarked ? "★" : "☆";
  favBtn.onclick = () => {
    toggleArticleBookmark(item);
    renderRubricSubBar(allArticles);
    renderContent();
  };
  primaryRow.appendChild(favBtn);
}

actionsRow.appendChild(primaryRow);
} else {
const stubEl = document.createElement("span");
stubEl.className = "read-btn";
stubEl.style.opacity = "0.5";
stubEl.style.cursor = "default";
stubEl.textContent = "Файл готовится";
actionsRow.appendChild(stubEl);
}

const safeAudio = !isIssue ? sanitizeUrl(item.audio) : "";
if (safeAudio) {
const listenBtn = document.createElement("button");
listenBtn.type = "button";
listenBtn.className = "listen-btn";
listenBtn.textContent = "♪ Слушать нигун к статье";
listenBtn.onclick = () => openNigunPlayer(item.title, safeAudio);
actionsRow.appendChild(listenBtn);
}

cardFooter.appendChild(actionsRow);
card.append(topWrapper, cardFooter);
return card;
}
function renderNewsSection(area, query) {
  area.innerHTML = "";

  const subBar = document.createElement("div");
  subBar.className = "sub-filters";
 const categories = [
    { id: "ALL", label: "Все публикации" },
    { id: "Новость ешивы", label: "Новости ешивы" },
    { id: "Новый выпуск", label: "Новые выпуски" },
    { id: "Спойлер", label: "Спойлеры" },
    { id: "Обновление сайта", label: "Обновления сайта" }
  ];

  categories.forEach(cat => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = currentNewsCategory === cat.id ? "sub-btn active" : "sub-btn";
    btn.textContent = cat.label;
    btn.onclick = () => {
      currentNewsCategory = cat.id;
      renderContent();
    };
    subBar.appendChild(btn);
  });

  area.appendChild(subBar);

  const filteredNews = allNews.filter(item => {
    const matchCat = currentNewsCategory === "ALL" || item.type.toLowerCase() === currentNewsCategory.toLowerCase();
    const matchQuery = !query ||
      item.title.toLowerCase().includes(query) ||
      item.body.toLowerCase().includes(query) ||
      item.type.toLowerCase().includes(query);
    return matchCat && matchQuery;
  });

  if (filteredNews.length === 0) {
    const emptyBox = document.createElement("div");
    emptyBox.className = "status-box";
    emptyBox.textContent = "В этом разделе пока нет публикаций";
    area.appendChild(emptyBox);
    return;
  }

  const grid = document.createElement("div");
  grid.className = "grid";

  filteredNews.forEach((item, index) => {
    const card = document.createElement("article");
    let typeClass = "card";
    const typeLower = (item.type || "").toLowerCase();
    if (typeLower.includes("выпуск")) typeClass += " news-release";
    else if (typeLower.includes("спойлер")) typeClass += " news-spoiler";
    else if (typeLower.includes("обновлен") || typeLower.includes("сайт")) typeClass += " news-site-update";
    card.className = typeClass;
    card.style.animationDelay = `${Math.min(index * 55, 450)}ms`;

    const topWrapper = document.createElement("div");

    const cardTop = document.createElement("div");
    cardTop.className = "card-top";
    const leftSpan = document.createElement("span");
    leftSpan.textContent = item.type || "Новость";
    const rightSpan = document.createElement("span");
    rightSpan.textContent = item.date || "";
    cardTop.append(leftSpan, rightSpan);
    topWrapper.appendChild(cardTop);

    const safePhotoUrl = sanitizeUrl(item.photo);
    if (safePhotoUrl) {
      const photoWrap = document.createElement("div");
      photoWrap.className = "card-photo-wrap";
      const imgEl = document.createElement("img");
      imgEl.src = safePhotoUrl;
      imgEl.alt = item.title || "Иллюстрация публикации";
      imgEl.className = "card-photo";
      imgEl.loading = "lazy";
      imgEl.onerror = () => { photoWrap.style.display = "none"; };
      photoWrap.appendChild(imgEl);
      topWrapper.appendChild(photoWrap);
    }

    const cardBody = document.createElement("div");
    cardBody.className = "card-body";
    const titleEl = document.createElement("h2");
    titleEl.className = "card-title";
    titleEl.textContent = item.title;
    cardBody.appendChild(titleEl);

    if (item.body) {
      const descEl = document.createElement("p");
      descEl.className = "card-desc";
      descEl.textContent = item.body;
      cardBody.appendChild(descEl);
    }

    topWrapper.appendChild(cardBody);

    const cardFooter = document.createElement("div");
    cardFooter.className = "card-footer";
    const safePostUrl = sanitizeUrl(item.link) || "https://t.me/Igud_Talmidei_Haeshivot_5787";

    const tgLink = document.createElement("a");
    tgLink.href = safePostUrl;
    tgLink.target = "_blank";
    tgLink.rel = "noopener noreferrer";
    tgLink.className = "read-btn";
    tgLink.textContent = "Открыть пост в Telegram ↗";
    cardFooter.appendChild(tgLink);

    card.append(topWrapper, cardFooter);
    grid.appendChild(card);
  });

  area.appendChild(grid);
}

function renderDonateSection(area) {
  const layout = document.createElement("div");
  layout.className = "donate-layout";

  const donateBox = document.createElement("section");
  donateBox.className = "donate-box";
  donateBox.innerHTML = `
    <h2>Поддержать проекты сообщества АТО</h2>
    <p>Каждый выпуск «Кунтрес Тмимим», издание койвецов и проекты для учеников ешивы становятся возможными благодаря вашей поддержке.</p>
    <ul class="donate-list">
      <li>Печать новых тиражей журнала и койвецов</li>
      <li>Поддержка команды АТО</li>
    </ul>
  `;

  const ctaBtn = document.createElement("a");
  ctaBtn.href = sanitizeUrl(DONATION_URL) || "https://t.me/ATO_Moscow";
  ctaBtn.target = "_blank";
  ctaBtn.rel = "noopener noreferrer";
  ctaBtn.className = "donate-cta";
  ctaBtn.textContent = "Поддержать АТО →";
  donateBox.appendChild(ctaBtn);

  const patronsBox = document.createElement("section");
  patronsBox.className = "patrons-box";

  const patronsHeader = document.createElement("div");
  patronsHeader.className = "patrons-header";
  patronsHeader.innerHTML = `<h2>Топ-10 меценатов АТО</h2><span>Благодарность редакции</span>`;
  patronsBox.appendChild(patronsHeader);

  const topTen = allPatrons.slice(0, 10);
  if (topTen.length === 0) {
    const emptyNote = document.createElement("div");
    emptyNote.style.padding = "2rem 1.25rem";
    emptyNote.style.textAlign = "center";
    emptyNote.style.color = "#4A607A";
    emptyNote.textContent = "Список меценатов обновляется.";
    patronsBox.appendChild(emptyNote);
  } else {
    topTen.forEach((patron, index) => {
      const row = document.createElement("div");
      row.className = index < 3 ? "patron-row top-3" : "patron-row";

      const rankEl = document.createElement("div");
      rankEl.className = "patron-rank";
      rankEl.textContent = String(index + 1).padStart(2, "0");

      const infoEl = document.createElement("div");
      const nameEl = document.createElement("div");
      nameEl.className = "patron-name";
      nameEl.textContent = patron.name;
      infoEl.appendChild(nameEl);

      if (patron.dedication) {
        const dedEl = document.createElement("div");
        dedEl.className = "patron-dedication";
        dedEl.textContent = patron.dedication;
        infoEl.appendChild(dedEl);
      }

      const tierEl = document.createElement("div");
      tierEl.className = "patron-tier";
      tierEl.textContent = patron.tier || "Меценат АТО";

      row.append(rankEl, infoEl, tierEl);
      patronsBox.appendChild(row);
    });
  }

  layout.append(donateBox, patronsBox);
  area.innerHTML = "";
  area.appendChild(layout);
}

function buildAnonQuestionBanner(compact = false) {
  const box = document.createElement("section");
  box.className = compact ? "anon-question-bar compact" : "anon-question-bar";
  box.setAttribute("aria-label", "Анонимный вопрос или предложение темы");
  box.innerHTML = `
    <div class="anon-question-info">
      <div class="anon-question-eyebrow">
        <span class="diamond"></span>
        <span>Обратная связь и идеи</span>
      </div>
      <p class="anon-question-text">Есть вопрос к редакции, личная тема или предложение для нового выпуска? Напишите нам анонимно через бота АТО.</p>
    </div>
    <a href="${ATO_BOT_URL}" target="_blank" rel="noopener noreferrer" class="anon-question-btn">
      <span>Анонимный вопрос / предложить тему</span>
      <span>↗</span>
    </a>
  `;
  return box;
}

function renderAboutSection(area) {
  area.innerHTML = `
    <div class="about-layout">
      <section class="about-hero">
        <h2>Игуд Талмидей а-Ешивот Москва (АТО) • תשפ״ז</h2>
        <p>Сообщество АТО — это пространство для Тмимим, учёбы и общих инициатив учеников ешив. Мы объединяем ребят вокруг изучения Торы и Хасидута, издательских проектов и атмосферы, в которой каждый Томим может проявить себя, поделиться мыслями и стать частью общего дела.</p>
      </section>

      <div class="about-grid">
        <article class="about-card">
          <div class="about-card-tag"><span class="diamond"></span><span>Направление 01</span></div>
          <h3>Издательство и журналы</h3>
          <p>Выпуск ежемесячного журнала «Кунтрес Тмимим» и тематических койвецов к хасидским датам — от глубоких разборов маамаров и сихот Ребе до исторических хроник, интервью и нигунов месяца.</p>
        </article>

        <article class="about-card">
          <div class="about-card-tag"><span class="diamond"></span><span>Направление 02</span></div>
          <h3>Взаимопомощь и мивцоим</h3>
          <p>Координация общих выездов на мивцоим, поддержка инициатив учеников и сохранение архива жизни ешивы.</p>
        </article>
      </div>

      <div class="about-contact-bar">
        <p class="about-contact-text">
          По всем вопросам участия в жизни сообщества и инициативам АТО обращайтесь в аккаунт <a href="https://t.me/ATO_Moscow" target="_blank" rel="noopener noreferrer">@ATO_Moscow</a>, а за актуальными объявлениями следите в официальном канале <a href="https://t.me/Igud_Talmidei_Haeshivot_5787" target="_blank" rel="noopener noreferrer">@Igud_Talmidei_Haeshivot_5787</a>.
        </p>
        <a href="https://t.me/ATO_Moscow" target="_blank" rel="noopener noreferrer" class="about-contact-btn">
          <span>Связаться с АТО (@ATO_Moscow)</span>
          <span>→</span>
        </a>
      </div>
    </div>
  `;
  const layoutEl = area.querySelector(".about-layout");
  if (layoutEl) {
    layoutEl.appendChild(buildAnonQuestionBanner(false));
  }
}

function renderContent() {
  const area = document.getElementById("contentArea");

  if (currentMode === "DONATE") {
    renderDonateSection(area);
    return;
  }

  if (currentMode === "ABOUT") {
    renderAboutSection(area);
    return;
  }

  if (currentMode === "QUIZZES") {
    renderQuizzesSection(area);
    return;
  }

  if (sheetsLoadFailed) {
    area.innerHTML = '<div class="status-box">Не удалось загрузить данные. Проверьте публикацию листов в интернет.</div>';
    return;
  }

  const query = document.getElementById("searchInput").value.toLowerCase().trim();

  if (currentMode === "NIGUNIM") {
    renderNigunimSection(area, query);
    return;
  }

  if (currentMode === "NEWS") {
    renderNewsSection(area, query);
    return;
  }

  if (currentMode === "ISSUES") {
    const filteredIssues = allIssues.filter(item => {
      return !query ||
        item.title.toLowerCase().includes(query) ||
        item.type.toLowerCase().includes(query) ||
        item.period.toLowerCase().includes(query) ||
        item.desc.toLowerCase().includes(query);
    });

    if (filteredIssues.length === 0) {
      area.innerHTML = '<div class="status-box">Готовые выпуски по вашему запросу не найдены</div>';
      return;
    }

    const grid = document.createElement("div");
    grid.className = "grid";
    filteredIssues.forEach((item, idx) => grid.appendChild(buildCardElement(item, true, idx)));
    area.innerHTML = "";
    area.appendChild(grid);
    return;
  }

const filtered = allArticles.filter(item => {
    const matchRubric = currentRubric === "ALL"
      || (currentRubric === "FAVORITES" ? isArticleBookmarked(item) : item.rubric === currentRubric);
    const matchAuthor = currentAuthor === "ALL" || item.author === currentAuthor;
    const matchCalendar = !currentCalendarFilter || currentCalendarFilter.keys.has(`article-${item.id}`);
    const matchQuery = !query ||
      item.title.toLowerCase().includes(query) ||
      item.author.toLowerCase().includes(query) ||
      item.desc.toLowerCase().includes(query);
    return matchRubric && matchAuthor && matchCalendar && matchQuery;
  });

  area.innerHTML = "";

  if (currentCalendarFilter) {
    const calBar = document.createElement("section");
    calBar.className = "calendar-filter-bar";
    calBar.innerHTML = `
      <div class="calendar-filter-text">
        <span class="diamond"></span>
        <span>Материалы по теме: <strong>${currentCalendarFilter.label}</strong></span>
      </div>
    `;
    const resetCalBtn = document.createElement("button");
    resetCalBtn.type = "button";
    resetCalBtn.className = "quote-btn primary";
    resetCalBtn.textContent = "Все статьи ×";
    resetCalBtn.onclick = () => {
      currentCalendarFilter = null;
      renderContent();
    };
    calBar.appendChild(resetCalBtn);
    area.appendChild(calBar);
  }

  if (currentAuthor !== "ALL") {
    const totalByAuthor = allArticles.filter(a => a.author === currentAuthor).length;
    const rubricsByAuthor = [...new Set(allArticles.filter(a => a.author === currentAuthor).map(a => a.rubric).filter(Boolean))];
    const authorSlug = `author-${encodeURIComponent(toAuthorSlug(currentAuthor))}`;

    const profileBar = document.createElement("section");
    profileBar.className = "author-profile-bar";
    profileBar.setAttribute("aria-label", `Профиль автора: ${currentAuthor}`);
    profileBar.innerHTML = `
      <div class="author-profile-info">
        <div class="author-profile-eyebrow">
          <span class="diamond"></span>
          <span>Автор сообщества АТО</span>
        </div>
        <div class="author-profile-name">${currentAuthor}</div>
        <div class="author-profile-stats">
          В архиве: <strong>${pluralizeArticles(totalByAuthor)}</strong>${rubricsByAuthor.length ? ` • Рубрики: ${rubricsByAuthor.join(", ")}` : ""}
        </div>
      </div>
      <div class="author-profile-actions" id="authorProfileActions"></div>
    `;

    area.appendChild(profileBar);

    const actionsEl = profileBar.querySelector("#authorProfileActions");
    const shareAuthorBtn = document.createElement("button");
    shareAuthorBtn.type = "button";
    shareAuthorBtn.className = "quote-btn";
    shareAuthorBtn.textContent = "Поделиться автором";
    shareAuthorBtn.onclick = () => copyShareUrlToClipboard(authorSlug, shareAuthorBtn, "Поделиться автором");

    const resetAuthorBtn = document.createElement("button");
    resetAuthorBtn.type = "button";
    resetAuthorBtn.className = "quote-btn primary";
    resetAuthorBtn.textContent = "Все авторы ×";
    resetAuthorBtn.onclick = () => filterByAuthor("ALL", false);

    actionsEl.append(shareAuthorBtn, resetAuthorBtn);
  }

  if (filtered.length === 0) {
    const emptyBox = document.createElement("div");
    emptyBox.className = "status-box";
    emptyBox.textContent = currentRubric === "FAVORITES"
      ? "В избранном пока нет статей. Нажмите ☆ на карточке любого материала, чтобы сохранить его."
      : "По вашему запросу материалы не найдены";
    area.appendChild(emptyBox);
    area.appendChild(buildAnonQuestionBanner(true));
    return;
  }

  const grid = document.createElement("div");
  grid.className = "grid";
  filtered.forEach((item, idx) => grid.appendChild(buildCardElement(item, false, idx)));
  area.appendChild(grid);
  area.appendChild(buildAnonQuestionBanner(true));
}
async function fetchSheetText(url, cacheKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    try { localStorage.setItem(`ato_cache_${cacheKey}`, text); } catch (_) {}
    return text;
  } catch (err) {
    try {
      const cached = localStorage.getItem(`ato_cache_${cacheKey}`);
      if (cached) return cached;
    } catch (_) {}
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function init() {
  setupFilters(allArticles);

  try {
    const settled = await Promise.allSettled([
      fetchSheetText(ARTICLES_CSV_URL, "articles"),
      fetchSheetText(ISSUES_CSV_URL, "issues"),
      fetchSheetText(PATRONS_CSV_URL, "patrons"),
      fetchSheetText(NEWS_CSV_URL, "news"),
      fetchSheetText(NIGUNIM_CSV_URL, "nigunim")
    ]);
    const [sArticles, sIssues, sPatrons, sNews, sNigunim] = settled;
    const anyLoaded = settled.some(r => r.status === "fulfilled");
    if (!anyLoaded) throw new Error("All Google Sheets CSV fetches failed");

 if (sArticles.status === "fulfilled") {
      const rows = parseCSV(sArticles.value);
      allArticles = rows.slice(1)
        .filter(r => r[0])
        .map((r, i) => ({
          id: i + 1,
          title: r[0] || "",
          rubric: normalizeLabel(r[1]),
          author: r[2] || "",
          desc: r[3] || "",
          link: r[4] || "",
          audio: r[5] || "",
          calendarTags: r[6] || ""
        }));
    }

    if (sIssues.status === "fulfilled") {
      const rows = parseCSV(sIssues.value);
      allIssues = rows.slice(1)
        .filter(r => r[0])
        .map((r, i) => ({
          id: i + 1,
          title: r[0] || "",
          type: normalizeLabel(r[1]),
          period: r[2] || "",
          desc: r[3] || "",
          link: r[4] || "",
          calendarTags: r[5] || ""
        }));
    }
    
    if (sPatrons.status === "fulfilled") {
      const rows = parseCSV(sPatrons.value);
      allPatrons = rows.slice(1)
        .filter(r => r[0])
        .map(r => ({
          name: r[0] || "",
          tier: r[1] || "",
          dedication: r[2] || ""
        }));
    }

    if (sNews.status === "fulfilled") {
      const rows = parseCSV(sNews.value);
      allNews = rows.slice(1)
        .filter(r => r[0] || r[1])
        .map(r => ({
          type: normalizeLabel(r[0]),
          title: r[1] || "",
          date: r[2] || "",
          body: r[3] || "",
          link: r[4] || "",
          photo: r[5] || ""
        }));
    }

    if (sNigunim.status === "fulfilled") {
      const rows = parseCSV(sNigunim.value);
      allNigunim = rows.slice(1)
        .filter(r => r[0] && r[2])
        .map((r, i) => ({
          id: i + 1,
          key: `nigun-${i + 1}`,
          title: r[0] || "",
          category: normalizeLabel(r[1]),
          audio: r[2] || "",
          articleLink: r[3] || ""
        }));
    }

    let manualQuotes = [];
    if (QUOTES_CSV_URL) {
      try {
        const qText = await fetchSheetText(QUOTES_CSV_URL, "quotes");
        const rows = parseCSV(qText);
        const header = (rows[0] || []).map(h => String(h || "").trim().toLowerCase());
        const findCol = (patterns, fallback) => {
          const idx = header.findIndex(h => patterns.some(p => h.includes(p)));
          return idx >= 0 ? idx : fallback;
        };
        const cText = findCol(["цитат", "текст", "quote", "мысл"], 0);
        const cSource = findCol(["источник", "автор", "source", "author"], 1);
        const cLink = findCol(["pdf", "ссылк", "link", "url", "стать"], 2);
        const cDate = findCol(["дат", "date", "день"], -1);
        const cAudio = findCol(["аудио", "audio", "mp3", "звук"], -1);
        manualQuotes = rows.slice(1)
          .filter(r => r[cText] && String(r[cText]).trim())
          .map((r, i) => ({
            id: i + 1,
            text: String(r[cText] || "").trim(),
            source: (cSource >= 0 && r[cSource]) ? String(r[cSource]).trim() : "Сообщество АТО",
            title: (cSource >= 0 && r[cSource]) ? String(r[cSource]).trim() : "Статья АТО",
            link: (cLink >= 0 && r[cLink]) ? String(r[cLink]).trim() : "",
            date: (cDate >= 0 && r[cDate]) ? String(r[cDate]).trim() : "",
            audio: (cAudio >= 0 && r[cAudio]) ? String(r[cAudio]).trim() : ""
          }));
      } catch (qErr) {
        console.warn("Quotes CSV unavailable:", qErr);
      }
    }
allQuotes = buildQuotesPool(manualQuotes, allArticles);

    renderFeaturedIssue();
    renderCalendarContextWidget();
    renderDailyQuote();
    renderResumeNigunBanner();
    setupFilters(allArticles);
    renderContent();
    handleHashNavigation();
    sheetsLoadFailed = false;
  } catch (err) {
    console.error("Ошибка init():", err);
    sheetsLoadFailed = true;
    renderRubricSubBar(allArticles);
    renderContent();
  } finally {
    hideAtoPreloader();
  }
}

function hideAtoPreloader() {
  const preloader = document.getElementById("atoPreloader");
  if (!preloader || preloader.classList.contains("hidden")) return;
  preloader.classList.add("hidden");
  setTimeout(() => preloader.remove(), 500);
}

// Предохранитель: убираем прелоадер не позднее 2.5 сек даже при медленной сети
setTimeout(hideAtoPreloader, 2500);

async function loadMoscowZmanim() {
  const candleEl = document.getElementById("candleTime");
  const havdalahEl = document.getElementById("havdalahTime");
  const havdalahLabelEl = havdalahEl.previousElementSibling;

  try {
    const res = await fetch("https://www.hebcal.com/shabbat?cfg=json&geonameid=524901&b=18&M=on");
    if (!res.ok) throw new Error("Ошибка загрузки зманим");
    const data = await res.json();

    const getTimeMsk = (isoStr) => new Date(isoStr).toLocaleTimeString("ru-RU", {
      timeZone: "Europe/Moscow",
      hour: "2-digit",
      minute: "2-digit"
    });
    const getWeekdayEn = (isoStr) => new Date(isoStr).toLocaleDateString("en-US", {
      timeZone: "Europe/Moscow",
      weekday: "short"
    });
    const getWeekdayRu = (isoStr) => new Date(isoStr).toLocaleDateString("ru-RU", {
      timeZone: "Europe/Moscow",
      weekday: "short"
    });

    const havdalah = data.items.find(item => item.category === "havdalah");
    const candlesList = data.items.filter(item =>
      item.category === "candles" &&
      (!havdalah || new Date(item.date) < new Date(havdalah.date))
    );

    const isRegularShabbat =
      candlesList.length === 1 &&
      getWeekdayEn(candlesList[0].date) === "Fri" &&
      havdalah &&
      getWeekdayEn(havdalah.date) === "Sat";

    if (isRegularShabbat) {
      candleEl.textContent = getTimeMsk(candlesList[0].date);
      havdalahLabelEl.textContent = "Выход Шаббата:";
      havdalahEl.textContent = getTimeMsk(havdalah.date);
    } else {
      if (candlesList.length > 0) {
        candleEl.textContent = candlesList
          .map(c => `${getWeekdayRu(c.date)} ${getTimeMsk(c.date)}`)
          .join(", ");
      }
      if (havdalah) {
        const isSat = getWeekdayEn(havdalah.date) === "Sat";
        havdalahLabelEl.textContent = isSat ? "Выход праздника / Шаббата:" : "Выход праздника:";
        havdalahEl.textContent = `${getWeekdayRu(havdalah.date)} ${getTimeMsk(havdalah.date)}`;
      }
    }
  } catch (err) {
    candleEl.textContent = "—";
    havdalahEl.textContent = "—";
  }
}

document.getElementById("searchInput").addEventListener("input", (e) => {
  if (e.target && e.target.value.trim() === "770" && typeof unlockSecret770 === "function") {
    unlockSecret770();
  }
  renderContent();
});

// ================= ВИКТОРИНА НЕДЕЛЬНОЙ ГЛАВЫ И ТЕСТЫ =================
const DEFAULT_QUIZ_CATEGORIES = ["Недельные главы", "Сихот Ребе"];
const QUIZ_BLITZ_CATEGORY = "⚡ Случайный блиц (5)";
const DEFAULT_QUIZ_LEVELS = ["Лёгкий", "Сложный"];

const quizState = {
  items: [],
  loading: true,
  category: "Недельные главы",
  topic: "",
  level: "Лёгкий",
  index: 0,
  score: 0,
  selectedIndex: null,
  finished: false,
  blitzQuestions: [],
  isNewRecord: false
};

function generateBlitzQuestions(level) {
  const byLevel = quizState.items.filter(i => i.level === level);
  const pool = [...(byLevel.length >= 5 ? byLevel : quizState.items)];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 5);
}

function getQuizBestStorageKey() {
  if (quizState.category === QUIZ_BLITZ_CATEGORY) {
    return `blitz::${quizState.level}`;
  }
  return `${quizState.category}::${quizState.topic || "default"}::${quizState.level}`;
}

function getQuizBestRecord(key) {
  const map = readJsonStorage(QUIZ_BEST_STORAGE_KEY, {});
  const rec = map && typeof map === "object" ? map[key] : null;
  return rec && typeof rec.bestScore === "number" && typeof rec.total === "number" ? rec : null;
}

function saveQuizBestRecord(key, score, total) {
  if (!total || total <= 0) return false;
  const map = readJsonStorage(QUIZ_BEST_STORAGE_KEY, {});
  const safeMap = map && typeof map === "object" ? map : {};
  const prev = safeMap[key];
  const prevRatio = prev && prev.total > 0 ? prev.bestScore / prev.total : -1;
  const newRatio = score / total;
  const isBetter = !prev || newRatio > prevRatio || (newRatio === prevRatio && score > prev.bestScore);
  if (isBetter) {
    safeMap[key] = { bestScore: score, total, updatedAt: Date.now() };
    writeJsonStorage(QUIZ_BEST_STORAGE_KEY, safeMap);
    return true;
  }
  return false;
}

function parseCorrectOptionIndex(val) {
  const clean = String(val || "").trim().toUpperCase();
  const map = { A: 0, B: 1, C: 2, D: 3, "А": 0, "Б": 1, "В": 2, "Г": 3 };
  if (clean in map) return map[clean];
  const num = parseInt(clean, 10);
  if (!Number.isNaN(num) && num >= 0 && num <= 3) return num;
  return 0;
}

function normalizeQuizItem(raw) {
  if (!raw) return null;
  const question = (raw.question || "").trim();
  const options = Array.isArray(raw.options)
    ? raw.options.map(o => String(o || "").trim()).filter(Boolean)
    : [raw.option_a, raw.option_b, raw.option_c, raw.option_d].map(o => String(o || "").trim()).filter(Boolean);
  if (!question || options.length < 2) return null;

  const rawLevel = (raw.level || "Лёгкий").trim();
  const level = /слож/i.test(rawLevel) ? "Сложный" : "Лёгкий";

  return {
    category: (raw.category || "Недельные главы").trim(),
    topic: (raw.topic || "Вайигаш").trim(),
    level,
    question,
    options,
    correctIndex: typeof raw.correctIndex === "number" ? raw.correctIndex : parseCorrectOptionIndex(raw.correct),
    source: (raw.source || "").trim(),
    explanation: (raw.explanation || "").trim()
  };
}

function getQuizCategories() {
  const fromData = [...new Set(quizState.items.map(i => i.category).filter(Boolean))];
  const merged = [...DEFAULT_QUIZ_CATEGORIES];
  fromData.forEach(c => {
    if (!merged.includes(c)) merged.push(c);
  });
  if (quizState.items.length > 0 && !merged.includes(QUIZ_BLITZ_CATEGORY)) {
    merged.push(QUIZ_BLITZ_CATEGORY);
  }
  return merged;
}

function getQuizTopics(category) {
  if (category === QUIZ_BLITZ_CATEGORY) return [];
  return [...new Set(
    quizState.items
      .filter(i => i.category === category)
      .map(i => i.topic)
      .filter(Boolean)
  )];
}

function ensureValidQuizSelection() {
  if (quizState.category === QUIZ_BLITZ_CATEGORY) {
    quizState.topic = "";
    if (quizState.blitzQuestions.length === 0 && quizState.items.length > 0) {
      quizState.blitzQuestions = generateBlitzQuestions(quizState.level);
    }
    return;
  }
  const topics = getQuizTopics(quizState.category);
  if (topics.length === 0) {
    quizState.topic = "";
  } else if (!topics.includes(quizState.topic)) {
    quizState.topic = topics[0];
  }
}

async function loadParshaQuiz() {
  quizState.loading = true;
  let items = [];

  try {
    const csvText = await fetchSheetText(QUIZZES_CSV_URL, "quizzes");
    const rows = parseCSV(csvText);
    items = rows.slice(1)
      .map(r => normalizeQuizItem({
        category: r[0],
        topic: r[1],
        level: r[2],
        question: r[3],
        option_a: r[4],
        option_b: r[5],
        option_c: r[6],
        option_d: r[7],
        correct: r[8],
        source: r[9],
        explanation: r[10]
      }))
      .filter(Boolean);
  } catch (err) {
    console.warn("Quizzes Google Sheet unavailable, falling back to data/quiz.json:", err);
  }

  if (items.length === 0) {
    try {
      const res = await fetch("data/quiz.json");
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data.items) ? data.items : [];
        items = rawList.map(normalizeQuizItem).filter(Boolean);
      }
    } catch (jsonErr) {
      console.warn("data/quiz.json fallback failed:", jsonErr);
    }
  }

  quizState.items = items;
  quizState.loading = false;
  ensureValidQuizSelection();

  if (currentMode === "QUIZZES") {
    renderContent();
  }
}

function resetQuizProgress(regenerateBlitz = false) {
  quizState.index = 0;
  quizState.score = 0;
  quizState.selectedIndex = null;
  quizState.finished = false;
  quizState.isNewRecord = false;
  if (quizState.category === QUIZ_BLITZ_CATEGORY && (regenerateBlitz || quizState.blitzQuestions.length === 0)) {
    quizState.blitzQuestions = generateBlitzQuestions(quizState.level);
  }
}

function getQuizVerdict(score, total) {
  const ratio = total > 0 ? score / total : 0;
  if (ratio === 1) return "Безупречно! Глубокое понимание темы и первоисточников.";
  if (ratio >= 0.8) return "Отличный результат! Уверенное знание деталей и комментариев.";
  if (ratio >= 0.6) return "Хороший уровень! Осталось освежить пару тонкостей в источниках.";
  return "Отличный повод заглянуть в главу с комментарием Раши и сихот Ребе.";
}

function renderQuizzesSection(area) {
  if (!area) return;

  if (quizState.loading && quizState.items.length === 0) {
    area.innerHTML = '<div class="status-box">Загрузка тестов...</div>';
    return;
  }

  ensureValidQuizSelection();

  const shell = document.createElement("div");
  shell.className = "quizzes-shell";

  const card = document.createElement("section");
  card.className = "parsha-quiz-card";
  card.setAttribute("aria-label", "Тесты сообщества АТО");

  const header = document.createElement("div");
  header.className = "quiz-header";

  const titleGroup = document.createElement("div");
  titleGroup.className = "quiz-title-group";

  const eyebrow = document.createElement("div");
  eyebrow.className = "quiz-eyebrow";
  const diamond = document.createElement("span");
  diamond.className = "diamond";
  const eyebrowText = document.createElement("span");
  eyebrowText.textContent = quizState.level === "Сложный"
    ? "Раши, Мидраши и сихот Ребе"
    : "Пшат и комментарий Раши";
  eyebrow.append(diamond, eyebrowText);

  const headingRow = document.createElement("div");
  headingRow.className = "quiz-heading-row";
  const heading = document.createElement("h2");
  heading.className = "quiz-heading";
  heading.textContent = quizState.category === QUIZ_BLITZ_CATEGORY
    ? "Случайный блиц: 5 вопросов"
    : (quizState.topic ? `${quizState.category}: ${quizState.topic}` : quizState.category);
  headingRow.appendChild(heading);

  const bestKey = getQuizBestStorageKey();
  const bestRecord = getQuizBestRecord(bestKey);
  if (bestRecord) {
    const bestPill = document.createElement("span");
    bestPill.className = "quiz-best-pill";
    bestPill.textContent = `🏆 Лучший результат: ${bestRecord.bestScore}/${bestRecord.total}`;
    headingRow.appendChild(bestPill);
  }

  titleGroup.append(eyebrow, headingRow);

  const toggle = document.createElement("div");
  toggle.className = "quiz-tier-toggle";
  toggle.setAttribute("role", "tablist");
  toggle.setAttribute("aria-label", "Уровень сложности теста");

  DEFAULT_QUIZ_LEVELS.forEach((lvl) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = quizState.level === lvl ? "quiz-tier-btn active" : "quiz-tier-btn";
    btn.textContent = lvl;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", quizState.level === lvl ? "true" : "false");
    btn.onclick = () => {
      quizState.level = lvl;
      resetQuizProgress(true);
      renderQuizzesSection(area);
    };
    toggle.appendChild(btn);
  });

  header.append(titleGroup, toggle);
  card.appendChild(header);

  const controlsBar = document.createElement("div");
  controlsBar.className = "quiz-controls-bar";

  const catRow = document.createElement("div");
  catRow.className = "quiz-category-tabs";
  const catLabel = document.createElement("span");
  catLabel.className = "quiz-control-label";
  catLabel.textContent = "Раздел:";
  catRow.appendChild(catLabel);

  getQuizCategories().forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = quizState.category === cat ? "quiz-cat-btn active" : "quiz-cat-btn";
    btn.textContent = cat;
    btn.onclick = () => {
      quizState.category = cat;
      ensureValidQuizSelection();
      resetQuizProgress(true);
      renderQuizzesSection(area);
    };
    catRow.appendChild(btn);
  });
  controlsBar.appendChild(catRow);

  const topics = getQuizTopics(quizState.category);
  if (topics.length > 0) {
    const topicRow = document.createElement("div");
    topicRow.className = "quiz-topic-pills";
    const topicLabel = document.createElement("span");
    topicLabel.className = "quiz-control-label";
    topicLabel.textContent = quizState.category === "Недельные главы" ? "Глава:" : "Тема:";
    topicRow.appendChild(topicLabel);

    topics.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = quizState.topic === t ? "quiz-topic-btn active" : "quiz-topic-btn";
      btn.textContent = t;
      btn.onclick = () => {
        quizState.topic = t;
        resetQuizProgress();
        renderQuizzesSection(area);
      };
      topicRow.appendChild(btn);
    });
    controlsBar.appendChild(topicRow);
  }

  card.appendChild(controlsBar);

  const questions = quizState.category === QUIZ_BLITZ_CATEGORY
    ? quizState.blitzQuestions
    : quizState.items.filter(i =>
        i.category === quizState.category &&
        (!quizState.topic || i.topic === quizState.topic) &&
        i.level === quizState.level
      );

  if (questions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "quiz-empty-state";
    empty.textContent = `В разделе «${quizState.category}» (${quizState.level}) пока нет вопросов. Новые тесты появятся здесь позже.`;
    card.appendChild(empty);
    shell.appendChild(card);
    area.innerHTML = "";
    area.appendChild(shell);
    return;
  }

  if (quizState.finished) {
    const resultBox = document.createElement("div");
    resultBox.className = "quiz-result-box";

    const banner = document.createElement("div");
    banner.className = "quiz-score-banner";

    const scoreMain = document.createElement("div");
    scoreMain.className = "quiz-score-main";
    const scoreLabel = document.createElement("div");
    scoreLabel.className = "quiz-score-label";
    scoreLabel.textContent = `Уровень: ${quizState.level}`;
    const scoreValue = document.createElement("div");
    scoreValue.className = "quiz-score-value";
    scoreValue.textContent = `${quizState.score} из ${questions.length}`;
    scoreMain.append(scoreLabel, scoreValue);

    const verdict = document.createElement("p");
    verdict.className = "quiz-score-verdict";
    verdict.textContent = getQuizVerdict(quizState.score, questions.length);

    const updatedBest = getQuizBestRecord(bestKey);
    if (updatedBest) {
      const bestLine = document.createElement("div");
      bestLine.className = "quiz-result-best";
      bestLine.textContent = quizState.isNewRecord
        ? `🎉 Новый личный рекорд! Лучший результат: ${updatedBest.bestScore}/${updatedBest.total}`
        : `🏆 Лучший результат: ${updatedBest.bestScore}/${updatedBest.total}`;
      verdict.appendChild(bestLine);
    }

    banner.append(scoreMain, verdict);
    resultBox.appendChild(banner);

    const shareUrl = `${window.location.origin}${window.location.pathname}#quizzes`;
    const quizTitle = quizState.category === QUIZ_BLITZ_CATEGORY
      ? "Случайный блиц (5 вопросов)"
      : (quizState.topic ? `${quizState.category}: ${quizState.topic}` : quizState.category);
    const shareText = `Прошёл тест «${quizTitle}» на сайте АТО на ${quizState.score}/${questions.length}! Попробуй и ты: https://igud-talmidei-haeshivot-moscow.github.io/ato-site/`;

    const actions = document.createElement("div");
    actions.className = "quiz-result-actions";

    const shareResultBtn = document.createElement("button");
    shareResultBtn.type = "button";
    shareResultBtn.className = "quiz-tg-btn";
    shareResultBtn.textContent = "Поделиться результатом";
    shareResultBtn.onclick = async () => {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: "Тест АТО",
            text: shareText,
            url: "https://igud-talmidei-haeshivot-moscow.github.io/ato-site/",
          });
          return;
        } catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(shareText);
        shareResultBtn.textContent = "✓ Скопировано";
        showAtoToast("Результат скопирован ✓");
        setTimeout(() => {
          shareResultBtn.textContent = "Поделиться результатом";
        }, 2000);
      } catch (_) {
        prompt("Скопируйте результат:", shareText);
      }
    };

    const tgLink = document.createElement("a");
    tgLink.className = "quote-btn";
    tgLink.href = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
    tgLink.target = "_blank";
    tgLink.rel = "noopener noreferrer";
    tgLink.textContent = "В Telegram ↗";

    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "quote-btn";
    retryBtn.textContent = quizState.category === QUIZ_BLITZ_CATEGORY ? "Новый блиц ↻" : "Пройти снова";
    retryBtn.onclick = () => {
      resetQuizProgress(true);
      renderQuizzesSection(area);
    };

    const otherLevel = quizState.level === "Лёгкий" ? "Сложный" : "Лёгкий";
    const otherBtn = document.createElement("button");
    otherBtn.type = "button";
    otherBtn.className = "quote-btn primary";
    otherBtn.textContent = `Уровень «${otherLevel}» →`;
    otherBtn.onclick = () => {
      quizState.level = otherLevel;
      resetQuizProgress(true);
      renderQuizzesSection(area);
    };

    actions.append(shareResultBtn, tgLink, retryBtn, otherBtn);
    resultBox.appendChild(actions);

    card.appendChild(resultBox);
    shell.appendChild(card);
    area.innerHTML = "";
    area.appendChild(shell);
    return;
  }

  const currentQ = questions[quizState.index];
  const answered = quizState.selectedIndex !== null;

  const metaBar = document.createElement("div");
  metaBar.className = "quiz-meta-bar";
  const qCounter = document.createElement("span");
  qCounter.textContent = quizState.category === QUIZ_BLITZ_CATEGORY && currentQ.topic
    ? `Вопрос ${quizState.index + 1} из ${questions.length} • ${currentQ.topic}`
    : `Вопрос ${quizState.index + 1} из ${questions.length}`;
  const scoreCounter = document.createElement("span");
  scoreCounter.textContent = `Верно: ${quizState.score}`;
  metaBar.append(qCounter, scoreCounter);

  const progressTrack = document.createElement("div");
  progressTrack.className = "quiz-progress-track";
  const progressFill = document.createElement("div");
  progressFill.className = "quiz-progress-fill";
  const stepProgress = ((quizState.index + (answered ? 1 : 0)) / questions.length) * 100;
  progressFill.style.width = `${Math.round(stepProgress)}%`;
  progressTrack.appendChild(progressFill);

  const qText = document.createElement("div");
  qText.className = "quiz-question-text";
  qText.textContent = currentQ.question;

  card.append(metaBar, progressTrack, qText);

  if (currentQ.source) {
    const spoiler = document.createElement("details");
    spoiler.className = "quiz-source-spoiler";
    const summary = document.createElement("summary");
    summary.textContent = "Источник";
    const spoilerBody = document.createElement("div");
    spoilerBody.className = "quiz-source-spoiler-body";
    spoilerBody.textContent = currentQ.source;
    spoiler.append(summary, spoilerBody);
    card.appendChild(spoiler);
  }

  const optionsWrap = document.createElement("div");
  optionsWrap.className = "quiz-options";
  const letters = ["А", "Б", "В", "Г"];

  currentQ.options.forEach((optText, idx) => {
    const optBtn = document.createElement("button");
    optBtn.type = "button";
    optBtn.className = "quiz-option-btn";
    optBtn.disabled = answered;

    if (answered) {
      if (idx === currentQ.correctIndex) {
        optBtn.classList.add("is-correct");
      } else if (idx === quizState.selectedIndex) {
        optBtn.classList.add("is-wrong");
      }
    }

    const badge = document.createElement("span");
    badge.className = "quiz-option-letter";
    badge.textContent = letters[idx] || String(idx + 1);

    const textSpan = document.createElement("span");
    textSpan.textContent = optText;

    optBtn.append(badge, textSpan);
    optBtn.onclick = () => {
      if (quizState.selectedIndex !== null) return;
      quizState.selectedIndex = idx;
      if (idx === currentQ.correctIndex) {
        quizState.score += 1;
      }
      renderQuizzesSection(area);
    };
    optionsWrap.appendChild(optBtn);
  });

  card.appendChild(optionsWrap);

  if (answered) {
    const isCorrect = quizState.selectedIndex === currentQ.correctIndex;
    const fb = document.createElement("div");
    fb.className = `quiz-feedback ${isCorrect ? "correct" : "wrong"}`;

    const fbStatus = document.createElement("div");
    fbStatus.className = "quiz-feedback-status";
    fbStatus.textContent = isCorrect ? "✓ Верно" : "✕ Неверно";

    const fbText = document.createElement("div");
    fbText.className = "quiz-feedback-text";
    fbText.textContent = currentQ.explanation;

    fb.append(fbStatus, fbText);

    if (currentQ.source) {
      const fbSource = document.createElement("div");
      fbSource.className = "quiz-source-line";
      fbSource.textContent = `Источник: ${currentQ.source}`;
      fb.appendChild(fbSource);
    }

    const footerActions = document.createElement("div");
    footerActions.className = "quiz-footer-actions";
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "quote-btn primary";
    const isLast = quizState.index >= questions.length - 1;
    nextBtn.textContent = isLast ? "Показать результат →" : "Следующий вопрос →";
    nextBtn.onclick = () => {
      if (isLast) {
        quizState.finished = true;
        quizState.isNewRecord = saveQuizBestRecord(bestKey, quizState.score, questions.length);
        if (typeof recordQuizCompletion === "function") {
          recordQuizCompletion({
            score: quizState.score,
            total: questions.length,
            category: quizState.category,
            topic: quizState.topic,
          });
        }
      } else {
        quizState.index += 1;
        quizState.selectedIndex = null;
      }
      renderQuizzesSection(area);
    };
    footerActions.appendChild(nextBtn);

    card.append(fb, footerActions);
  }

  shell.appendChild(card);
  area.innerHTML = "";
  area.appendChild(shell);
}

init();
loadMoscowZmanim();
loadParshaQuiz();

// ================= ВХОД ЧЕРЕЗ TELEGRAM, СТРИК, ПРОФИЛЬ И НАСТРОЙКИ =================
const AUTH_TOKEN_STORAGE_KEY = "ato_auth_token_v1";
const AUTH_PROFILE_STORAGE_KEY = "ato_auth_profile_v1";
const USER_SETTINGS_STORAGE_KEY = "ato_settings_v1";
const PROFILE_ROLES = ["Ученик ешивы", "Выпускник", "Семья / друг АТО", "Гость"];
const PROFILE_INTERESTS = ["хасидус", "история", "нигуним", "тесты", "новости"];
const FONT_SCALE_OPTIONS = [
  { id: "normal", label: "Обычный", scale: "1" },
  { id: "large", label: "Крупный", scale: "1.12" },
  { id: "xlarge", label: "Очень крупный", scale: "1.24" },
];
const THEME_OPTIONS = [
  { id: "light", label: "Светлая" },
  { id: "sepia", label: "Сепия" },
  { id: "dark", label: "Тёмная" },
];
const ACHIEVEMENTS_STORAGE_KEY = "ato_achievements_v1";
const ACHIEVEMENTS_LIST = [
  { id: "first_day", icon: "🌱", title: "Первый шаг", hint: "Зайти на сайт или войти через Telegram" },
  { id: "streak_7", icon: "🔥", title: "Неделя в деле", hint: "Серия 7 дней подряд" },
  { id: "streak_30", icon: "🛡", title: "Железная серия", hint: "Серия 30 дней подряд" },
  { id: "profile_done", icon: "👤", title: "Свой человек", hint: "Заполнить профиль читателя" },
  { id: "quiz_first", icon: "📝", title: "Первый зачёт", hint: "Пройти любой тест до конца" },
  { id: "quiz_perfect", icon: "🎯", title: "Без единой ошибки", hint: "5/5 в блице или 100% в тесте" },
  { id: "quiz_tevet", icon: "📜", title: "Знаток Тевета", hint: "Пройти тесты «5 Тевета» и «10 Тевета»" },
  { id: "nigun_5", icon: "🎵", title: "Слушатель", hint: "Включить 5 разных нигунов" },
  { id: "bookmarks_3", icon: "⭐", title: "В коллекцию", hint: "Добавить 3 закладки" },
  { id: "secret_770", icon: "✨", title: "Нашёл 770!", lockedTitle: "???", hint: "Секретная ачивка", unlockedHint: "Лехаим! Ты нашёл секретную отметку АТО" },
];

function getAchievementsState() {
  const saved = readJsonStorage(ACHIEVEMENTS_STORAGE_KEY, null);
  return {
    unlocked: saved && saved.unlocked && typeof saved.unlocked === "object" ? saved.unlocked : {},
    nigunsPlayed: Array.isArray(saved?.nigunsPlayed) ? saved.nigunsPlayed : [],
    quizzesCompleted: Number(saved?.quizzesCompleted || 0) || 0,
    perfectQuiz: Boolean(saved?.perfectQuiz),
    tevet5Done: Boolean(saved?.tevet5Done),
    tevet10Done: Boolean(saved?.tevet10Done),
    hasVisit: Boolean(saved?.hasVisit),
    secretFound: Boolean(saved?.secretFound),
  };
}

function saveAchievementsState(state) {
  writeJsonStorage(ACHIEVEMENTS_STORAGE_KEY, state);
}

function evaluateAchievements(notify = true) {
  const state = getAchievementsState();
  const profile = authState.profile;
  const streakMax = Math.max(
    Number(profile?.streak_days || 0) || 0,
    Number(profile?.best_streak || 0) || 0
  );
  const profileComplete = Boolean(profile && profile.display_name && profile.role_status && profile.consent_given);
  const bm = getBookmarksState();
  const totalBookmarks = bm.articles.length + bm.nigunim.length;

  const checks = {
    first_day: state.hasVisit || Boolean(authState.token && profile),
    streak_7: streakMax >= 7,
    streak_30: streakMax >= 30,
    profile_done: profileComplete,
    quiz_first: state.quizzesCompleted >= 1,
    quiz_perfect: state.perfectQuiz,
    quiz_tevet: state.tevet5Done && state.tevet10Done,
    nigun_5: state.nigunsPlayed.length >= 5,
    bookmarks_3: totalBookmarks >= 3,
    secret_770: state.secretFound,
  };

  const newlyUnlocked = [];
  const nowIso = new Date().toISOString();
  for (const ach of ACHIEVEMENTS_LIST) {
    if (checks[ach.id] && !state.unlocked[ach.id]) {
      state.unlocked[ach.id] = nowIso;
      newlyUnlocked.push(ach);
    }
  }

  if (newlyUnlocked.length > 0) {
    saveAchievementsState(state);
    if (notify) {
      const first = newlyUnlocked[0];
      if (first.id === "secret_770") {
        showAtoToast("Лехаим! Ты нашёл секретную отметку АТО ✨");
      } else {
        showAtoToast(`🏆 Новая ачивка: «${first.title}»!`);
      }
    }
  }
  return state;
}

function recordNigunPlay(trackKey) {
  if (!trackKey) return;
  const state = getAchievementsState();
  if (!state.nigunsPlayed.includes(trackKey)) {
    state.nigunsPlayed.push(trackKey);
    saveAchievementsState(state);
  }
  evaluateAchievements(true);
}

function recordQuizCompletion({ score, total, category, topic }) {
  const state = getAchievementsState();
  state.quizzesCompleted += 1;
  if (total > 0 && score === total) {
    state.perfectQuiz = true;
  }
  const hay = `${category || ""} ${topic || ""}`.toLowerCase();
  if (/\b5\s*тевет/i.test(hay)) state.tevet5Done = true;
  if (/\b10\s*тевет/i.test(hay)) state.tevet10Done = true;
  saveAchievementsState(state);
  evaluateAchievements(true);
}

function unlockSecret770() {
  const state = getAchievementsState();
  if (state.secretFound) return;
  state.secretFound = true;
  saveAchievementsState(state);
  evaluateAchievements(true);
}

function renderAchievementsSection(bodyEl) {
  const state = evaluateAchievements(false);
  const unlockedCount = ACHIEVEMENTS_LIST.filter(a => Boolean(state.unlocked[a.id])).length;

  const section = document.createElement("div");
  section.className = "achievements-section";

  const header = document.createElement("div");
  header.className = "achievements-header";
  const title = document.createElement("div");
  title.className = "auth-form-heading";
  title.textContent = "Ачивки";
  const counter = document.createElement("span");
  counter.className = "achievements-counter";
  counter.textContent = `Открыто ${unlockedCount} из ${ACHIEVEMENTS_LIST.length}`;
  header.append(title, counter);
  section.appendChild(header);

  const grid = document.createElement("div");
  grid.className = "achievements-grid";

  ACHIEVEMENTS_LIST.forEach((ach) => {
    const isUnlocked = Boolean(state.unlocked[ach.id]);
    const card = document.createElement("div");
    card.className = isUnlocked ? "achievement-badge unlocked" : "achievement-badge locked";

    const icon = document.createElement("div");
    icon.className = "achievement-icon";
    icon.textContent = isUnlocked ? ach.icon : (ach.id === "secret_770" ? "🔒" : ach.icon);

    const textWrap = document.createElement("div");
    textWrap.className = "achievement-text";
    const nameEl = document.createElement("div");
    nameEl.className = "achievement-title";
    nameEl.textContent = !isUnlocked && ach.lockedTitle ? ach.lockedTitle : ach.title;

    const hintEl = document.createElement("div");
    hintEl.className = "achievement-hint";
    hintEl.textContent = isUnlocked && ach.unlockedHint ? ach.unlockedHint : ach.hint;

    textWrap.append(nameEl, hintEl);
    card.append(icon, textWrap);
    grid.appendChild(card);
  });

  section.appendChild(grid);
  bodyEl.appendChild(section);
}

const authState = {
  token: "",
  profile: null,
  needsProfile: false,
  activeTab: "profile", // "profile" | "settings"
  editOpen: false,
  error: "",
  saving: false,
  authenticating: false,
  deleting: false,
  confirmDelete: false,
};

function getUserSettings() {
  const saved = readJsonStorage(USER_SETTINGS_STORAGE_KEY, null);
  const fontSize = FONT_SCALE_OPTIONS.some(o => o.id === saved?.font_size) ? saved.font_size : "normal";
  const theme = THEME_OPTIONS.some(o => o.id === saved?.theme) ? saved.theme : "light";
  return {
    show_in_leaderboard: saved && typeof saved.show_in_leaderboard === "boolean" ? saved.show_in_leaderboard : true,
    show_streak_in_header: saved && typeof saved.show_streak_in_header === "boolean" ? saved.show_streak_in_header : true,
    font_size: fontSize,
    theme,
  };
}

function saveUserSettings(patch) {
  const next = { ...getUserSettings(), ...patch };
  writeJsonStorage(USER_SETTINGS_STORAGE_KEY, next);
  applyUserSettings(next);
  return next;
}

function applyUserSettings(settingsObj) {
  const s = settingsObj || getUserSettings();
  const opt = FONT_SCALE_OPTIONS.find(o => o.id === s.font_size) || FONT_SCALE_OPTIONS[0];
  const themeOpt = THEME_OPTIONS.find(o => o.id === s.theme) || THEME_OPTIONS[0];
  document.documentElement.style.setProperty("--article-font-scale", opt.scale);
  document.documentElement.setAttribute("data-font-size", opt.id);
  document.documentElement.setAttribute("data-theme", themeOpt.id);
  if (document.body) {
    document.body.setAttribute("data-theme", themeOpt.id);
  }
}

function getAuthApiUrl() {
  const override = (typeof window !== "undefined" && window.ATO_AUTH_API_URL)
    ? String(window.ATO_AUTH_API_URL).trim().replace(/\/+$/, "")
    : "";
  return override || AUTH_API_URL;
}

function isAuthApiConfigured() {
  const url = getAuthApiUrl();
  return Boolean(url && !url.includes("YOUR-SUBDOMAIN"));
}

function loadStoredAuth() {
  try {
    authState.token = (localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || "").trim();
  } catch (_) {
    authState.token = "";
  }
  const savedProfile = readJsonStorage(AUTH_PROFILE_STORAGE_KEY, null);
  authState.profile = savedProfile && typeof savedProfile === "object" ? savedProfile : null;
  if (authState.profile) {
    authState.needsProfile = !authState.profile.display_name || !authState.profile.role_status || !authState.profile.consent_given;
  }
}

function saveStoredAuth(token, profile, needsProfile) {
  authState.token = token || "";
  authState.profile = profile || null;
  authState.needsProfile = Boolean(needsProfile);
  try {
    if (authState.token) {
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, authState.token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch (_) {}
  if (authState.profile) {
    writeJsonStorage(AUTH_PROFILE_STORAGE_KEY, authState.profile);
    if (typeof authState.profile.show_in_leaderboard === "boolean") {
      saveUserSettings({ show_in_leaderboard: authState.profile.show_in_leaderboard });
    }
  } else {
    try { localStorage.removeItem(AUTH_PROFILE_STORAGE_KEY); } catch (_) {}
  }
}

function clearStoredAuth() {
  authState.token = "";
  authState.profile = null;
  authState.needsProfile = false;
  authState.activeTab = "profile";
  authState.editOpen = false;
  authState.error = "";
  authState.deleting = false;
  authState.confirmDelete = false;
  try {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    localStorage.removeItem(AUTH_PROFILE_STORAGE_KEY);
  } catch (_) {}
}

function pluralizeDays(n) {
  const num = Math.abs(Number(n) || 0);
  const mod10 = num % 10;
  const mod100 = num % 100;
  if (mod10 === 1 && mod100 !== 11) return "день";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "дня";
  return "дней";
}

function formatVisitDateLabel(ymd) {
  const clean = String(ymd || "").trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (clean || "—");
}

function getDisplayUserName(profile) {
  if (!profile) return "Читатель";
  return profile.display_name || profile.first_name || (profile.username ? `@${profile.username}` : "Читатель");
}

function mapAuthErrorMessage(code, fallback) {
  const map = {
    invalid_signature: "Не удалось проверить подпись Telegram. Попробуйте нажать «Войти через Telegram» ещё раз.",
    auth_expired: "Данные входа Telegram устарели (старше 24 часов). Пожалуйста, войдите через виджет заново.",
    backend_unavailable: "Сервер синхронизации сейчас недоступен — профиль временно не загружается, но сайт продолжает работать в режиме чтения.",
    server_not_configured: "Сервер авторизации настраивается. Сайт продолжает работать в обычном режиме чтения.",
    origin_not_allowed: "Запрос с этого адреса не разрешён настройками безопасности сервера (CORS).",
    unauthorized: "Сессия входа истекла. Войдите через Telegram снова.",
  };
  return map[code] || fallback;
}

function renderAuthHeader() {
  const slot = document.getElementById("authHeaderSlot");
  if (!slot) return;
  slot.innerHTML = "";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "authHeaderBtn";

  if (authState.token && authState.profile) {
    const settings = getUserSettings();
    const streak = Math.max(1, Number(authState.profile.streak_days || 1));
    const displayName = getDisplayUserName(authState.profile);
    btn.className = "auth-user-chip";
    btn.title = "Открыть профиль и настройки";
    btn.setAttribute("aria-label", `Открыть профиль и настройки: ${displayName}, серия ${streak} дн.`);

    if (settings.show_streak_in_header) {
      const streakSpan = document.createElement("span");
      streakSpan.className = "auth-streak-badge";
      streakSpan.textContent = `🔥 ${streak} дн.`;

      const sepSpan = document.createElement("span");
      sepSpan.className = "auth-chip-sep";
      sepSpan.setAttribute("aria-hidden", "true");
      sepSpan.textContent = "|";

      btn.append(streakSpan, sepSpan);
    }

    const nameSpan = document.createElement("span");
    nameSpan.className = "auth-chip-name";
    nameSpan.textContent = displayName;

    const gearSpan = document.createElement("span");
    gearSpan.className = "auth-chip-gear";
    gearSpan.setAttribute("aria-hidden", "true");
    gearSpan.textContent = "⚙";

    btn.append(nameSpan, gearSpan);
  } else {
    btn.className = "auth-login-chip";
    btn.textContent = "Войти";
    btn.title = "Войти через Telegram";
    btn.setAttribute("aria-label", "Войти через Telegram");
  }

  btn.onclick = () => openAuthModal();
  slot.appendChild(btn);
}

function mountTelegramLoginWidget(container) {
  if (!container) return;
  container.innerHTML = "";
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://telegram.org/js/telegram-widget.js?22";
  script.setAttribute("data-telegram-login", TG_LOGIN_BOT_USERNAME);
  script.setAttribute("data-size", "large");
  script.setAttribute("data-radius", "10");
  script.setAttribute("data-onauth", "onTelegramAuth(user)");
  script.setAttribute("data-request-access", "write");
  script.onerror = () => {
    const fallback = document.createElement("p");
    fallback.className = "auth-widget-note";
    fallback.textContent = "Виджет Telegram не загрузился (проверьте интернет или откройте сайт по HTTPS на домене проекта).";
    container.appendChild(fallback);
  };
  container.appendChild(script);
}

function renderLoginModalView(bodyEl, titleEl) {
  titleEl.textContent = "Вход через Telegram";

  const lead = document.createElement("p");
  lead.className = "auth-lead";
  lead.textContent = "Войдите в один клик через официальный виджет Telegram — без паролей и отдельных регистраций. Вход сохраняет вашу серию дней подряд, профиль читателя АТО и настройки.";
  bodyEl.appendChild(lead);

  const benefits = document.createElement("ul");
  benefits.className = "auth-benefits";
  [
    "🔥 Счётчик дней подряд и личный рекорд посещений",
    "👤 Короткий профиль и персональные настройки чтения",
    "🏆 Участие в рейтинге читателей АТО (по желанию)",
  ].forEach((txt) => {
    const li = document.createElement("li");
    li.textContent = txt;
    benefits.appendChild(li);
  });
  bodyEl.appendChild(benefits);

  if (authState.error) {
    const errBox = document.createElement("div");
    errBox.className = "auth-error-box";
    errBox.textContent = authState.error;
    bodyEl.appendChild(errBox);
  }

  if (authState.authenticating) {
    const loadingBox = document.createElement("div");
    loadingBox.className = "auth-loading-box";
    loadingBox.setAttribute("role", "status");
    const spinner = document.createElement("span");
    spinner.className = "auth-spinner";
    spinner.setAttribute("aria-hidden", "true");
    const txt = document.createElement("span");
    txt.textContent = "Проверяем вход через Telegram…";
    loadingBox.append(spinner, txt);
    bodyEl.appendChild(loadingBox);
  } else {
    const widgetBox = document.createElement("div");
    widgetBox.className = "tg-widget-wrap";
    widgetBox.id = "tgLoginWidgetSlot";
    bodyEl.appendChild(widgetBox);
    mountTelegramLoginWidget(widgetBox);
  }

  if (!isAuthApiConfigured()) {
    const cfgHint = document.createElement("p");
    cfgHint.className = "auth-api-hint";
    cfgHint.textContent = "Примечание: адрес API (ATO_AUTH_API_URL) ещё не задан для этого окружения.";
    bodyEl.appendChild(cfgHint);
  }

  const honestNote = document.createElement("p");
  honestNote.className = "auth-honest-note";
  honestNote.textContent = "Все статьи, выпуски, нигуним и тесты можно читать и проходить свободно без входа.";
  bodyEl.appendChild(honestNote);
}

function renderProfileTabView(bodyEl, p, isComplete) {
  const userBanner = document.createElement("div");
  userBanner.className = "auth-user-banner";
  const userMain = document.createElement("div");
  userMain.className = "auth-user-main";
  const userTitle = document.createElement("div");
  userTitle.className = "auth-user-title";
  userTitle.textContent = getDisplayUserName(p);
  userMain.appendChild(userTitle);
  if (p.username) {
    const handle = document.createElement("div");
    handle.className = "auth-user-handle";
    handle.textContent = `@${String(p.username).replace(/^@/, "")}`;
    userMain.appendChild(handle);
  }
  const statusPill = document.createElement("span");
  statusPill.className = isComplete ? "auth-status-pill ok" : "auth-status-pill pending";
  statusPill.textContent = isComplete ? "Анкета заполнена ✓" : "Заполните анкету";
  userBanner.append(userMain, statusPill);
  bodyEl.appendChild(userBanner);

  const statsGrid = document.createElement("div");
  statsGrid.className = "auth-stats-grid";
  const streak = Math.max(1, Number(p.streak_days || 1));
  const best = Math.max(streak, Number(p.best_streak || 1));
  const visits = Math.max(1, Number(p.total_visits || 1));

  [
    { label: "Текущий стрик (МСК)", value: `🔥 ${streak} ${pluralizeDays(streak)} подряд` },
    { label: "Лучший стрик", value: `🏆 ${best} ${pluralizeDays(best)}` },
    { label: "Всего визитов", value: String(visits) },
    { label: "Последний визит", value: formatVisitDateLabel(p.last_visit_date) },
  ].forEach((stat) => {
    const tile = document.createElement("div");
    tile.className = "auth-stat-tile";
    const lbl = document.createElement("div");
    lbl.className = "auth-stat-label";
    lbl.textContent = stat.label;
    const val = document.createElement("div");
    val.className = "auth-stat-value";
    val.textContent = stat.value;
    tile.append(lbl, val);
    statsGrid.appendChild(tile);
  });
  bodyEl.appendChild(statsGrid);

  const shouldShowForm = !isComplete || authState.editOpen;

  if (!shouldShowForm) {
    const summary = document.createElement("div");
    summary.className = "auth-profile-summary";

    const addLine = (lbl, val) => {
      const row = document.createElement("div");
      row.className = "auth-summary-row";
      const k = document.createElement("span");
      k.className = "auth-summary-key";
      k.textContent = lbl;
      const v = document.createElement("span");
      v.className = "auth-summary-val";
      v.textContent = val || "—";
      row.append(k, v);
      summary.appendChild(row);
    };

    addLine("Имя / ник:", p.display_name || p.first_name);
    if (p.username) addLine("Telegram:", `@${String(p.username).replace(/^@/, "")}`);
    addLine("Статус:", p.role_status);
    addLine("Ешива / город:", p.yeshiva_or_city);
    addLine("Интересы:", Array.isArray(p.interests) && p.interests.length ? p.interests.join(", ") : "—");
    bodyEl.appendChild(summary);

    const actions = document.createElement("div");
    actions.className = "auth-actions-row";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "quote-btn primary";
    editBtn.textContent = "Редактировать анкету";
    editBtn.onclick = () => {
      authState.editOpen = true;
      authState.error = "";
      renderAuthModalContent();
    };

    const goSettingsBtn = document.createElement("button");
    goSettingsBtn.type = "button";
    goSettingsBtn.className = "quote-btn";
    goSettingsBtn.textContent = "⚙ Настройки";
    goSettingsBtn.onclick = () => {
      authState.activeTab = "settings";
      authState.error = "";
      renderAuthModalContent();
    };

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "quote-btn auth-logout-btn";
    logoutBtn.textContent = "Выйти";
    logoutBtn.onclick = () => {
      clearStoredAuth();
      renderAuthHeader();
      renderAuthModalContent();
      showAtoToast("Вы вышли из профиля");
    };

    actions.append(editBtn, goSettingsBtn, logoutBtn);
    bodyEl.appendChild(actions);
    renderAchievementsSection(bodyEl);
    return;
  }

  const form = document.createElement("form");
  form.className = "auth-profile-form";

  const formTitle = document.createElement("div");
  formTitle.className = "auth-form-heading";
  formTitle.textContent = isComplete ? "Редактирование анкеты" : "Заполните короткую анкету (1 минута)";
  form.appendChild(formTitle);

  const nameGroup = document.createElement("label");
  nameGroup.className = "auth-field";
  const nameLbl = document.createElement("span");
  nameLbl.className = "auth-field-label";
  nameLbl.textContent = "Имя или ник *";
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.required = true;
  nameInput.maxLength = 60;
  nameInput.className = "auth-input";
  nameInput.placeholder = "Например: Менахем М.";
  nameInput.value = p.display_name || p.first_name || "";
  nameGroup.append(nameLbl, nameInput);
  form.appendChild(nameGroup);

  const roleGroup = document.createElement("label");
  roleGroup.className = "auth-field";
  const roleLbl = document.createElement("span");
  roleLbl.className = "auth-field-label";
  roleLbl.textContent = "Статус *";
  const roleSelect = document.createElement("select");
  roleSelect.required = true;
  roleSelect.className = "auth-input";
  const emptyOpt = document.createElement("option");
  emptyOpt.value = "";
  emptyOpt.textContent = "Выберите статус...";
  roleSelect.appendChild(emptyOpt);
  PROFILE_ROLES.forEach((r) => {
    const opt = document.createElement("option");
    opt.value = r;
    opt.textContent = r;
    if (p.role_status === r) opt.selected = true;
    roleSelect.appendChild(opt);
  });
  roleGroup.append(roleLbl, roleSelect);
  form.appendChild(roleGroup);

  const placeGroup = document.createElement("label");
  placeGroup.className = "auth-field";
  const placeLbl = document.createElement("span");
  placeLbl.className = "auth-field-label";
  placeLbl.textContent = "Ешива или город";
  const placeInput = document.createElement("input");
  placeInput.type = "text";
  placeInput.maxLength = 80;
  placeInput.className = "auth-input";
  placeInput.placeholder = "Например: Томхей Тмимим Москва";
  placeInput.value = p.yeshiva_or_city || "";
  placeGroup.append(placeLbl, placeInput);
  form.appendChild(placeGroup);

  const intGroup = document.createElement("div");
  intGroup.className = "auth-field";
  const intLbl = document.createElement("span");
  intLbl.className = "auth-field-label";
  intLbl.textContent = "Интересы";
  const intGrid = document.createElement("div");
  intGrid.className = "auth-interests-grid";
  const existingInterests = new Set(Array.isArray(p.interests) ? p.interests.map(x => String(x).toLowerCase()) : []);

  PROFILE_INTERESTS.forEach((tag) => {
    const chip = document.createElement("label");
    chip.className = "auth-interest-chip";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = tag;
    cb.checked = existingInterests.has(tag);
    const txt = document.createElement("span");
    txt.textContent = tag;
    chip.append(cb, txt);
    intGrid.appendChild(chip);
  });
  intGroup.append(intLbl, intGrid);
  form.appendChild(intGroup);

  const consentLabel = document.createElement("label");
  consentLabel.className = "auth-consent-row";
  const consentCb = document.createElement("input");
  consentCb.type = "checkbox";
  consentCb.required = true;
  consentCb.checked = Boolean(p.consent_given);
  const consentText = document.createElement("span");
  consentText.textContent = "Согласен на сохранение данных профиля для статистики читателей сообщества АТО";
  consentLabel.append(consentCb, consentText);
  form.appendChild(consentLabel);

  const formActions = document.createElement("div");
  formActions.className = "auth-actions-row";

  const saveBtn = document.createElement("button");
  saveBtn.type = "submit";
  saveBtn.className = "quote-btn primary";
  saveBtn.disabled = authState.saving;
  saveBtn.textContent = authState.saving ? "Сохранение..." : "Сохранить анкету";

  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.className = "quote-btn auth-logout-btn";
  logoutBtn.textContent = "Выйти";
  logoutBtn.onclick = () => {
    clearStoredAuth();
    renderAuthHeader();
    renderAuthModalContent();
    showAtoToast("Вы вышли из профиля");
  };

  formActions.append(saveBtn);
  if (isComplete) {
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "quote-btn";
    cancelBtn.textContent = "Отмена";
    cancelBtn.onclick = () => {
      authState.editOpen = false;
      authState.error = "";
      renderAuthModalContent();
    };
    formActions.appendChild(cancelBtn);
  }
  formActions.appendChild(logoutBtn);
  form.appendChild(formActions);

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!isAuthApiConfigured()) {
      authState.error = mapAuthErrorMessage("server_not_configured", "Сервер профиля не настроен.");
      renderAuthModalContent();
      return;
    }

    const displayName = nameInput.value.trim();
    const roleStatus = roleSelect.value.trim();
    const yeshivaOrCity = placeInput.value.trim();
    const interests = [...intGrid.querySelectorAll('input[type="checkbox"]:checked')].map(el => el.value);
    const consentGiven = consentCb.checked;

    if (!displayName || !roleStatus || !consentGiven) {
      authState.error = "Укажите имя, статус и подтвердите согласие на сохранение профиля.";
      renderAuthModalContent();
      return;
    }

    authState.saving = true;
    authState.error = "";
    renderAuthModalContent();

    try {
      const settings = getUserSettings();
      const resp = await fetch(`${getAuthApiUrl()}/api/profile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authState.token}`,
        },
        body: JSON.stringify({
          display_name: displayName,
          role_status: roleStatus,
          yeshiva_or_city: yeshivaOrCity,
          interests,
          consent_given: consentGiven,
          show_in_leaderboard: settings.show_in_leaderboard,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.status === 401) {
        clearStoredAuth();
        renderAuthHeader();
        authState.error = mapAuthErrorMessage("unauthorized", "Сессия истекла.");
        return;
      }
      if (!resp.ok || !data || !data.ok) {
        authState.error = mapAuthErrorMessage(data?.error, "Не удалось сохранить анкету. Попробуйте чуть позже.");
        return;
      }
      saveStoredAuth(authState.token, data.profile, data.needs_profile);
      authState.editOpen = false;
      renderAuthHeader();
      evaluateAchievements(true);
      showAtoToast("Профиль сохранён ✓");
    } catch (_) {
      authState.error = mapAuthErrorMessage("backend_unavailable", "Сервис профиля временно недоступен.");
    } finally {
      authState.saving = false;
      renderAuthModalContent();
    }
  };

  bodyEl.appendChild(form);
  renderAchievementsSection(bodyEl);
}

function createSettingsToggleRow(titleText, descText, checked, onToggle) {
  const row = document.createElement("label");
  row.className = "settings-toggle-row";

  const info = document.createElement("div");
  info.className = "settings-row-info";
  const title = document.createElement("div");
  title.className = "settings-row-title";
  title.textContent = titleText;
  const desc = document.createElement("div");
  desc.className = "settings-row-desc";
  desc.textContent = descText;
  info.append(title, desc);

  const switchWrap = document.createElement("span");
  switchWrap.className = "ato-switch";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = Boolean(checked);
  input.onchange = () => onToggle(input.checked, input);
  const slider = document.createElement("span");
  slider.className = "ato-switch-slider";
  switchWrap.append(input, slider);

  row.append(info, switchWrap);
  return row;
}

function renderSettingsTabView(bodyEl, p) {
  const settings = getUserSettings();
  const leaderboardVal = typeof p?.show_in_leaderboard === "boolean"
    ? p.show_in_leaderboard
    : settings.show_in_leaderboard;

  const list = document.createElement("div");
  list.className = "settings-list";

  // 1. Рейтинг читателей АТО (сервер + localStorage)
  list.appendChild(
    createSettingsToggleRow(
      "Участие в рейтинге читателей АТО",
      "Показывать ваш стрик и имя в будущем общем рейтинге сообщества",
      leaderboardVal,
      async (nextVal, inputEl) => {
        saveUserSettings({ show_in_leaderboard: nextVal });
        if (authState.profile) {
          authState.profile = { ...authState.profile, show_in_leaderboard: nextVal };
          writeJsonStorage(AUTH_PROFILE_STORAGE_KEY, authState.profile);
        }
        if (!isAuthApiConfigured() || !authState.token) return;
        inputEl.disabled = true;
        try {
          const resp = await fetch(`${getAuthApiUrl()}/api/profile`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${authState.token}`,
            },
            body: JSON.stringify({
              settings_only: true,
              show_in_leaderboard: nextVal,
            }),
          });
          const data = await resp.json().catch(() => null);
          if (resp.status === 401) {
            clearStoredAuth();
            renderAuthHeader();
            authState.error = mapAuthErrorMessage("unauthorized", "Сессия истекла.");
            renderAuthModalContent();
            return;
          }
          if (!resp.ok || !data || !data.ok) {
            throw new Error(data?.error || "save_failed");
          }
          saveStoredAuth(authState.token, data.profile, data.needs_profile);
          showAtoToast(nextVal ? "Участие в рейтинге включено ✓" : "Участие в рейтинге скрыто ✓");
        } catch (_) {
          saveUserSettings({ show_in_leaderboard: !nextVal });
          if (authState.profile) {
            authState.profile = { ...authState.profile, show_in_leaderboard: !nextVal };
            writeJsonStorage(AUTH_PROFILE_STORAGE_KEY, authState.profile);
          }
          inputEl.checked = !nextVal;
          authState.error = mapAuthErrorMessage("backend_unavailable", "Не удалось синхронизировать настройку.");
          renderAuthModalContent();
        } finally {
          inputEl.disabled = false;
        }
      }
    )
  );

  // 2. Счётчик стрика в шапке (локально в localStorage)
  list.appendChild(
    createSettingsToggleRow(
      "Показывать счётчик стрика в шапке сайта",
      "Отображать 🔥 дни подряд рядом с вашим именем в верхней панели",
      settings.show_streak_in_header,
      (nextVal) => {
        saveUserSettings({ show_streak_in_header: nextVal });
        renderAuthHeader();
        showAtoToast(nextVal ? "Стрик в шапке включён" : "Стрик в шапке скрыт");
      }
    )
  );

  // 3. Тема чтения (Светлая / Сепия / Тёмная)
  const themeCard = document.createElement("div");
  themeCard.className = "settings-block-card";
  const themeTitle = document.createElement("div");
  themeTitle.className = "settings-row-title";
  themeTitle.textContent = "Тема чтения";
  const themeDesc = document.createElement("div");
  themeDesc.className = "settings-row-desc";
  themeDesc.textContent = "Выберите комфортное оформление: светлое, мягкую сепию или тёмную тему АТО";
  const themeGroup = document.createElement("div");
  themeGroup.className = "settings-segmented";
  themeGroup.setAttribute("role", "group");
  themeGroup.setAttribute("aria-label", "Тема чтения");

  THEME_OPTIONS.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = settings.theme === opt.id ? "settings-seg-btn active" : "settings-seg-btn";
    btn.textContent = opt.label;
    btn.onclick = () => {
      saveUserSettings({ theme: opt.id });
      renderAuthModalContent();
      showAtoToast(`Тема: ${opt.label}`);
    };
    themeGroup.appendChild(btn);
  });
  themeCard.append(themeTitle, themeDesc, themeGroup);
  list.appendChild(themeCard);

  // 4. Размер шрифта для чтения статей (локально в localStorage)
  const fontCard = document.createElement("div");
  fontCard.className = "settings-block-card";
  const fontTitle = document.createElement("div");
  fontTitle.className = "settings-row-title";
  fontTitle.textContent = "Размер шрифта для чтения статей";
  const fontDesc = document.createElement("div");
  fontDesc.className = "settings-row-desc";
  fontDesc.textContent = "Применяется к карточкам статей, цитатам и описаниям на сайте";
  const fontGroup = document.createElement("div");
  fontGroup.className = "settings-segmented";
  fontGroup.setAttribute("role", "group");
  fontGroup.setAttribute("aria-label", "Размер шрифта для чтения статей");

  FONT_SCALE_OPTIONS.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = settings.font_size === opt.id ? "settings-seg-btn active" : "settings-seg-btn";
    btn.textContent = opt.label;
    btn.onclick = () => {
      saveUserSettings({ font_size: opt.id });
      renderAuthModalContent();
      showAtoToast(`Шрифт: ${opt.label}`);
    };
    fontGroup.appendChild(btn);
  });
  fontCard.append(fontTitle, fontDesc, fontGroup);
  list.appendChild(fontCard);

  // 4. Напоминания о новых выпусках (Telegram-бот)
  const notifyCard = document.createElement("div");
  notifyCard.className = "settings-block-card settings-action-card";
  const notifyInfo = document.createElement("div");
  notifyInfo.className = "settings-row-info";
  const notifyTitle = document.createElement("div");
  notifyTitle.className = "settings-row-title";
  notifyTitle.textContent = "Напоминания о новых выпусках";
  const notifyDesc = document.createElement("div");
  notifyDesc.className = "settings-row-desc";
  notifyDesc.textContent = "Подписка управляется в Telegram-боте @TG_TOKEN_ATObot (кнопка «🔔 Новый выпуск», тихое сообщение 1 раз в месяц при выходе номера).";
  notifyInfo.append(notifyTitle, notifyDesc);

  const notifyLink = document.createElement("a");
  notifyLink.href = ATO_BOT_URL;
  notifyLink.target = "_blank";
  notifyLink.rel = "noopener noreferrer";
  notifyLink.className = "quote-btn";
  notifyLink.textContent = "Открыть @TG_TOKEN_ATObot ↗";
  notifyCard.append(notifyInfo, notifyLink);
  list.appendChild(notifyCard);

  // 5. Закладки
  const savedBookmarks = getBookmarksState();
  const savedArticlesCount = allArticles.length > 0
    ? allArticles.filter(isArticleBookmarked).length
    : savedBookmarks.articles.length;
  const savedNigunCount = allNigunim.length > 0
    ? allNigunim.filter(isNigunBookmarked).length
    : savedBookmarks.nigunim.length;

  const bmCard = document.createElement("div");
  bmCard.className = "settings-block-card settings-action-card";
  const bmInfo = document.createElement("div");
  bmInfo.className = "settings-row-info";
  const bmTitle = document.createElement("div");
  bmTitle.className = "settings-row-title";
  bmTitle.textContent = "Закладки";
  const bmDesc = document.createElement("div");
  bmDesc.className = "settings-row-desc";
  bmDesc.textContent = `Сохранённых статей: ${savedArticlesCount}${savedNigunCount > 0 ? ` • нигунов: ${savedNigunCount}` : ""}`;
  bmInfo.append(bmTitle, bmDesc);

  const bmBtn = document.createElement("button");
  bmBtn.type = "button";
  bmBtn.className = "quote-btn primary";
  bmBtn.textContent = "Перейти к закладкам →";
  bmBtn.onclick = () => {
    closeAuthModal();
    currentMode = "ARTICLES";
    currentRubric = "FAVORITES";
    currentAuthor = "ALL";
    currentCalendarFilter = null;
    setActiveButton(document.querySelector('#mainTabs [data-mode="ARTICLES"]'));
    renderRubricSubBar(allArticles);
    renderContent();
    document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  bmCard.append(bmInfo, bmBtn);
  list.appendChild(bmCard);

  // 6. Удаление профиля и данных
  const dangerCard = document.createElement("div");
  dangerCard.className = "settings-danger-card";
  const dangerTitle = document.createElement("div");
  dangerTitle.className = "settings-danger-title";
  dangerTitle.textContent = "Удаление профиля и данных";

  if (!authState.confirmDelete) {
    const dangerDesc = document.createElement("div");
    dangerDesc.className = "settings-row-desc";
    dangerDesc.textContent = "Удалит вашу строку из базы читателей АТО и очистит сохранённую сессию на этом устройстве.";
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "quote-btn auth-danger-btn";
    deleteBtn.textContent = "Удалить мой профиль и данные";
    deleteBtn.onclick = () => {
      authState.confirmDelete = true;
      authState.error = "";
      renderAuthModalContent();
    };
    dangerCard.append(dangerTitle, dangerDesc, deleteBtn);
  } else {
    const confirmText = document.createElement("div");
    confirmText.className = "settings-danger-confirm-text";
    confirmText.textContent = "Вы уверены? Ваша запись профиля, статистика стриков в таблице АТО и данные входа будут удалены без возможности восстановления.";
    const confirmActions = document.createElement("div");
    confirmActions.className = "auth-actions-row";

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "quote-btn auth-danger-solid-btn";
    confirmBtn.disabled = authState.deleting;
    confirmBtn.textContent = authState.deleting ? "Удаление..." : "Да, удалить навсегда";
    confirmBtn.onclick = async () => {
      if (!isAuthApiConfigured() || !authState.token) {
        clearStoredAuth();
        renderAuthHeader();
        closeAuthModal();
        showAtoToast("Локальные данные очищены");
        return;
      }
      authState.deleting = true;
      authState.error = "";
      renderAuthModalContent();
      try {
        const resp = await fetch(`${getAuthApiUrl()}/api/profile`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${authState.token}` },
        });
        const data = await resp.json().catch(() => null);
        if (resp.status === 401) {
          clearStoredAuth();
          renderAuthHeader();
          closeAuthModal();
          showAtoToast("Сессия истекла, локальные данные очищены");
          return;
        }
        if (!resp.ok || !data || !data.ok) {
          authState.error = mapAuthErrorMessage(data?.error, "Не удалось удалить профиль на сервере. Попробуйте позже.");
          authState.deleting = false;
          renderAuthModalContent();
          return;
        }
        clearStoredAuth();
        saveUserSettings({ show_in_leaderboard: true });
        renderAuthHeader();
        closeAuthModal();
        showAtoToast("Профиль и данные удалены ✓");
      } catch (_) {
        authState.error = mapAuthErrorMessage("backend_unavailable", "Сервер сейчас недоступен — профиль не удалён.");
        authState.deleting = false;
        renderAuthModalContent();
      }
    };

    const cancelDelBtn = document.createElement("button");
    cancelDelBtn.type = "button";
    cancelDelBtn.className = "quote-btn";
    cancelDelBtn.disabled = authState.deleting;
    cancelDelBtn.textContent = "Отмена";
    cancelDelBtn.onclick = () => {
      authState.confirmDelete = false;
      renderAuthModalContent();
    };

    confirmActions.append(confirmBtn, cancelDelBtn);
    dangerCard.append(dangerTitle, confirmText, confirmActions);
  }
  list.appendChild(dangerCard);

  bodyEl.appendChild(list);
}

function renderAuthModalContent() {
  const modal = document.getElementById("authModal");
  const titleEl = document.getElementById("authModalTitle");
  const bodyEl = document.getElementById("authModalBody");
  if (!modal || !titleEl || !bodyEl) return;

  bodyEl.innerHTML = "";

  if (!authState.token || !authState.profile) {
    renderLoginModalView(bodyEl, titleEl);
    return;
  }

  const p = authState.profile;
  const isComplete = Boolean(p.display_name && p.role_status && p.consent_given);
  titleEl.textContent = "Профиль и настройки";

  const tabsBar = document.createElement("div");
  tabsBar.className = "auth-tabs-bar";
  tabsBar.setAttribute("role", "tablist");
  tabsBar.setAttribute("aria-label", "Разделы профиля");

  [
    { id: "profile", label: "👤 Профиль" },
    { id: "settings", label: "⚙ Настройки" },
  ].forEach((tab) => {
    const tabBtn = document.createElement("button");
    tabBtn.type = "button";
    tabBtn.className = authState.activeTab === tab.id ? "auth-tab-btn active" : "auth-tab-btn";
    tabBtn.setAttribute("role", "tab");
    tabBtn.setAttribute("aria-selected", authState.activeTab === tab.id ? "true" : "false");
    tabBtn.textContent = tab.label;
    tabBtn.onclick = () => {
      authState.activeTab = tab.id;
      authState.error = "";
      authState.confirmDelete = false;
      renderAuthModalContent();
    };
    tabsBar.appendChild(tabBtn);
  });
  bodyEl.appendChild(tabsBar);

  if (authState.error) {
    const errBox = document.createElement("div");
    errBox.className = "auth-error-box";
    errBox.textContent = authState.error;
    bodyEl.appendChild(errBox);
  }

  if (authState.activeTab === "settings") {
    renderSettingsTabView(bodyEl, p);
  } else {
    renderProfileTabView(bodyEl, p, isComplete);
  }
}

function openAuthModal(initialTab = "profile") {
  const modal = document.getElementById("authModal");
  if (!modal) return;
  authState.error = "";
  authState.confirmDelete = false;
  if (initialTab === "settings" || initialTab === "profile") {
    authState.activeTab = initialTab;
  }
  renderAuthModalContent();
  modal.classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeAuthModal() {
  if (authState.authenticating || authState.deleting) return;
  const modal = document.getElementById("authModal");
  if (!modal) return;
  modal.classList.remove("open");
  document.body.style.overflow = "";
}

window.onTelegramAuth = async function onTelegramAuth(tgUser) {
  if (authState.authenticating) return;
  if (!tgUser || typeof tgUser !== "object") return;
  if (!isAuthApiConfigured()) {
    authState.error = mapAuthErrorMessage("server_not_configured", "Сервер авторизации не настроен.");
    renderAuthModalContent();
    return;
  }

  authState.authenticating = true;
  authState.error = "";
  renderAuthModalContent();

  try {
    const resp = await fetch(`${getAuthApiUrl()}/api/auth/telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tgUser),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || !data.ok || !data.token) {
      const code = resp.status === 403 && !data?.error ? "origin_not_allowed" : data?.error;
      authState.error = mapAuthErrorMessage(
        code,
        "Не удалось подтвердить вход через Telegram. Попробуйте ещё раз."
      );
      return;
    }

    saveStoredAuth(data.token, data.profile, data.needs_profile);
    authState.activeTab = "profile";
    authState.editOpen = Boolean(data.needs_profile);
    renderAuthHeader();
    const streak = Math.max(1, Number(data.profile?.streak_days || 1));
    showAtoToast(`Вход выполнен! Серия: ${streak} ${pluralizeDays(streak)} 🔥`);
    evaluateAchievements(true);
  } catch (_) {
    authState.error = mapAuthErrorMessage(
      "backend_unavailable",
      "Сервер синхронизации сейчас недоступен. Сайт продолжает работать в режиме чтения."
    );
  } finally {
    authState.authenticating = false;
    renderAuthModalContent();
  }
};

async function syncAuthSessionOnLoad() {
  if (!authState.token || !isAuthApiConfigured()) return;
  try {
    const resp = await fetch(`${getAuthApiUrl()}/api/me`, {
      method: "GET",
      headers: { "Authorization": `Bearer ${authState.token}` },
    });
    if (resp.status === 401) {
      clearStoredAuth();
      renderAuthHeader();
      return;
    }
    if (!resp.ok) return;
    const data = await resp.json().catch(() => null);
    if (data && data.ok && data.profile) {
      saveStoredAuth(authState.token, data.profile, data.needs_profile);
      renderAuthHeader();
      evaluateAchievements(true);
    }
  } catch (_) {
    // Сетевые сбои при проверке сессии не должны мешать чтению статей и нигунов
  }
}

(function initAuthUi() {
  applyUserSettings(getUserSettings());
  loadStoredAuth();
  renderAuthHeader();

  const achInit = getAchievementsState();
  if (!achInit.hasVisit) {
    achInit.hasVisit = true;
    saveAchievementsState(achInit);
  }
  evaluateAchievements(false);

  const modal = document.getElementById("authModal");
  const closeBtn = document.getElementById("authCloseBtn");
  if (closeBtn) closeBtn.addEventListener("click", closeAuthModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeAuthModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && modal.classList.contains("open")) {
      closeAuthModal();
    }
  });

  syncAuthSessionOnLoad();
})();
// ================================================================================
const scrollTopBtn = document.getElementById("scrollTopBtn");
if (scrollTopBtn) {
  window.addEventListener("scroll", () => {
    if (window.scrollY > 350) {
      scrollTopBtn.classList.add("visible");
    } else {
      scrollTopBtn.classList.remove("visible");
    }
  }, { passive: true });

  scrollTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

// Пасхалка: 18 кликов по логотипу в шапке
(function initLogoEasterEgg() {
  const logoFrame = document.querySelector(".logo-frame");
  if (!logoFrame) return;

  let clickCount = 0;
  let resetTimer = null;

  const overlay = document.createElement("div");
  overlay.className = "easter-overlay";
  overlay.innerHTML = `
    <div class="easter-card">
      <div class="easter-text">יחי אדוננו מורנו ורבינו מלך המשיח לעולם ועד</div>
      <button type="button" class="easter-close">אמן</button>
    </div>
  `;
  document.body.appendChild(overlay);

  const closeOverlay = () => overlay.classList.remove("active");
  overlay.querySelector(".easter-close").addEventListener("click", closeOverlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeOverlay();
  });

  logoFrame.addEventListener("click", () => {
    clickCount++;
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      clickCount = 0;
    }, 3500);

    if (clickCount === 7 && typeof unlockSecret770 === "function") {
      unlockSecret770();
    }

    if (clickCount === 18) {
      clickCount = 0;
      overlay.classList.add("active");
    }
  });
})();
// Регистрация Service Worker для работы как PWA и офлайн-кэша
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service Worker не зарегистрирован:", err);
    });
  });
}
// ================= ПРАВОВЫЕ И РЕДАКЦИОННЫЕ ДОКУМЕНТЫ В ФУТЕРЕ =================
const LEGAL_DOCUMENTS = {
  privacy: {
    title: "Политика конфиденциальности и обработки данных",
    html: `
      <h3>1. Общие положения</h3>
      <p>Настоящая Политика определяет порядок обработки и защиты информации о посетителях веб-платформы сообщества учеников ешивы «Игуд Талмидей а-Ешивот Москва» (АТО • תשפ״ז), расположенной по адресу <strong>igud-talmidei-haeshivot-moscow.github.io/ato-site/</strong>.</p>
      <h3>2. Какие данные собираются</h3>
      <p>Сайт не содержит форм регистрации, личных кабинетов и не запрашивает фамилию, имя, телефон, паспортные или платёжные данные пользователей. На сайте используется сервис веб-аналитики <strong>Яндекс Метрика (счётчик № 114297805)</strong>, который автоматически обрабатывает обезличенные технические данные:</p>
      <ul>
        <li>файлы cookie и локальное хранилище браузера (включая кэш офлайн-режима PWA);</li>
        <li>обезличенный IP-адрес, тип устройства, версию браузера и разрешение экрана;</li>
        <li>статистику просмотров страниц, открытия PDF-выпусков и прослушивания нигунов.</li>
      </ul>
      <h3>3. Цели обработки и защита информации</h3>
      <p>Обезличенная статистика используется исключительно для улучшения работы сайта, оценки востребованности статей и журналов «Кунтрес Тмимим» и исправления технических ошибок. Пользователь может в любой момент ограничить или отключить сохранение файлов cookie в настройках своего браузера.</p>
    `
  },
  terms: {
    title: "Условия использования материалов сайта",
    html: `
      <h3>1. Назначение архива</h3>
      <p>Веб-платформа АТО представляет собой открытый образовательно-издательский архив журналов «Кунтрес Тмимим», тематических койвецов, авторских статей учеников ешивы и записей хасидских нигунов.</p>
      <h3>2. Правила цитирования и распространения</h3>
      <ul>
        <li>Все PDF-выпуски, статьи и аудиозаписи доступны для бесплатного чтения, скачивания и использования в учебных и просветительских целях.</li>
        <li>При полном или частичном цитировании авторских статей на сторонних сайтах, в каналах и печатных изданиях обязательно указание имени автора и ссылки на сообщество АТО (<strong>@Igud_Talmidei_Haeshivot_5787</strong>).</li>
        <li>Запрещается коммерческое использование материалов, размещённых в архиве, без предварительного согласования с редакцией.</li>
      </ul>
    `
  },
  support: {
    title: "О поддержке проектов сообщества АТО",
    html: `
      <h3>1. Добровольный характер поддержки</h3>
      <p>Сообщество АТО является некоммерческой студенческой инициативой. На сайте не осуществляется продажа товаров, платных подписок и не подключён автоматический банковский эквайринг.</p>
      <h3>2. Направление средств и благодарность меценатам</h3>
      <ul>
        <li>Любая помощь проектам АТО (подготовка и печать тиражей «Кунтрес Тмимим» и койвецов, издание материалов к хасидским датам) носит исключительно добровольный безвозмездный характер и согласовывается напрямую через официальный аккаунт редакции <strong>@ATO_Moscow</strong>.</li>
        <li>По согласованию с благотворителем информация о вкладе и посвящении (לזכות / לעילוי נשמת) публикуется в разделе «Пожертвования» на сайте.</li>
      </ul>
    `
  },
  about_org: {
    title: "О редакции и контакты сообщества АТО",
    html: `
      <h3>Сообщество «Игуд Талмидей а-Ешивот Москва» (АТО)</h3>
      <p>Издательско-просветительская платформа учеников ешив Москвы (учебный год תשפ״ז). Основные направления работы: выпуск ежемесячного журнала «Кунтрес Тмимим», тематических сборников к хасидским датам, архивирование нигунов и координация взаимопомощи Тмимим.</p>
      <h3>Официальные каналы связи</h3>
      <ul>
        <li>Официальный Telegram-канал новостей и публикаций: <strong><a href="https://t.me/Igud_Talmidei_Haeshivot_5787" target="_blank" rel="noopener">@Igud_Talmidei_Haeshivot_5787</a></strong></li>
        <li>Прямая связь с редакцией (по вопросам публикаций и поддержки): <strong><a href="https://t.me/ATO_Moscow" target="_blank" rel="noopener">@ATO_Moscow</a></strong></li>
      </ul>
    `
  }
};

(function initLegalModal() {
  const modal = document.getElementById("legalModal");
  const titleEl = document.getElementById("legalModalTitle");
  const bodyEl = document.getElementById("legalModalBody");
  const closeBtn = document.getElementById("legalCloseBtn");
  if (!modal || !titleEl || !bodyEl) return;

  const openLegalDoc = (docKey) => {
    const doc = LEGAL_DOCUMENTS[docKey];
    if (!doc) return;
    titleEl.textContent = doc.title;
    bodyEl.innerHTML = doc.html;
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
    if (closeBtn) closeBtn.focus();
  };

  const closeLegalDoc = () => {
    modal.classList.remove("open");
    document.body.style.overflow = "";
  };

  document.querySelectorAll(".footer-doc-btn").forEach((btn) => {
    btn.addEventListener("click", () => openLegalDoc(btn.dataset.doc));
  });

  if (closeBtn) closeBtn.addEventListener("click", closeLegalDoc);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeLegalDoc();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("open")) {
      closeLegalDoc();
    }
  });
})();
