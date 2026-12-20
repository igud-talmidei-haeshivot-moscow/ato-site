'use strict';
/**
 * Генератор PNG-карточек «Мысль дня АТО» (1080×1080) в стиле ice-blue + dark navy + glowing blue pills.
 * Использует headless Chrome/Edge локально (или Chromium в CI) — без платных API и тяжёлых библиотек.
 *
 * Запуск:
 *   node scripts/generate_quote_cards.js --csv <path-to-quotes.csv> --out data/quote_cards
 *   node scripts/generate_quote_cards.js --csv <path> --out data/quote_cards --limit 1   # для быстрого превью
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const DEFAULT_QUOTES_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT/pub?gid=1487106234&single=true&output=csv';
const DEFAULT_BASE_URL =
  'https://igud-talmidei-haeshivot-moscow.github.io/ato-site/data/quote_cards';

function parseArgs(argv) {
  const out = { csv: '', url: DEFAULT_QUOTES_CSV_URL, outDir: path.join(__dirname, '..', 'data', 'quote_cards'), limit: 0, baseUrl: DEFAULT_BASE_URL };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--csv') out.csv = argv[++i];
    else if (argv[i] === '--url') out.url = argv[++i];
    else if (argv[i] === '--out') out.outDir = argv[++i];
    else if (argv[i] === '--limit') out.limit = Number(argv[++i]) || 0;
    else if (argv[i] === '--base-url') out.baseUrl = argv[++i].replace(/\/+$/, '');
  }
  return out;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let val = '';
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
      val = '';
    } else if ((ch === '\n' || (ch === '\r' && next === '\n')) && !inQuotes) {
      if (ch === '\r') i++;
      row.push(val.trim());
      rows.push(row);
      row = [];
      val = '';
    } else if (ch !== '\r') {
      val += ch;
    }
  }
  if (val.length || row.length) {
    row.push(val.trim());
    rows.push(row);
  }
  return rows;
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function splitSource(rawSource) {
  const s = String(rawSource || '').trim();
  if (!s) return { topic: '', author: '' };
  const parts = s.split(/\s*[•·|]\s*/).map(p => p.trim()).filter(Boolean);
  let topic = parts[0] || '';
  const author = parts.slice(1).join(' · ') || '';
  const artMatch = topic.match(/«([^»]+)»/);
  if (artMatch) topic = artMatch[1].trim();
  return { topic, author: author || (artMatch ? '' : topic) };
}

function quoteId(text) {
  return 'q_' + crypto.createHash('sha1').update(String(text || '').trim().toLowerCase()).digest('hex').slice(0, 10);
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p)) || '';
}

function pickFontSize(len) {
  if (len <= 110) return { size: 46, lh: 1.34 };
  if (len <= 190) return { size: 40, lh: 1.36 };
  if (len <= 280) return { size: 35, lh: 1.38 };
  if (len <= 370) return { size: 31, lh: 1.4 };
  return { size: 28, lh: 1.4 };
}

function buildCardHtml(quote, logoDataUri) {
  const { size, lh } = pickFontSize(quote.text.length);
  const { topic, author } = splitSource(quote.source);
  const badgeTopic = topic ? `<span class="pill pill-soft">${esc(topic.slice(0, 32))}</span>` : '';
  const authorText = author || quote.source || 'Томхей Тмимим Москва';
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1080px; overflow: hidden;
    font-family: "Segoe UI", "Inter", system-ui, -apple-system, sans-serif;
    background: linear-gradient(155deg, #F6F9FF 0%, #E6EFFD 45%, #D9E6FB 100%);
    color: #0B162C;
    position: relative;
  }
  .wave-bg {
    position: absolute; inset: 0; width: 1080px; height: 1080px; z-index: 0;
  }
  .glow-1 {
    position: absolute; width: 520px; height: 520px; border-radius: 50%;
    top: -140px; right: -120px;
    background: radial-gradient(circle, rgba(61,132,255,0.22) 0%, rgba(61,132,255,0) 70%);
    z-index: 1;
  }
  .glow-2 {
    position: absolute; width: 560px; height: 560px; border-radius: 50%;
    bottom: -200px; left: -140px;
    background: radial-gradient(circle, rgba(45,124,255,0.18) 0%, rgba(45,124,255,0) 72%);
    z-index: 1;
  }
  .wrap {
    position: relative; z-index: 2;
    width: 1080px; height: 1080px;
    padding: 62px 66px 56px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .header {
    display: flex; align-items: center; justify-content: space-between;
  }
  .brand {
    display: flex; align-items: center; gap: 18px;
  }
  .logo-box {
    width: 96px; height: 60px; display: flex; align-items: center; justify-content: center;
    overflow: hidden; border-radius: 10px;
  }
  .logo-box img {
    width: 118px; height: 82px; object-fit: cover; object-position: center 22%;
    mix-blend-mode: multiply; filter: contrast(1.08);
    transform: translateY(-6px);
  }
  .brand-text .t1 {
    font-size: 36px; font-weight: 900; letter-spacing: 0.04em; line-height: 1;
    color: #0B162C;
  }
  .brand-text .t2 {
    margin-top: 4px; font-size: 16px; font-weight: 700; letter-spacing: 0.09em;
    color: #1A2B4C; text-transform: uppercase;
  }
  .pills {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    margin-top: 34px; margin-bottom: 24px;
  }
  .pill {
    display: inline-flex; align-items: center;
    padding: 12px 26px; border-radius: 999px;
    font-size: 20px; font-weight: 800; letter-spacing: 0.05em;
    text-transform: uppercase; color: #FFFFFF;
    background: linear-gradient(135deg, #2773FF 0%, #52A4FF 100%);
    box-shadow: 0 10px 26px rgba(39, 115, 255, 0.34), inset 0 1px 0 rgba(255,255,255,0.45);
  }
  .pill-soft {
    background: linear-gradient(135deg, #3D88FF 0%, #66B4FF 100%);
    box-shadow: 0 8px 22px rgba(61, 136, 255, 0.28), inset 0 1px 0 rgba(255,255,255,0.5);
  }
  .card {
    flex: 1;
    background: linear-gradient(180deg, rgba(255,255,255,0.84) 0%, rgba(244,248,255,0.74) 100%);
    border: 2px solid rgba(255,255,255,0.96);
    border-radius: 44px;
    box-shadow: 0 22px 58px rgba(15, 42, 92, 0.10), inset 0 1px 0 rgba(255,255,255,0.95);
    padding: 64px 62px 54px;
    display: flex; flex-direction: column; justify-content: center;
    position: relative;
  }
  .qmark {
    position: absolute; top: 20px; left: 48px;
    font-family: Georgia, "Times New Roman", serif;
    font-size: 148px; line-height: 1; font-weight: 700;
    background: linear-gradient(135deg, #2773FF 0%, #76BCFF 100%);
    -webkit-background-clip: text; color: transparent;
    opacity: 0.9;
  }
  .qtext {
    position: relative; z-index: 2;
    margin-top: 18px;
    font-size: ${size}px; line-height: ${lh};
    font-weight: 500; color: #0B162C;
    letter-spacing: -0.01em;
    white-space: pre-line;
  }
  .footer {
    margin-top: 30px;
    display: flex; align-items: center; justify-content: space-between; gap: 18px;
  }
  .source-pill {
    display: inline-flex; align-items: center; gap: 10px;
    padding: 15px 28px; border-radius: 999px;
    font-size: 21px; font-weight: 700; color: #FFFFFF;
    background: linear-gradient(135deg, #2773FF 0%, #4E9EFF 100%);
    box-shadow: 0 10px 26px rgba(39, 115, 255, 0.34), inset 0 1px 0 rgba(255,255,255,0.4);
    max-width: 650px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .handle {
    font-size: 19px; font-weight: 700; color: #243B64;
    letter-spacing: 0.01em;
    opacity: 0.85;
  }
  .date-dot {
    width: 10px; height: 10px; border-radius: 50%;
    background: rgba(255,255,255,0.9);
    display: inline-block; flex-shrink: 0;
  }
</style>
</head>
<body>
  <svg class="wave-bg" viewBox="0 0 1080 1080" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M-80 260 C220 120, 440 420, 760 210 C920 105, 1040 160, 1160 120 L1160 -40 L-80 -40 Z" fill="rgba(255,255,255,0.48)"/>
    <path d="M-60 760 C200 620, 460 880, 780 710 C940 625, 1040 680, 1140 640 L1140 1120 L-60 1120 Z" fill="rgba(198,219,255,0.42)"/>
    <path d="M-40 900 C260 790, 560 990, 880 860 C1000 810, 1060 830, 1140 800 L1140 1120 L-40 1120 Z" fill="rgba(255,255,255,0.55)"/>
  </svg>
  <div class="glow-1"></div>
  <div class="glow-2"></div>
  <div class="wrap">
    <div>
      <div class="header">
        <div class="brand">
          <div class="logo-box">${logoDataUri ? `<img src="${logoDataUri}" alt="АТО" />` : ''}</div>
          <div class="brand-text">
            <div class="t1">АТО</div>
            <div class="t2">Томхей Тмимим Москва</div>
          </div>
        </div>
        <div class="handle">@Igud_Talmidei_Haeshivot_5787</div>
      </div>
      <div class="pills">
        <span class="pill">✦ Мысль дня</span>
        ${badgeTopic}
      </div>
    </div>
    <div class="card">
      <div class="qmark">“</div>
      <div class="qtext">${esc(quote.text)}</div>
    </div>
    <div class="footer">
      <div class="source-pill"><span class="date-dot"></span>${esc(authorText)}</div>
      <div class="handle">ato-site · 5787</div>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  const args = parseArgs(process.argv);
  const browser = findBrowser();
  if (!browser) throw new Error('Chrome/Chromium/Edge not found. Set CHROME_PATH.');

  let csvText;
  if (args.csv) {
    csvText = fs.readFileSync(args.csv, 'utf8');
  } else {
    const resp = await fetch(args.url);
    if (!resp.ok) throw new Error('CSV fetch HTTP ' + resp.status);
    csvText = await resp.text();
  }

  const rows = parseCsv(csvText);
  const quotes = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const text = String(r[0] || '').trim();
    if (!text) continue;
    quotes.push({
      id: quoteId(text),
      text,
      source: String(r[1] || '').trim(),
      article_url: String(r[2] || '').trim(),
    });
  }

  fs.mkdirSync(args.outDir, { recursive: true });
  const logoPath = path.join(__dirname, '..', 'logo.png');
  const logoDataUri = fs.existsSync(logoPath)
    ? 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64')
    : '';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ato-qcards-'));
  const toRender = args.limit > 0 ? quotes.slice(0, args.limit) : quotes;
  const manifest = [];

  for (let i = 0; i < toRender.length; i++) {
    const q = toRender[i];
    const htmlPath = path.join(tmpDir, `${q.id}.html`);
    const outPath = path.join(args.outDir, `${q.id}.png`);
    fs.writeFileSync(htmlPath, buildCardHtml(q, logoDataUri), 'utf8');
    const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
    execFileSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1080,1080',
      `--screenshot=${outPath}`,
      fileUrl,
    ], { stdio: 'ignore', timeout: 30000 });
    manifest.push({
      id: q.id,
      text: q.text,
      source: q.source,
      article_url: q.article_url,
      card_url: `${args.baseUrl}/${q.id}.png`,
    });
    console.log(`[${i + 1}/${toRender.length}] ${q.id}.png (${fs.statSync(outPath).size} bytes)`);
  }

  if (args.limit === 0) {
    fs.writeFileSync(
      path.join(args.outDir, 'manifest.json'),
      JSON.stringify({ updated_at: new Date().toISOString(), count: manifest.length, items: manifest }, null, 2) + '\n',
      'utf8'
    );
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('Done:', manifest.length, 'cards in', args.outDir);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
