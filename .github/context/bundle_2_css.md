# КОНТЕКСТ 2 • СТИЛИ CSS (АТО • תשפ״ז)
_Автоматически собрано из ветки `main`: 2026-12-25 08:42 UTC_

---

## Файл: `style.css`

```css
:root {
  --bg-page: #F3F7FC;
  --bg-surface: #FFFFFF;
  --bg-tint: #E6EFFA;
  --navy-deep: #07162B;
  --navy-mid: #0F2747;
  --blue-accent: #0A74DA;
  --blue-bright: #1E88E5;
  --border-subtle: #CFE0F5;
  --text-main: #0A192F;
  --text-muted: #4A607A;
  --shadow-card: 0 10px 28px -8px rgba(7, 22, 43, 0.10), 0 2px 6px -1px rgba(7, 22, 43, 0.05);
  --shadow-hover: 0 18px 36px -10px rgba(10, 116, 218, 0.22), 0 4px 12px -2px rgba(7, 22, 43, 0.08);
  --article-font-scale: 1;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  background-color: var(--bg-page);
  background-image:
    radial-gradient(circle at 12% 0%, rgba(10, 116, 218, 0.07) 0%, transparent 42%),
    radial-gradient(circle at 88% 12%, rgba(7, 22, 43, 0.05) 0%, transparent 45%);
  color: var(--text-main);
  font-family: 'Inter', sans-serif;
  line-height: 1.55;
  border-top: 4px solid var(--blue-accent);
  overflow-x: hidden;
}

.container {
  max-width: 1140px;
  margin: 0 auto;
}

@keyframes fadeSlideUp {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes pulseDot {
  0%, 100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.45);
    opacity: 0.55;
  }
}

@keyframes modalZoomIn {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(10px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

/* Верхняя плашка зманим (Москва) */
.zmanim-bar {
  background-color: var(--navy-deep);
  color: #E6EFFA;
  border-bottom: 1px solid rgba(10, 116, 218, 0.45);
  padding: 0.55rem 1.5rem;
  font-size: 0.88rem;
}

.zmanim-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem 1.5rem;
}

.zmanim-city {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-family: 'Oswald', sans-serif;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #64B5F6;
  font-weight: 600;
  font-size: 0.85rem;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: var(--blue-bright);
  box-shadow: 0 0 8px var(--blue-bright);
  animation: pulseDot 2.4s infinite ease-in-out;
}

.zmanim-times {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.75rem;
}

.zmanim-item span {
  color: #A8C0DC;
}

.zmanim-item strong {
  font-family: 'Oswald', sans-serif;
  font-size: 1rem;
  letter-spacing: 0.04em;
  color: #FFFFFF;
  margin-left: 0.35rem;
}

/* Шапка сайта в стиле логотипа АТО 5787 */
header {
  background: linear-gradient(135deg, #FFFFFF 0%, #EDF4FC 60%, #E1ECFA 100%);
  color: var(--navy-deep);
  border-bottom: 2px solid var(--border-subtle);
  padding: 2rem 1.5rem 2.25rem;
  position: relative;
  overflow: hidden;
}

header::after {
  content: "";
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(90deg, transparent 0%, var(--blue-accent) 25%, var(--navy-deep) 50%, var(--blue-accent) 75%, transparent 100%);
}

.header-grid {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1.75rem;
  animation: fadeSlideUp 0.55s ease-out both;
}

.brand-block {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.5rem;
}

.logo-frame {
  background-color: #FFFFFF;
  padding: 0.65rem 1rem;
  border-radius: 14px;
  border: 1.5px solid var(--border-subtle);
  box-shadow: 0 12px 30px -8px rgba(7, 22, 43, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.35s ease;
}

.logo-frame:hover {
  transform: translateY(-3px) scale(1.02);
  box-shadow: 0 16px 36px -8px rgba(10, 116, 218, 0.24);
}

.logo-frame img {
  height: 86px;
  width: auto;
  display: block;
}

.brand-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--blue-accent);
  margin-bottom: 0.25rem;
}

.diamond {
  display: inline-block;
  width: 6px;
  height: 6px;
  background-color: var(--blue-accent);
  transform: rotate(45deg);
}

h1 {
  font-family: 'Oswald', sans-serif;
  font-size: clamp(2.1rem, 4.5vw, 3.2rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  line-height: 1.05;
  color: var(--navy-deep);
}

.subtitle {
  margin-top: 0.45rem;
  font-size: 0.98rem;
  color: var(--text-muted);
  max-width: 500px;
}

/* Единый блок кнопок Telegram в шапке */
.tg-links {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 295px;
}

.tg-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-family: 'Oswald', sans-serif;
  font-weight: 600;
  font-size: 0.93rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  text-decoration: none;
  padding: 0.72rem 1.25rem;
  border-radius: 10px;
  transition: transform 0.22s ease, box-shadow 0.22s ease, background 0.22s ease, border-color 0.22s ease;
}

.tg-btn.primary {
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  border: 1.5px solid var(--navy-deep);
  box-shadow: 0 8px 20px -6px rgba(7, 22, 43, 0.35);
}

.tg-btn.primary:hover {
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--navy-mid) 100%);
  border-color: var(--blue-accent);
  transform: translateY(-2px);
  box-shadow: 0 12px 24px -6px rgba(10, 116, 218, 0.45);
}

.tg-btn.secondary {
  background-color: #FFFFFF;
  color: var(--navy-deep);
  border: 1.5px solid var(--border-subtle);
  box-shadow: 0 4px 12px -4px rgba(7, 22, 43, 0.08);
}

.tg-btn.secondary:hover {
  background-color: var(--bg-tint);
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  transform: translateY(-2px);
  box-shadow: 0 8px 18px -6px rgba(10, 116, 218, 0.22);
}

/* Навигация и фильтры */
.controls {
  margin: 2rem auto 1.4rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1.25rem;
  border-bottom: 1.5px solid var(--border-subtle);
  animation: fadeSlideUp 0.65s ease-out both;
}

.rubrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.filter-btn {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 0.92rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.5rem 0.95rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.filter-btn:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  transform: translateY(-1px);
}

.filter-btn.active {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
  box-shadow: 0 6px 14px -4px rgba(7, 22, 43, 0.3);
}

.filter-btn.issues-tab {
  background-color: var(--bg-tint);
  border-color: #B6D2F2;
  color: var(--navy-deep);
  font-weight: 600;
}

.filter-btn.news-tab {
  background-color: #EBF4FF;
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  font-weight: 600;
}

.filter-btn.donate-tab {
  background: linear-gradient(135deg, var(--blue-accent) 0%, #0658A8 100%);
  border-color: var(--blue-accent);
  color: #FFFFFF;
  font-weight: 600;
}

.filter-btn.about-tab {
  background-color: var(--bg-surface);
  border-color: var(--navy-deep);
  color: var(--navy-deep);
  font-weight: 600;
}

.filter-btn.issues-tab:hover,
.filter-btn.issues-tab.active,
.filter-btn.news-tab:hover,
.filter-btn.news-tab.active,
.filter-btn.donate-tab:hover,
.filter-btn.donate-tab.active,
.filter-btn.about-tab:hover,
.filter-btn.about-tab.active {
  background: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
  box-shadow: 0 6px 16px -4px rgba(10, 116, 218, 0.35);
}

.divider-v {
  width: 1.5px;
  height: 24px;
  background-color: var(--border-subtle);
  margin: 0 0.25rem;
}

.search-input {
  padding: 0.58rem 1rem;
  border: 1.5px solid var(--border-subtle);
  border-radius: 8px;
  background-color: var(--bg-surface);
  font-family: 'Inter', sans-serif;
  font-size: 0.93rem;
  min-width: 318px;
  color: var(--navy-deep);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.search-input:focus {
  outline: none;
  border-color: var(--blue-accent);
  box-shadow: 0 0 0 3px rgba(10, 116, 218, 0.14);
}

/* Подфильтры для Афиши и новостей */
.sub-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  animation: fadeSlideUp 0.35s ease-out both;
}

.sub-btn {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--text-muted);
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.38rem 0.85rem;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.sub-btn:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.sub-btn.active {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
  box-shadow: 0 4px 12px -2px rgba(10, 116, 218, 0.35);
}

main {
  padding: 0 1.5rem 4rem;
}

/* Сетка карточек с каскадной анимацией */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(315px, 1fr));
  gap: 1.5rem;
}

.card {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
  opacity: 0;
  animation: fadeSlideUp 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.28s ease, border-color 0.28s ease;
}

.card:hover {
  transform: translateY(-5px);
  border-color: var(--blue-accent);
  box-shadow: var(--shadow-hover);
}

.card-top {
  background: linear-gradient(90deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #E6EFFA;
  padding: 0.55rem 1.15rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.83rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card.issue-card .card-top,
.card.news-afisha .card-top {
  background: linear-gradient(90deg, var(--blue-accent) 0%, #0658A8 100%);
  color: #FFFFFF;
}

.card.news-spoiler .card-top {
  background: linear-gradient(90deg, #163B6B 0%, var(--blue-accent) 100%);
  color: #FFFFFF;
}

.card.issue-card {
  border-color: #A8C8EE;
}

.card-photo-wrap {
  overflow: hidden;
  border-bottom: 1.5px solid var(--border-subtle);
  background-color: var(--bg-tint);
}

.card-photo {
  width: 100%;
  height: auto;
  max-height: 340px;
  object-fit: contain;
  background-color: var(--bg-tint);
  display: block;
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.card:hover .card-photo {
  transform: scale(1.03);
}

.card-body {
  padding: 1.3rem 1.35rem;
  flex-grow: 1;
}

.card-title {
  font-family: 'Oswald', sans-serif;
  font-size: calc(1.42rem * var(--article-font-scale, 1));
  line-height: 1.22;
  color: var(--navy-deep);
  margin-bottom: 0.65rem;
  text-transform: uppercase;
}

.card-desc {
  font-size: calc(0.94rem * var(--article-font-scale, 1));
  color: var(--text-muted);
  margin-bottom: 0.5rem;
  white-space: pre-line;
}

.card-footer {
  padding: 0 1.35rem 1.35rem;
}

.read-btn {
  display: block;
  width: 100%;
  text-align: center;
  background-color: var(--bg-tint);
  color: var(--navy-deep);
  border: 1.5px solid #B6D2F2;
  border-radius: 9px;
  font-family: 'Oswald', sans-serif;
  font-weight: 600;
  font-size: 0.93rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  text-decoration: none;
  white-space: nowrap;
  padding: 0.68rem 1rem;
  cursor: pointer;
  transition: all 0.22s ease;
}

.read-btn:hover {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
  box-shadow: 0 6px 14px -3px rgba(10, 116, 218, 0.35);
}

/* Встроенная читалка PDF (модальное окно) */
.pdf-modal {
  position: fixed;
  inset: 0;
  background-color: rgba(7, 22, 43, 0.78);
  backdrop-filter: blur(5px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 1000;
}

.pdf-modal.open {
  display: flex;
}

.pdf-dialog {
  background-color: var(--bg-surface);
  border: 2px solid var(--blue-accent);
  border-radius: 14px;
  box-shadow: 0 24px 60px rgba(7, 22, 43, 0.45);
  width: 100%;
  max-width: 1020px;
  height: 88vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: modalZoomIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.pdf-toolbar {
  background: linear-gradient(90deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  padding: 0.8rem 1.25rem;
  border-bottom: 2px solid var(--blue-accent);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.pdf-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.15rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pdf-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-shrink: 0;
}

.pdf-action-btn {
  background-color: var(--blue-accent);
  color: #FFFFFF;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 7px;
  font-family: 'Oswald', sans-serif;
  font-weight: 600;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-decoration: none;
  padding: 0.42rem 0.9rem;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.pdf-action-btn:hover {
  background-color: var(--blue-bright);
}

.pdf-close-btn {
  background-color: rgba(255, 255, 255, 0.12);
  color: #FFFFFF;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 7px;
  font-family: 'Oswald', sans-serif;
  font-weight: 600;
  font-size: 0.85rem;
  text-transform: uppercase;
  padding: 0.42rem 0.9rem;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.pdf-close-btn:hover {
  background-color: #D32F2F;
  border-color: #D32F2F;
}

.pdf-frame {
  width: 100%;
  height: 100%;
  border: none;
  background-color: #1A2433;
}

/* Раздел пожертвований и Топ-10 меценатов */
.donate-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2rem;
  animation: fadeSlideUp 0.45s ease-out both;
}

@media (min-width: 860px) {
  .donate-layout {
    grid-template-columns: 1fr 1.35fr;
    align-items: start;
  }
}

.donate-box {
  background: linear-gradient(155deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  border: 1.5px solid rgba(10, 116, 218, 0.35);
  border-radius: 16px;
  box-shadow: 0 16px 36px -10px rgba(7, 22, 43, 0.28);
  padding: 1.85rem;
}

.donate-box h2 {
  font-family: 'Oswald', sans-serif;
  font-size: 1.85rem;
  text-transform: uppercase;
  line-height: 1.15;
  margin-bottom: 0.9rem;
  color: #FFFFFF;
}

.donate-box p {
  color: #C4D7EE;
  font-size: 0.96rem;
  margin-bottom: 1.15rem;
}

.donate-list {
  list-style: none;
  margin-bottom: 1.6rem;
  border-top: 1px solid rgba(255, 255, 255, 0.15);
  padding-top: 1rem;
}

.donate-list li {
  position: relative;
  padding-left: 1.35rem;
  margin-bottom: 0.55rem;
  font-size: 0.93rem;
  color: #E6EFFA;
}

.donate-list li::before {
  content: "◆";
  position: absolute;
  left: 0;
  font-size: 0.75rem;
  top: 0.15rem;
  color: #64B5F6;
}

.donate-cta {
  display: block;
  text-align: center;
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  color: #FFFFFF;
  border-radius: 10px;
  font-family: 'Oswald', sans-serif;
  font-weight: 600;
  font-size: 1.08rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  text-decoration: none;
  padding: 0.92rem 1.25rem;
  box-shadow: 0 8px 20px -4px rgba(10, 116, 218, 0.45);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.donate-cta:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 26px -4px rgba(30, 136, 229, 0.6);
}

.patrons-box {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 16px;
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.patrons-header {
  background: linear-gradient(90deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  padding: 1.05rem 1.5rem;
  border-bottom: 3px solid var(--blue-accent);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.patrons-header h2 {
  font-family: 'Oswald', sans-serif;
  font-size: 1.48rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.patrons-header span {
  font-family: 'Oswald', sans-serif;
  color: #90CAF9;
  font-size: 0.88rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.patron-row {
  display: grid;
  grid-template-columns: 48px 1fr auto;
  align-items: center;
  gap: 1rem;
  padding: 0.95rem 1.35rem;
  border-bottom: 1px solid var(--bg-tint);
  transition: background-color 0.2s ease;
}

.patron-row:hover {
  background-color: #F7FAFF;
}

.patron-row:last-child {
  border-bottom: none;
}

.patron-rank {
  font-family: 'Oswald', sans-serif;
  font-weight: 700;
  font-size: 1.1rem;
  text-align: center;
  padding: 0.35rem 0;
  border-radius: 8px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-tint);
  color: var(--navy-deep);
}

.patron-row.top-3 .patron-rank {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

.patron-row:first-child .patron-rank {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
  box-shadow: 0 4px 10px rgba(7, 22, 43, 0.25);
}

.patron-name {
  font-family: 'Oswald', sans-serif;
  font-size: 1.18rem;
  text-transform: uppercase;
  color: var(--navy-deep);
  line-height: 1.2;
}

.patron-dedication {
  font-size: 0.88rem;
  color: var(--text-muted);
  margin-top: 0.2rem;
}

.patron-tier {
  font-family: 'Oswald', sans-serif;
  font-size: 0.83rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background-color: var(--bg-tint);
  border: 1px solid #B6D2F2;
  color: var(--navy-deep);
  padding: 0.28rem 0.65rem;
  border-radius: 6px;
  white-space: nowrap;
}

/* Раздел «О сообществе» */
.about-layout {
  display: flex;
  flex-direction: column;
  gap: 1.75rem;
  animation: fadeSlideUp 0.45s ease-out both;
}

.about-hero {
  background: linear-gradient(145deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  border: 1.5px solid rgba(10, 116, 218, 0.35);
  border-radius: 16px;
  box-shadow: 0 16px 36px -10px rgba(7, 22, 43, 0.26);
  padding: 2.1rem 2.25rem;
  position: relative;
  overflow: hidden;
}

.about-hero::after {
  content: "א";
  position: absolute;
  right: 2rem;
  bottom: -1.4rem;
  font-family: 'Oswald', sans-serif;
  font-size: 11rem;
  font-weight: 700;
  line-height: 1;
  color: rgba(10, 116, 218, 0.14);
  pointer-events: none;
}

.about-hero h2 {
  font-family: 'Oswald', sans-serif;
  font-size: clamp(1.65rem, 3vw, 2.25rem);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  line-height: 1.15;
  margin-bottom: 1rem;
  color: #FFFFFF;
  position: relative;
  z-index: 1;
}

.about-hero p {
  font-size: 1.03rem;
  line-height: 1.65;
  color: #D3E3F7;
  max-width: 820px;
  position: relative;
  z-index: 1;
}

.about-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 760px) {
  .about-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.about-card {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  padding: 1.65rem 1.75rem;
  transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}

.about-card:hover {
  transform: translateY(-4px);
  border-color: var(--blue-accent);
  box-shadow: var(--shadow-hover);
}

.about-card-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--blue-accent);
  margin-bottom: 0.55rem;
}

.about-card h3 {
  font-family: 'Oswald', sans-serif;
  font-size: 1.45rem;
  text-transform: uppercase;
  color: var(--navy-deep);
  margin-bottom: 0.65rem;
}

.about-card p {
  font-size: 0.96rem;
  color: var(--text-muted);
  line-height: 1.6;
}

.about-contact-bar {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  padding: 1.4rem 1.75rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1.25rem;
}

.about-contact-text {
  font-size: 0.96rem;
  color: var(--text-main);
  max-width: 680px;
}

.about-contact-text a {
  color: var(--blue-accent);
  font-weight: 600;
  text-decoration: none;
}

.about-contact-text a:hover {
  text-decoration: underline;
}

.about-contact-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-weight: 600;
  font-size: 0.95rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  text-decoration: none;
  padding: 0.8rem 1.35rem;
  border-radius: 10px;
  box-shadow: 0 8px 20px -6px rgba(10, 116, 218, 0.4);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.about-contact-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 24px -6px rgba(10, 116, 218, 0.55);
}

.status-box {
  text-align: center;
  padding: 3rem 1rem;
  background-color: var(--bg-surface);
  border: 1.5px dashed #9EC2EC;
  border-radius: 14px;
  font-family: 'Oswald', sans-serif;
  font-size: 1.15rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  animation: fadeSlideUp 0.35s ease-out both;
}

footer {
  background-color: var(--navy-deep);
  color: #C4D7EE;
  border-top: 3px solid var(--blue-accent);
  padding: 1.85rem 1.5rem;
  font-size: 0.9rem;
}

.footer-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 1rem;
}

footer a {
  color: #64B5F6;
  text-decoration: none;
  transition: color 0.2s ease;
}

footer a:hover {
  color: #FFFFFF;
}
/* Кнопка «Наверх» */
.scroll-top-btn {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  border: 1.5px solid rgba(10, 116, 218, 0.45);
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 1.2rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 24px -6px rgba(7, 22, 43, 0.45);
  opacity: 0;
  visibility: hidden;
  transform: translateY(12px);
  transition: opacity 0.25s ease, transform 0.25s ease, visibility 0.25s ease, background 0.2s ease;
  z-index: 900;
}

.scroll-top-btn.visible {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.scroll-top-btn:hover {
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--navy-mid) 100%);
  transform: translateY(-3px);
}
/* Пасхалка 18 кликов по логотипу */
.logo-frame {
  cursor: pointer;
  user-select: none;
}

.easter-overlay {
  position: fixed;
  inset: 0;
  background: radial-gradient(circle at center, rgba(15, 39, 71, 0.92) 0%, rgba(7, 22, 43, 0.97) 100%);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  z-index: 2000;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.45s ease, visibility 0.45s ease;
}

.easter-overlay.active {
  opacity: 1;
  visibility: visible;
}

.easter-card {
  max-width: 820px;
  width: 100%;
  text-align: center;
  padding: 2.75rem 2rem;
  border-radius: 20px;
  border: 2px solid rgba(100, 181, 246, 0.55);
  background: linear-gradient(160deg, rgba(15, 39, 71, 0.85) 0%, rgba(7, 22, 43, 0.95) 100%);
  box-shadow: 0 0 60px rgba(10, 116, 218, 0.45), 0 24px 60px rgba(0, 0, 0, 0.6);
  transform: scale(0.86) translateY(20px);
  transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
}

.easter-overlay.active .easter-card {
  transform: scale(1) translateY(0);
}

.easter-diamonds {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  color: #64B5F6;
  font-family: 'Oswald', sans-serif;
  letter-spacing: 0.16em;
  font-size: 0.9rem;
  margin-bottom: 1.1rem;
}

.easter-text {
  direction: rtl;
  font-size: clamp(1.85rem, 4.6vw, 3.2rem);
  font-weight: 700;
  line-height: 1.35;
  color: #FFFFFF;
  text-shadow: 0 0 26px rgba(100, 181, 246, 0.75), 0 2px 10px rgba(0, 0, 0, 0.5);
  margin-bottom: 1.75rem;
}

.easter-close {
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  color: #FFFFFF;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 10px;
  font-family: 'Oswald', sans-serif;
  font-size: 0.95rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 0.65rem 1.6rem;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.easter-close:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 24px rgba(30, 136, 229, 0.55);
}
/* Блок «Мысль дня» */
.daily-quote-box {
  margin: 1.75rem auto 0;
  background: linear-gradient(135deg, #FFFFFF 0%, #EEF5FD 100%);
  border: 1.5px solid #B6D2F2;
  border-left: 5px solid var(--blue-accent);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  padding: 1.35rem 1.65rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  animation: fadeSlideUp 0.55s ease-out both;
}

.daily-quote-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.daily-quote-head {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.daily-quote-subtitle {
  font-size: 0.8rem;
  color: var(--text-muted, #5c6f89);
}

.daily-quote-counter {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-muted, #5c6f89);
  letter-spacing: 0.03em;
}

.quote-btn.icon-nav {
  padding: 0.42rem 0.65rem;
  min-width: 2.15rem;
  text-align: center;
}

.daily-quote-label {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--blue-accent);
}

.daily-quote-text {
  font-size: 1.05rem;
  font-style: italic;
  line-height: 1.6;
  color: var(--navy-deep);
}

.daily-quote-bottom {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.85rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--border-subtle);
}

.daily-quote-source {
  font-family: 'Oswald', sans-serif;
  font-size: 0.92rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
}

.daily-quote-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.quote-btn {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.42rem 0.85rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.quote-btn:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  transform: translateY(-1px);
}

.quote-btn.primary {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

.quote-btn.primary:hover {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
}

@media (max-width: 768px) {
  .daily-quote-box {
    margin-top: 1.25rem;
    padding: 1.15rem 1.2rem;
  }

  .daily-quote-actions {
    width: 100%;
  }

  .quote-btn {
    flex: 1 1 auto;
    text-align: center;
  }
}
/* Разгруженная шапка в одну строку */
header {
  padding: 0.85rem 1.5rem;
}

.header-grid {
  flex-wrap: nowrap;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.brand-block {
  flex: 1 1 0;
  min-width: 0;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0.9rem;
}

.brand-block > div:not(.logo-frame),
.brand-title-wrap {
  flex: 1 1 0;
  min-width: 0;
}

.logo-frame {
  padding: 0.35rem 0.6rem;
  border-radius: 11px;
  flex-shrink: 0;
  cursor: pointer;
}

.logo-frame img {
  height: 46px;
}

h1 {
  font-size: clamp(1.22rem, 2.4vw, 1.78rem);
  line-height: 1.08;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.subtitle {
  margin-top: 0.15rem;
  font-size: 0.86rem;
  line-height: 1.3;
  max-width: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brand-eyebrow {
  max-width: 100%;
  flex-wrap: wrap;
  font-size: clamp(0.72rem, 1.05vw, 0.85rem);
}

.tg-links {
  flex: 0 0 auto;
  min-width: auto;
  align-items: flex-end;
  gap: 0.45rem;
}

.tg-btn {
  padding: 0.62rem 1.15rem;
  font-size: 0.9rem;
}

.tg-sub-link {
  font-size: 0.84rem;
  color: var(--text-muted);
  text-decoration: none;
  transition: color 0.2s ease;
}

.tg-sub-link:hover {
  color: var(--blue-accent);
  text-decoration: underline;
}

.daily-quote-box {
  margin: 1.25rem auto 0;
  background: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  box-shadow: 0 4px 16px -6px rgba(7, 22, 43, 0.08);
  padding: 1rem 1.35rem;
  gap: 0.6rem;
}

.daily-quote-text {
  font-size: 0.98rem;
  line-height: 1.52;
}

.daily-quote-bottom {
  padding-top: 0.5rem;
}

.controls {
  margin: 1.25rem auto 1rem;
  padding-bottom: 0.95rem;
  gap: 0.75rem;
}

.main-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.main-tabs .filter-btn {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  font-weight: 500;
  padding: 0.46rem 0.9rem;
  font-size: 0.9rem;
}

.main-tabs .filter-btn:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.main-tabs .filter-btn.active {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
}

.sub-filters:empty {
  display: none;
}

@media (max-width: 768px) {
  .tg-links {
    align-items: stretch;
    text-align: center;
  }
}
/* Встроенный плеер нигунов */
.card-footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  width: 100%;
}

.listen-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background-color: #EEF5FD;
  border: 1.5px solid #B6D2F2;
  color: var(--blue-accent);
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.35rem 0.75rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.listen-btn:hover {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

.nigun-player-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  border-top: 2px solid var(--blue-accent);
  box-shadow: 0 -10px 30px rgba(7, 22, 43, 0.45);
  color: #FFFFFF;
  z-index: 950;
  transform: translateY(105%);
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
  padding: 0.75rem 1.25rem;
}

.nigun-player-bar.open {
  transform: translateY(0);
}

.nigun-player-inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
}

.nigun-player-info {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 180px;
  flex: 1 1 220px;
  overflow: hidden;
}

.nigun-badge {
  background-color: var(--blue-accent);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  white-space: nowrap;
  max-width: 175px;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}

.nigun-player-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1rem;
  letter-spacing: 0.02em;
  color: #FFFFFF;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nigun-player-media {
  flex: 2 1 320px;
  display: flex;
  align-items: center;
}

.nigun-player-media audio {
  width: 100%;
  height: 36px;
  border-radius: 8px;
}

.nigun-player-media iframe {
  width: 100%;
  height: 54px;
  border: none;
  border-radius: 8px;
}

.nigun-close-btn {
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #FFFFFF;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 1rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s ease;
}

.nigun-close-btn:hover {
  background: rgba(255, 255, 255, 0.24);
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}

/* Мобильная адаптация шапки и навигации */
@media (max-width: 768px) {
  .zmanim-bar {
    padding: 0.45rem 0.9rem;
  }
  .zmanim-inner {
    justify-content: center;
    text-align: center;
    gap: 0.3rem 0.85rem;
  }
  header {
    padding: 0.72rem 0.95rem;
  }
  .header-grid {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
  }
  .brand-block {
    flex: 1 1 0;
    min-width: 0;
    flex-direction: row;
    align-items: center;
    text-align: left;
    gap: 0.65rem;
  }
  .logo-frame {
    padding: 0.28rem 0.45rem;
  }
  .logo-frame img {
    height: 36px;
  }
  .scroll-top-btn {
    width: 38px;
    height: 38px;
    right: 0.7rem;
    bottom: 0.75rem;
    font-size: 1.1rem;
  }
  .scroll-top-btn.visible {
    opacity: 0.88;
  }
  .search-input {
    width: 100%;
    min-width: 0;
  }
  .divider-v {
    display: none;
  }
  .pdf-modal {
    padding: 0.4rem;
  }
  .pdf-dialog {
    width: 100%;
    height: 95vh;
    height: 95dvh;
    max-height: 95dvh;
    border-radius: 12px;
  }
  .pdf-toolbar {
    position: relative;
    flex-direction: column;
    align-items: stretch;
    gap: 0.55rem;
    padding: 0.65rem 0.75rem;
  }
  .pdf-title {
    width: 100%;
    min-width: 0;
    padding-right: 6.2rem;
    font-size: 0.95rem;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pdf-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    width: 100%;
  }
  .pdf-action-btn {
    flex: 1 1 135px;
    text-align: center;
    padding: 0.48rem 0.55rem;
    font-size: 0.75rem;
    line-height: 1.2;
    white-space: normal;
  }
  .pdf-close-btn {
    position: absolute;
    top: 0.5rem;
    right: 0.65rem;
    padding: 0.34rem 0.65rem;
    font-size: 0.76rem;
    white-space: nowrap;
  }
  .pdf-frame {
    flex: 1;
    min-height: 0;
  }
}
/* Раздел «Нигуним» и расширенный плеер */
body.player-open .scroll-top-btn {
  bottom: 5.5rem;
}

body.player-open footer {
  padding-bottom: 6.25rem;
}

.nigun-list-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-bottom: 0.65rem;
  padding: 0.52rem 0.9rem;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 11px;
}

.nigun-count-info {
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-muted);
}

.nigun-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  animation: fadeSlideUp 0.35s ease-out both;
}

.nigun-row {
  position: relative;
  display: grid;
  grid-template-columns: 36px 38px minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.65rem;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 11px;
  padding: 0.52rem 0.85rem;
  box-shadow: 0 3px 10px -4px rgba(7, 22, 43, 0.06);
  transition: border-color 0.2s ease, transform 0.2s ease, background-color 0.2s ease;
}

.nigun-row.menu-open,
.nigun-row:has(.nigun-row-more-menu.open) {
  z-index: 30;
}

.nigun-row:hover {
  border-color: var(--blue-accent);
  background-color: #F7FAFF;
}

.nigun-row.active-track {
  border-color: var(--blue-accent);
  background: linear-gradient(90deg, #EBF4FF 0%, #FFFFFF 100%);
}

.nigun-row-play {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  border: 1.5px solid #B6D2F2;
  background-color: var(--bg-tint);
  color: var(--navy-deep);
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.nigun-row:not(.is-pending-r2):hover .nigun-row-play,
.nigun-row.active-track .nigun-row-play {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

.nigun-row-num {
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  text-align: center;
}

.nigun-row-info {
  cursor: pointer;
  min-width: 0;
}

.nigun-row-title {
  font-family: 'Inter', sans-serif;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--navy-deep);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nigun-row.active-track .nigun-row-title {
  color: var(--blue-accent);
}

.nigun-row-actions {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.38rem;
  flex-shrink: 0;
}

.nigun-row-article {
  background-color: var(--navy-deep);
  color: #FFFFFF;
  border: none;
  border-radius: 6px;
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.26rem 0.6rem;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.nigun-row-article:hover {
  background-color: var(--blue-accent);
}

.nigun-row-dl {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-page);
  color: var(--navy-deep);
  text-decoration: none;
  font-size: 0.85rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.nigun-row-dl:hover {
  border-color: var(--blue-accent);
  background-color: var(--blue-accent);
  color: #FFFFFF;
}
.nigun-row-share {
  height: 30px;
  padding: 0 0.65rem;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-page);
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.nigun-row-share:hover {
  border-color: var(--blue-accent);
  background-color: #EEF5FD;
  color: var(--blue-accent);
}

.nigun-row-share.copied {
  background-color: #E8F7EE;
  border-color: #2E9E63;
  color: #166534;
}
/* Улучшенный нижний плеер */
.nigun-title-wrap {
  display: flex;
  flex-direction: column;
  flex: 1 1 120px;
  min-width: 0;
}

.nigun-article-link {
  font-size: 0.78rem;
  color: #90CAF9;
  text-decoration: none;
}

.nigun-article-link:hover {
  text-decoration: underline;
  color: #FFFFFF;
}

.nigun-controls-center {
  flex: 2 1 360px;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.nigun-transport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.nigun-play-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: none;
  background-color: var(--blue-accent);
  color: #FFFFFF;
  font-size: 0.92rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(10, 116, 218, 0.45);
  transition: transform 0.18s ease, background-color 0.18s ease;
}

.nigun-play-btn:hover {
  background-color: var(--blue-bright);
  transform: scale(1.06);
}

.nigun-icon-btn {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #E6EFFA;
  height: 32px;
  min-width: 32px;
  padding: 0 0.45rem;
  border-radius: 8px;
  font-size: 0.88rem;
  text-decoration: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.nigun-icon-btn:hover {
  background: rgba(255, 255, 255, 0.22);
  color: #FFFFFF;
}

.nigun-icon-btn.active {
  background-color: var(--blue-accent);
  border-color: var(--blue-bright);
  color: #FFFFFF;
}

.nigun-timeline {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.nigun-time {
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  color: #A8C0DC;
  min-width: 34px;
  text-align: center;
  white-space: nowrap;
  flex-shrink: 0;
}

.nigun-progress {
  flex: 1;
  accent-color: var(--blue-bright);
  background: transparent;
  cursor: pointer;
  height: 22px;
  min-width: 60px;
}

.nigun-player-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.nigun-volume {
  width: 74px;
  accent-color: var(--blue-bright);
  cursor: pointer;
}

@media (max-width: 768px) {
  .main-tabs {
    gap: 0.35rem;
  }

  .main-tabs .filter-btn {
    padding: 0.42rem 0.72rem;
    font-size: 0.84rem;
  }

  .nigun-row {
    grid-template-columns: 36px minmax(0, 1fr) auto;
    gap: 0.5rem;
    padding: 0.5rem 0.65rem;
  }

  .nigun-row-num {
    display: none;
  }

  .nigun-volume {
    display: none;
  }

  .nigun-player-bar {
    padding: 0.5rem 0.8rem calc(0.5rem + env(safe-area-inset-bottom, 0px));
  }

  .nigun-player-inner {
    gap: 0.35rem 0.5rem;
  }

  .nigun-player-info {
    flex: 1 1 calc(100% - 92px);
    min-width: 0;
  }

  .nigun-player-right {
    margin-left: auto;
  }

  .nigun-controls-center {
    flex: 1 1 100%;
    order: 3;
  }

  body.player-open .scroll-top-btn {
    bottom: calc(6.5rem + env(safe-area-inset-bottom, 0px));
    right: 0.85rem;
  }

  body.player-open footer {
    padding-bottom: calc(7rem + env(safe-area-inset-bottom, 0px));
  }
}

@media (max-width: 640px) {
  .nigun-player-bar {
    padding: 0.45rem 0.7rem calc(0.45rem + env(safe-area-inset-bottom, 0px));
  }

  .nigun-player-inner {
    gap: 0.28rem 0.45rem;
  }

  .nigun-player-info {
    flex: 1 1 calc(100% - 84px);
    gap: 0.42rem;
  }

  .nigun-badge {
    max-width: 108px;
    font-size: 0.72rem;
    padding: 0.14rem 0.42rem;
  }

  .nigun-player-title {
    font-size: 0.92rem;
    line-height: 1.2;
  }

  .nigun-article-link {
    font-size: 0.72rem;
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .nigun-player-right {
    gap: 0.35rem;
  }

  .nigun-player-right .nigun-icon-btn,
  .nigun-player-right .nigun-close-btn {
    width: 30px;
    height: 30px;
    min-width: 30px;
  }

  .nigun-controls-center {
    flex: 1 1 100%;
    min-width: 0;
    max-width: 100%;
    flex-direction: row;
    align-items: center;
    gap: 0.35rem;
  }

  .nigun-transport {
    gap: 0.18rem;
    flex-shrink: 0;
  }

  .nigun-play-btn {
    width: 30px;
    height: 30px;
    font-size: 0.82rem;
  }

  .nigun-controls-center .nigun-icon-btn {
    height: 26px;
    min-width: 24px;
    padding: 0 0.25rem;
    font-size: 0.78rem;
  }

  .nigun-timeline {
    flex: 1 1 0;
    min-width: 0;
    gap: 0.28rem;
  }

  .nigun-time,
  #nigunDurationTime {
    flex: 0 0 auto;
    white-space: nowrap;
    font-size: 0.72rem;
    min-width: 26px;
  }

  .nigun-progress {
    width: 0;
    min-width: 56px;
    flex: 1 1 56px;
    height: 28px;
    margin: 0;
  }

  body.player-open .scroll-top-btn {
    bottom: calc(6.1rem + env(safe-area-inset-bottom, 0px));
  }

  body.player-open footer {
    padding-bottom: calc(6.6rem + env(safe-area-inset-bottom, 0px));
  }
}

@media (max-width: 480px) {
  .nigun-row {
    grid-template-columns: 36px minmax(0, 1fr) auto;
    gap: 0.45rem;
    padding: 0.48rem 0.6rem;
  }

  .nigun-row-title {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    line-height: 1.28;
  }

  .nigun-row-actions {
    gap: 0.3rem;
  }

  .card-primary-row .read-btn {
    padding: 0.62rem 0.65rem;
    font-size: 0.85rem;
  }

  .card-share-btn {
    padding: 0.62rem 0.7rem;
    font-size: 0.8rem;
  }
}
/* Витрина «Свежий выпуск номера» */
.featured-issue-banner {
  margin: 1.35rem auto 0;
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 62%, #133A6B 100%);
  color: #FFFFFF;
  border: 1.5px solid rgba(30, 136, 229, 0.45);
  border-radius: 16px;
  box-shadow: 0 16px 36px -12px rgba(7, 22, 43, 0.35);
  padding: 1.4rem 1.75rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem 2rem;
  position: relative;
  overflow: hidden;
  animation: fadeSlideUp 0.5s ease-out both;
}

.featured-issue-banner::after {
  content: "תשפ״ז";
  position: absolute;
  right: 1.5rem;
  bottom: -0.9rem;
  font-family: 'Oswald', sans-serif;
  font-size: 5.5rem;
  font-weight: 700;
  line-height: 1;
  color: rgba(100, 181, 246, 0.08);
  pointer-events: none;
}

.featured-issue-content {
  flex: 1 1 420px;
  min-width: 0;
  position: relative;
  z-index: 1;
}

.featured-issue-eyebrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.45rem;
}

.featured-pill {
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  padding: 0.2rem 0.62rem;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgba(10, 116, 218, 0.4);
}

.featured-meta {
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #90CAF9;
}

.featured-issue-title {
  font-family: 'Oswald', sans-serif;
  font-size: clamp(1.45rem, 2.8vw, 1.95rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  line-height: 1.15;
  color: #FFFFFF;
  margin-bottom: 0.4rem;
}

.featured-issue-desc {
  font-size: 0.93rem;
  line-height: 1.52;
  color: #C8DCF2;
  max-width: 680px;
}

.featured-issue-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  position: relative;
  z-index: 1;
}

.featured-btn {
  font-family: 'Oswald', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.65rem 1.15rem;
  border-radius: 9px;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
}

.featured-btn.primary {
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  border: 1.5px solid rgba(255, 255, 255, 0.25);
  color: #FFFFFF;
  box-shadow: 0 8px 20px -4px rgba(10, 116, 218, 0.55);
}

.featured-btn.primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 24px -4px rgba(30, 136, 229, 0.65);
}

.featured-btn.secondary {
  background-color: rgba(255, 255, 255, 0.1);
  border: 1.5px solid rgba(255, 255, 255, 0.26);
  color: #FFFFFF;
}

.featured-btn.secondary:hover {
  background-color: rgba(255, 255, 255, 0.2);
  border-color: #90CAF9;
}

.featured-btn.secondary.copied {
  background-color: #1B7F4B;
  border-color: #4ADE80;
  color: #FFFFFF;
}

.featured-btn.ghost {
  background-color: transparent;
  border: 1.5px solid rgba(144, 202, 249, 0.35);
  color: #90CAF9;
}

.featured-btn.ghost:hover {
  border-color: #FFFFFF;
  color: #FFFFFF;
}

/* Обновлённый футер карточек и быстрый шаринг */
.card-top-badge {
  font-weight: 600;
}

.card-top-meta {
  opacity: 0.88;
  font-size: 0.8rem;
}

.card-footer-actions {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  width: 100%;
}

.card-footer-actions .read-btn {
  flex: 1 1 auto;
  min-width: 0;
  width: auto;
}

.read-btn.is-stub {
  opacity: 0.55;
  cursor: default;
}

.card-icon-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  flex: 0 0 auto;
}

.card-icon-btn {
  width: 38px;
  height: 38px;
  padding: 0;
  border-radius: 9px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-surface);
  color: var(--text-muted);
  font-size: 0.96rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.card-icon-btn:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  background-color: var(--bg-tint);
}

.card-icon-btn.copied {
  background-color: #E8F7EE;
  border-color: #2E9E63;
  color: #166534;
}

.featured-btn.secondary.is-offline-saved {
  background-color: rgba(16, 185, 129, 0.22);
  border-color: rgba(110, 231, 183, 0.65);
  color: #FFFFFF;
}

.featured-btn.icon-only {
  width: 40px;
  height: 40px;
  padding: 0;
  background-color: rgba(255, 255, 255, 0.1);
  border: 1.5px solid rgba(255, 255, 255, 0.24);
  color: #FFFFFF;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.featured-btn.icon-only:hover {
  background-color: rgba(255, 255, 255, 0.2);
  border-color: #90CAF9;
}

.featured-btn.icon-only.copied {
  background-color: #1B7F4B;
  border-color: #4ADE80;
}

@media (max-width: 768px) {
  .featured-issue-banner {
    padding: 1.15rem 1.15rem;
    gap: 1rem;
  }
  .featured-issue-actions {
    width: 100%;
  }
  .featured-btn.primary {
    flex: 1 1 100%;
    text-align: center;
  }
  .featured-btn.secondary,
  .featured-btn.ghost {
    flex: 1 1 auto;
    text-align: center;
  }
}
/* Подсветка цитаты при переходе по прямой ссылке #quote-{id} */
.daily-quote-box.quote-highlighted {
  border-color: var(--blue-accent);
  background: linear-gradient(135deg, #EBF4FF 0%, #FFFFFF 100%);
  box-shadow: 0 0 0 4px rgba(10, 116, 218, 0.18), 0 12px 28px -8px rgba(10, 116, 218, 0.25);
  transition: all 0.35s ease;
}
/* Профиль автора и кликабельный тег в карточке */
.author-link-btn {
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  color: var(--blue-accent);
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  border-bottom: 1px dashed rgba(10, 116, 218, 0.45);
  transition: color 0.2s ease, border-color 0.2s ease;
}

.author-link-btn:hover {
  color: var(--navy-deep);
  border-bottom-color: var(--navy-deep);
}

.author-profile-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.85rem;
  margin-bottom: 1.35rem;
  padding: 1rem 1.35rem;
  background: linear-gradient(135deg, #FFFFFF 0%, #EEF5FD 100%);
  border: 1.5px solid #B6D2F2;
  border-left: 5px solid var(--navy-deep);
  border-radius: 13px;
  box-shadow: 0 6px 20px -8px rgba(7, 22, 43, 0.12);
  animation: fadeSlideUp 0.35s ease-out both;
}

.author-profile-info {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.author-profile-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--blue-accent);
}

.author-profile-name {
  font-family: 'Oswald', sans-serif;
  font-size: 1.45rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--navy-deep);
  line-height: 1.15;
}

.author-profile-stats {
  font-size: 0.9rem;
  color: var(--text-muted);
}

.author-profile-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

@media (max-width: 640px) {
  .author-profile-bar {
    padding: 0.9rem 1rem;
  }

  .author-profile-actions {
    width: 100%;
  }

  .author-profile-actions .quote-btn {
    flex: 1 1 auto;
    text-align: center;
  }
}
.author-top-btn {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(100, 181, 246, 0.45);
  border-radius: 6px;
  padding: 0.12rem 0.5rem;
  font: inherit;
  color: #E6EFFA;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.author-top-btn:hover {
  background: var(--blue-accent);
  border-color: #90CAF9;
  color: #FFFFFF;
}

/* Фирменный экран загрузки АТО (Preloader) */
.ato-preloader {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background-color: var(--bg-page);
  background-image:
    radial-gradient(circle at 20% 15%, rgba(10, 116, 218, 0.10) 0%, transparent 48%),
    radial-gradient(circle at 82% 85%, rgba(7, 22, 43, 0.08) 0%, transparent 50%);
  border-top: 4px solid var(--blue-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  opacity: 1;
  visibility: visible;
  transition: opacity 0.42s ease, visibility 0.42s ease;
}

.ato-preloader.hidden {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.ato-preloader-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  max-width: 420px;
  width: 100%;
}

.ato-preloader-logo {
  background-color: #FFFFFF;
  padding: 0.85rem 1.25rem;
  border-radius: 18px;
  border: 1.5px solid var(--border-subtle);
  box-shadow: 0 16px 38px -10px rgba(7, 22, 43, 0.16);
  margin-bottom: 1.25rem;
  animation: atoLogoPulse 2s ease-in-out infinite;
}

.ato-preloader-logo img {
  height: 92px;
  width: auto;
  display: block;
}

.ato-preloader-eyebrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--blue-accent);
  margin-bottom: 0.35rem;
}

.ato-preloader-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--navy-deep);
  margin-bottom: 1rem;
}

.ato-preloader-bar {
  width: 210px;
  height: 4px;
  background-color: var(--border-subtle);
  border-radius: 999px;
  overflow: hidden;
}

.ato-preloader-bar-fill {
  width: 42%;
  height: 100%;
  background: linear-gradient(90deg, var(--navy-deep) 0%, var(--blue-accent) 100%);
  border-radius: 999px;
  animation: atoBarSlide 1.15s ease-in-out infinite;
}

@keyframes atoLogoPulse {
  0%, 100% {
    transform: translateY(0) scale(1);
    box-shadow: 0 16px 38px -10px rgba(7, 22, 43, 0.16);
  }
  50% {
    transform: translateY(-4px) scale(1.02);
    box-shadow: 0 20px 42px -10px rgba(10, 116, 218, 0.24);
  }
}

@keyframes atoBarSlide {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(260%);
  }
}
/* Расширенный футер и модальное окно правовых документов */
.footer-layout {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1.15rem;
  padding: 0.4rem 0;
}

.footer-socials {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.75rem;
}

.footer-social-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.48rem 1rem;
  border-radius: 999px;
  background-color: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(100, 181, 246, 0.35);
  color: #FFFFFF;
  text-decoration: none;
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.footer-social-btn:hover {
  background-color: var(--blue-accent);
  border-color: #90CAF9;
  transform: translateY(-2px);
}

.footer-legal-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem 1.5rem;
}

.footer-doc-btn {
  background: none;
  border: none;
  padding: 0.2rem 0;
  font-family: 'Oswald', sans-serif;
  font-size: 0.86rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #E6EFFA;
  cursor: pointer;
  border-bottom: 1px solid transparent;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.footer-doc-btn:hover {
  color: #64B5F6;
  border-bottom-color: #64B5F6;
}

.footer-caption {
  max-width: 780px;
  font-size: 0.82rem;
  line-height: 1.55;
  color: rgba(230, 239, 250, 0.75);
}

.footer-caption strong {
  color: #FFFFFF;
  font-weight: 600;
}

.footer-caption a {
  color: #90CAF9;
  text-decoration: underline;
}

/* Модалка документов */
.legal-modal {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background-color: rgba(7, 22, 43, 0.78);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.25s ease, visibility 0.25s ease;
}

.legal-modal.open {
  opacity: 1;
  visibility: visible;
}

.legal-dialog {
  width: 100%;
  max-width: 760px;
  max-height: 86vh;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-top: 4px solid var(--blue-accent);
  border-radius: 16px;
  box-shadow: 0 24px 60px rgba(7, 22, 43, 0.45);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.legal-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.35rem;
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
}

.legal-title-wrap {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.legal-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.2rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #FFFFFF;
  margin: 0;
}

.legal-body {
  padding: 1.45rem 1.6rem;
  overflow-y: auto;
  font-size: 0.94rem;
  line-height: 1.65;
  color: var(--navy-deep);
}

.legal-body h3 {
  font-family: 'Oswald', sans-serif;
  font-size: 1.05rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--blue-accent);
  margin: 1.15rem 0 0.4rem;
}

.legal-body h3:first-child {
  margin-top: 0;
}

.legal-body p {
  margin-bottom: 0.75rem;
}

.legal-body ul {
  margin: 0.4rem 0 0.9rem 1.25rem;
}

.legal-body li {
  margin-bottom: 0.35rem;
}

@media (max-width: 640px) {
  .footer-legal-links {
    flex-direction: column;
    gap: 0.45rem;
  }

  .legal-body {
    padding: 1.15rem 1.15rem;
    font-size: 0.9rem;
  }
}
/* Еврейская дата и глава недели в верхней плашке Зманим */
.zmanim-hebrew-date:empty {
  display: none;
}

.zmanim-hebrew-date {
  display: inline-flex;
  align-items: center;
  padding: 0.14rem 0.58rem;
  border-radius: 5px;
  background-color: rgba(10, 116, 218, 0.24);
  border: 1px solid rgba(100, 181, 246, 0.34);
  color: #E6EFFA;
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

@media (max-width: 768px) {
  .zmanim-city {
    flex-wrap: wrap;
    justify-content: center;
  }
}

/* Компактная однострочная лента «Актуально» */
.calendar-strip {
  margin: 0.9rem auto 0;
  background-color: var(--bg-surface);
  border: 1.5px solid #C8DDF5;
  border-radius: 12px;
  box-shadow: 0 4px 14px -8px rgba(7, 22, 43, 0.12);
  padding: 0.58rem 1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem 0.85rem;
  animation: fadeSlideUp 0.4s ease-out both;
}

.calendar-strip-label {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--navy-deep);
  white-space: nowrap;
}

.calendar-strip-items {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  flex: 1 1 auto;
}

.calendar-strip-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  background-color: #F3F7FC;
  border: 1px solid #C5DAF2;
  border-radius: 8px;
  padding: 0.32rem 0.72rem;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.calendar-strip-chip:hover {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  transform: translateY(-1px);
  box-shadow: 0 6px 14px -6px rgba(10, 116, 218, 0.35);
}

.calendar-chip-tag {
  background-color: #E2EEFC;
  color: var(--blue-accent);
  font-family: 'Oswald', sans-serif;
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.08rem 0.42rem;
  border-radius: 4px;
  white-space: nowrap;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.calendar-chip-title {
  font-family: 'Oswald', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
  line-height: 1.15;
  transition: color 0.2s ease;
}

.calendar-chip-arrow {
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--blue-accent);
  flex-shrink: 0;
  transition: color 0.2s ease, transform 0.2s ease;
}

.calendar-strip-chip:hover .calendar-chip-tag {
  background-color: rgba(255, 255, 255, 0.2);
  color: #FFFFFF;
}

.calendar-strip-chip:hover .calendar-chip-title,
.calendar-strip-chip:hover .calendar-chip-arrow {
  color: #FFFFFF;
}

.calendar-strip-chip:hover .calendar-chip-arrow {
  transform: translateX(2px);
}

#calendarContextSlot:not(:empty) + #dailyQuoteSlot .daily-quote-box {
  margin-top: 0.95rem;
}

@media (max-width: 640px) {
  .calendar-strip {
    padding: 0.55rem 0.75rem;
  }

  .calendar-strip-chip {
    padding: 0.34rem 0.62rem;
  }
}
/* Карточка категории «Новый выпуск» в разделе новостей */
.card.news-release {
  border-top: 3px solid var(--blue-accent);
}

.card.news-release .card-top {
  background: linear-gradient(90deg, var(--navy-deep) 0%, var(--blue-accent) 100%);
  color: #FFFFFF;
}

/* Карточка категории «Обновление сайта» в разделе новостей */
.card.news-site-update {
  border-top: 3px solid var(--blue-bright);
}

.card.news-site-update .card-top {
  background: linear-gradient(90deg, #0D5EA6 0%, var(--blue-bright) 100%);
  color: #FFFFFF;
}
/* Сборники раздела «Нигуним» */
.nigun-collections-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.36rem;
  margin-bottom: 0.65rem;
}

.nigun-col-chip {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.25;
  padding: 0.3rem 0.64rem;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.nigun-col-chip:hover {
  border-color: var(--blue-accent);
  background-color: var(--bg-tint);
  color: var(--blue-accent);
}

.nigun-col-chip.is-r2-pending {
  color: var(--text-muted);
  background-color: #F8FBFF;
  border-style: dashed;
  border-color: #C7DAEF;
}

.nigun-col-chip.is-r2-pending:hover {
  border-style: solid;
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.nigun-col-chip.active {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  border-style: solid;
  color: #FFFFFF;
  box-shadow: 0 3px 10px -3px rgba(10, 116, 218, 0.35);
}

@media (max-width: 768px) {
  .nigun-collections-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding-bottom: 0.15rem;
  }

  .nigun-collections-bar::-webkit-scrollbar {
    display: none;
  }

  .nigun-col-chip {
    flex: 0 0 auto;
    padding: 0.34rem 0.72rem;
  }
}
/* ================= ВИКТОРИНА НЕДЕЛЬНОЙ ГЛАВЫ ================= */
.parsha-quiz-card {
  margin: 1.35rem auto 0;
  background: linear-gradient(135deg, #FFFFFF 0%, #F1F6FD 100%);
  border: 1.5px solid #B6D2F2;
  border-top: 4px solid var(--navy-deep);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  padding: 1.25rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  animation: fadeSlideUp 0.5s ease-out both;
}

.quiz-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-subtle);
}

.quiz-title-group {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.quiz-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--blue-accent);
}

.quiz-heading-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.55rem;
}

.quiz-heading {
  font-family: 'Oswald', sans-serif;
  font-size: 1.25rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--navy-deep);
}

.quiz-parsha-ref {
  font-size: 0.85rem;
  color: var(--text-muted);
  font-weight: 500;
}

.quiz-tier-toggle {
  display: inline-flex;
  background-color: var(--bg-tint);
  border: 1.5px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.2rem;
  gap: 0.2rem;
}

.quiz-tier-btn {
  border: none;
  background: transparent;
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.36rem 0.85rem;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.quiz-tier-btn:hover:not(.active) {
  background-color: rgba(10, 116, 218, 0.08);
  color: var(--blue-accent);
}

.quiz-tier-btn.active {
  background-color: var(--navy-deep);
  color: #FFFFFF;
  box-shadow: 0 2px 6px rgba(7, 22, 43, 0.2);
}

.quiz-meta-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.82rem;
  color: var(--text-muted);
  font-weight: 500;
}

.quiz-progress-track {
  width: 100%;
  height: 6px;
  background-color: var(--bg-tint);
  border-radius: 999px;
  overflow: hidden;
}

.quiz-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--navy-deep) 0%, var(--blue-accent) 100%);
  border-radius: 999px;
  transition: width 0.3s ease;
}

.quiz-question-text {
  font-size: 1.02rem;
  font-weight: 600;
  line-height: 1.5;
  color: var(--navy-deep);
}

.quiz-options {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.5rem;
}

.quiz-option-btn {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  width: 100%;
  text-align: left;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.68rem 0.9rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.92rem;
  line-height: 1.45;
  color: var(--text-main);
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease, transform 0.15s ease;
}

.quiz-option-btn:hover:not(:disabled) {
  border-color: var(--blue-accent);
  background-color: #F4F9FF;
  transform: translateY(-1px);
}

.quiz-option-btn:disabled {
  cursor: default;
}

.quiz-option-letter {
  flex-shrink: 0;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 6px;
  background-color: var(--bg-tint);
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 0.05rem;
}

.quiz-option-btn.is-correct {
  background-color: #ECFDF5;
  border-color: #16A34A;
  color: #14532D;
}

.quiz-option-btn.is-correct .quiz-option-letter {
  background-color: #16A34A;
  color: #FFFFFF;
}

.quiz-option-btn.is-wrong {
  background-color: #FEF2F2;
  border-color: #DC2626;
  color: #7F1D1D;
}

.quiz-option-btn.is-wrong .quiz-option-letter {
  background-color: #DC2626;
  color: #FFFFFF;
}

.quiz-feedback {
  background-color: #F8FBFF;
  border: 1.5px solid var(--border-subtle);
  border-left: 4px solid var(--blue-accent);
  border-radius: 10px;
  padding: 0.85rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.quiz-feedback.correct {
  border-left-color: #16A34A;
  background-color: #F3FBF6;
}

.quiz-feedback.wrong {
  border-left-color: #DC2626;
  background-color: #FEF7F7;
}

.quiz-feedback-status {
  font-family: 'Oswald', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--navy-deep);
}

.quiz-feedback.correct .quiz-feedback-status {
  color: #15803D;
}

.quiz-feedback.wrong .quiz-feedback-status {
  color: #B91C1C;
}

.quiz-feedback-text {
  font-size: 0.9rem;
  line-height: 1.5;
  color: var(--text-main);
}

.quiz-source-line {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--navy-mid);
}

.quiz-footer-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.55rem;
  margin-top: 0.15rem;
}

.quiz-result-box {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 0.5rem 0 0.15rem;
}

.quiz-score-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  color: #FFFFFF;
  border-radius: 12px;
  padding: 1rem 1.2rem;
}

.quiz-score-main {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.quiz-score-label {
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #93C5FD;
}

.quiz-score-value {
  font-family: 'Oswald', sans-serif;
  font-size: 1.55rem;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.quiz-score-verdict {
  font-size: 0.9rem;
  color: #E2E8F0;
  max-width: 44ch;
}

.quiz-result-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.quiz-tg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  text-decoration: none;
  background-color: var(--blue-accent);
  border: 1.5px solid var(--blue-accent);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 0.85rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.45rem 0.9rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.quiz-tg-btn:hover {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
  transform: translateY(-1px);
}

@media (max-width: 768px) {
  .parsha-quiz-card {
    margin-top: 1rem;
    padding: 1rem 1.05rem;
  }

  .quiz-header {
    align-items: flex-start;
  }

  .quiz-tier-toggle {
    width: 100%;
  }

  .quiz-tier-btn {
    flex: 1 1 50%;
    text-align: center;
  }

  .quiz-result-actions .quote-btn,
  .quiz-result-actions .quiz-tg-btn,
  .quiz-footer-actions .quote-btn {
    flex: 1 1 auto;
    text-align: center;
  }
}

/* ================= ВКЛАДКА ТЕСТЫ (КАТЕГОРИИ, ТЕМЫ, СПОЙЛЕР ИСТОЧНИКА) ================= */
.quizzes-shell {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.quizzes-shell .parsha-quiz-card {
  margin-top: 0;
}

.quiz-controls-bar {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-subtle);
}

.quiz-category-tabs,
.quiz-topic-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.quiz-control-label {
  font-family: 'Oswald', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-right: 0.25rem;
}

.quiz-cat-btn,
.quiz-topic-btn {
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-surface);
  color: var(--navy-deep);
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  padding: 0.35rem 0.8rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.quiz-cat-btn:hover:not(.active),
.quiz-topic-btn:hover:not(.active) {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.quiz-cat-btn.active {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

.quiz-topic-btn.active {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
}

.quiz-source-spoiler {
  background-color: #F4F8FE;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 0.4rem 0.75rem;
  font-size: 0.84rem;
  color: var(--navy-mid);
}

.quiz-source-spoiler summary {
  cursor: pointer;
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--blue-accent);
  user-select: none;
  list-style: none;
}

.quiz-source-spoiler summary::-webkit-details-marker {
  display: none;
}

.quiz-source-spoiler summary::after {
  content: " ▾";
  font-size: 0.78rem;
}

.quiz-source-spoiler[open] summary::after {
  content: " ▴";
}

.quiz-source-spoiler-body {
  margin-top: 0.38rem;
  padding-top: 0.38rem;
  border-top: 1px dashed var(--border-subtle);
  font-weight: 500;
  color: var(--navy-deep);
}

.quiz-empty-state {
  background-color: #F8FBFF;
  border: 1.5px dashed var(--border-subtle);
  border-radius: 12px;
  padding: 1.4rem 1.2rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.94rem;
}

/* Уведомление-тост, закладки, продолжить слушать, анонимный вопрос и календарный переход */
.ato-toast {
  position: fixed;
  left: 50%;
  bottom: 1.35rem;
  transform: translate(-50%, 16px);
  background-color: var(--navy-deep);
  color: #FFFFFF;
  border: 1px solid rgba(144, 202, 249, 0.35);
  border-radius: 999px;
  padding: 0.55rem 1.15rem;
  font-size: 0.88rem;
  font-weight: 600;
  box-shadow: 0 14px 30px -8px rgba(7, 22, 43, 0.45);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.22s ease, transform 0.22s ease, visibility 0.22s ease;
  z-index: 1200;
  white-space: nowrap;
}

.ato-toast.visible {
  opacity: 1;
  visibility: visible;
  transform: translate(-50%, 0);
}

body.player-open .ato-toast {
  bottom: 5.75rem;
}

.card-deep-highlight {
  border-color: var(--blue-accent) !important;
  box-shadow: 0 0 0 3px rgba(10, 116, 218, 0.24), 0 16px 32px -12px rgba(7, 22, 43, 0.25) !important;
}

.bookmark-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-surface);
  color: var(--text-muted);
  border: 1.5px solid var(--border-subtle);
  border-radius: 9px;
  font-size: 1.05rem;
  line-height: 1;
  cursor: pointer;
  transition: all 0.2s ease;
}

.bookmark-btn:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  background-color: #F4F9FF;
}

.bookmark-btn.active {
  background-color: #FFF8E6;
  border-color: #EAB308;
  color: #B45309;
}

.card-bookmark-btn {
  flex: 0 0 38px;
}

.nigun-row-bookmark {
  width: 32px;
  height: 32px;
  border-radius: 7px;
  font-size: 0.96rem;
}

.sub-btn.fav-sub-btn {
  border-color: #E2D5B5;
}

.sub-btn.fav-sub-btn.active {
  background-color: #B45309;
  border-color: #B45309;
  color: #FFFFFF;
}

.resume-nigun-banner {
  margin: 0.85rem auto 0;
  padding: 0.7rem 1rem;
  background: linear-gradient(135deg, #FFFFFF 0%, #EEF5FD 100%);
  border: 1.5px solid #B6D2F2;
  border-radius: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem 1rem;
  box-shadow: 0 8px 20px -10px rgba(7, 22, 43, 0.14);
}

.resume-nigun-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.7rem;
  min-width: 0;
  flex: 1 1 240px;
}

.resume-nigun-pill {
  background-color: var(--navy-deep);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 0.24rem 0.6rem;
  border-radius: 999px;
  white-space: nowrap;
}

.resume-nigun-title {
  font-weight: 600;
  font-size: 0.92rem;
  color: var(--navy-deep);
  overflow: hidden;
  text-overflow: ellipsis;
}

.resume-nigun-actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.resume-nigun-close {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-surface);
  color: var(--text-muted);
  cursor: pointer;
  font-size: 0.85rem;
  transition: all 0.2s ease;
}

.resume-nigun-close:hover {
  border-color: var(--navy-deep);
  color: var(--navy-deep);
}

.calendar-strip-jump {
  background-color: var(--navy-deep);
  color: #FFFFFF;
  border: 1.5px solid var(--navy-deep);
  border-radius: 999px;
  font-family: 'Oswald', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 0.36rem 0.8rem;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.calendar-strip-jump:hover {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
}

.calendar-filter-bar {
  margin-bottom: 1.15rem;
  padding: 0.7rem 1rem;
  background-color: #F4F9FF;
  border: 1.5px solid #B6D2F2;
  border-radius: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.calendar-filter-text {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.92rem;
  color: var(--navy-deep);
}

.anon-question-bar {
  margin-top: 1.5rem;
  padding: 1.15rem 1.35rem;
  background: linear-gradient(135deg, #FFFFFF 0%, #EDF4FC 100%);
  border: 1.5px solid #C4DAFA;
  border-radius: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.9rem 1.25rem;
}

.anon-question-bar.compact {
  margin-top: 1.75rem;
}

.anon-question-info {
  flex: 1 1 320px;
}

.anon-question-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--blue-accent);
  margin-bottom: 0.25rem;
}

.anon-question-text {
  font-size: 0.93rem;
  color: var(--text-muted);
  margin: 0;
  line-height: 1.45;
}

.anon-question-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  background-color: var(--navy-deep);
  color: #FFFFFF;
  border: 1.5px solid var(--navy-deep);
  border-radius: 9px;
  padding: 0.68rem 1.1rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-decoration: none;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.anon-question-btn:hover {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  box-shadow: 0 8px 18px -6px rgba(10, 116, 218, 0.35);
}

.quiz-heading-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

.quiz-best-pill {
  display: inline-flex;
  align-items: center;
  background-color: #FFF8E6;
  border: 1px solid #F3D078;
  color: #92400E;
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.2rem 0.62rem;
  border-radius: 999px;
}

.quiz-result-best {
  margin-top: 0.45rem;
  font-size: 0.88rem;
  font-weight: 600;
  color: #92400E;
}

@media (max-width: 768px) {
  body.player-open .ato-toast {
    bottom: calc(9.5rem + env(safe-area-inset-bottom, 0px));
  }

  .anon-question-btn {
    width: 100%;
    justify-content: center;
    white-space: normal;
    text-align: center;
    line-height: 1.25;
    font-size: 0.82rem;
    padding: 0.65rem 0.85rem;
  }
}

/* Вход через Telegram, чип в шапке и модальное окно профиля */
.auth-header-slot {
  display: flex;
  justify-content: flex-end;
}

.auth-login-chip,
.auth-user-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: 10px;
  padding: 0.52rem 0.95rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;
}

.auth-login-chip {
  background-color: #FFFFFF;
  color: var(--navy-deep);
  border: 1.5px solid #B6D2F2;
  box-shadow: 0 4px 12px -4px rgba(7, 22, 43, 0.1);
}

.auth-login-chip:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  background-color: var(--bg-tint);
}

.auth-user-chip {
  background-color: #FFFFFF;
  color: var(--navy-deep);
  border: 1.5px solid #B6D2F2;
  max-width: 100%;
  box-shadow: 0 4px 12px -4px rgba(7, 22, 43, 0.1);
}

.auth-user-chip:hover {
  border-color: var(--blue-accent);
  background-color: #F4F9FF;
}

.auth-streak-badge {
  display: inline-flex;
  align-items: center;
  background-color: #FFF8E6;
  border: 1px solid #F3D078;
  color: #92400E;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-family: 'Inter', sans-serif;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
  white-space: nowrap;
}

.auth-chip-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 165px;
}

.auth-modal {
  position: fixed;
  inset: 0;
  background-color: rgba(7, 22, 43, 0.76);
  backdrop-filter: blur(5px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 1120;
}

.auth-modal.open {
  display: flex;
}

.auth-dialog {
  background-color: var(--bg-surface);
  width: 100%;
  max-width: 560px;
  max-height: 90vh;
  max-height: 90dvh;
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  border: 1.5px solid rgba(10, 116, 218, 0.35);
  box-shadow: 0 24px 60px rgba(7, 22, 43, 0.45);
  animation: modalZoomIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.auth-body {
  padding: 1.25rem 1.35rem 1.4rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.auth-lead {
  margin: 0;
  font-size: 0.94rem;
  line-height: 1.5;
  color: var(--navy-deep);
}

.auth-benefits {
  margin: 0;
  padding-left: 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
  color: var(--text-muted);
}

.tg-widget-wrap {
  min-height: 46px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0.75rem;
  background-color: #F4F8FE;
  border: 1.5px dashed #B6D2F2;
  border-radius: 12px;
}

.auth-widget-note,
.auth-api-hint {
  margin: 0;
  font-size: 0.83rem;
  color: var(--text-muted);
  text-align: center;
}

.auth-honest-note {
  margin: 0;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border-subtle);
  font-size: 0.84rem;
  color: var(--text-muted);
  text-align: center;
}

.auth-error-box {
  background-color: #FEF2F2;
  border: 1px solid #FECACA;
  color: #991B1B;
  border-radius: 10px;
  padding: 0.65rem 0.85rem;
  font-size: 0.88rem;
}

.auth-stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}

.auth-stat-tile {
  background-color: #F6FAFF;
  border: 1.5px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.65rem 0.8rem;
}

.auth-stat-label {
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  margin-bottom: 0.2rem;
}

.auth-stat-value {
  font-family: 'Oswald', sans-serif;
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--navy-deep);
}

.auth-profile-summary {
  background-color: #FFFFFF;
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
  padding: 0.85rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.auth-summary-row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.9rem;
}

.auth-summary-key {
  color: var(--text-muted);
}

.auth-summary-val {
  color: var(--navy-deep);
  font-weight: 600;
  text-align: right;
}

.auth-profile-form {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.auth-form-heading {
  font-family: 'Oswald', sans-serif;
  font-size: 1.02rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--navy-deep);
}

.auth-field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.auth-field-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--navy-deep);
}

.auth-input {
  width: 100%;
  padding: 0.56rem 0.78rem;
  border: 1.5px solid var(--border-subtle);
  border-radius: 8px;
  font-family: 'Inter', sans-serif;
  font-size: 0.92rem;
  color: var(--navy-deep);
  background-color: #FFFFFF;
}

.auth-input:focus {
  outline: none;
  border-color: var(--blue-accent);
  box-shadow: 0 0 0 3px rgba(10, 116, 218, 0.14);
}

.auth-interests-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.auth-interest-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.36rem 0.65rem;
  border: 1.5px solid var(--border-subtle);
  border-radius: 999px;
  background-color: #F8FBFF;
  font-size: 0.84rem;
  color: var(--navy-deep);
  cursor: pointer;
}

.auth-consent-row {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  font-size: 0.84rem;
  line-height: 1.38;
  color: var(--text-muted);
  cursor: pointer;
}

.auth-consent-row input {
  margin-top: 0.18rem;
}

.auth-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
}

.auth-logout-btn {
  margin-left: auto;
  color: #991B1B;
  border-color: #FECACA;
}

.auth-logout-btn:hover {
  border-color: #DC2626;
  color: #DC2626;
  background-color: #FEF2F2;
}

@media (max-width: 768px) {
  .auth-header-slot {
    justify-content: flex-end;
    flex: 0 0 auto;
  }

  .auth-login-chip,
  .auth-user-chip {
    width: auto;
    padding: 0.42rem 0.72rem;
    font-size: 0.82rem;
  }

  .auth-chip-name {
    max-width: 105px;
  }

  .auth-stats-grid {
    grid-template-columns: 1fr;
  }

  .auth-logout-btn {
    margin-left: 0;
  }
}

/* Вкладки профиля, настройки, переключатели и масштаб шрифта чтения */
.daily-quote-text {
  font-size: calc(1.06rem * var(--article-font-scale, 1));
}

.featured-issue-desc,
.about-hero p,
.about-card p {
  font-size: calc(0.96rem * var(--article-font-scale, 1));
}

.auth-chip-sep {
  color: var(--border-subtle);
  font-family: 'Inter', sans-serif;
  font-weight: 400;
}

.auth-chip-gear {
  font-size: 0.95rem;
  color: var(--text-muted);
  line-height: 1;
}

.auth-loading-box {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  padding: 0.95rem 1rem;
  background-color: #F4F8FE;
  border: 1.5px solid #B6D2F2;
  border-radius: 12px;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--navy-deep);
}

@keyframes atoSpin {
  to { transform: rotate(360deg); }
}

.auth-spinner {
  width: 18px;
  height: 18px;
  border: 2.5px solid #CFE0F5;
  border-top-color: var(--blue-accent);
  border-radius: 50%;
  animation: atoSpin 0.8s linear infinite;
}

.auth-tabs-bar {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem;
  padding: 0.3rem;
  background-color: #EDF4FC;
  border: 1px solid var(--border-subtle);
  border-radius: 11px;
}

.auth-tab-btn {
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-family: 'Oswald', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.auth-tab-btn.active {
  background-color: var(--navy-deep);
  color: #FFFFFF;
  box-shadow: 0 4px 10px -4px rgba(7, 22, 43, 0.35);
}

.auth-user-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  padding: 0.75rem 0.95rem;
  background: linear-gradient(135deg, #F7FBFF 0%, #EDF4FC 100%);
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
}

.auth-user-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--navy-deep);
  line-height: 1.2;
}

.auth-user-handle {
  font-size: 0.84rem;
  color: var(--blue-accent);
  font-weight: 500;
}

.auth-status-pill {
  font-size: 0.78rem;
  font-weight: 600;
  padding: 0.24rem 0.65rem;
  border-radius: 999px;
}

.auth-status-pill.ok {
  background-color: #E8F7EE;
  border: 1px solid #86EFAC;
  color: #166534;
}

.auth-status-pill.pending {
  background-color: #FFF8E6;
  border: 1px solid #F3D078;
  color: #92400E;
}

.settings-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.settings-toggle-row,
.settings-block-card {
  background-color: #FFFFFF;
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
  padding: 0.85rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.settings-toggle-row {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 0.9rem;
  cursor: pointer;
}

.settings-action-card {
  gap: 0.7rem;
}

.settings-row-info {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  min-width: 0;
}

.settings-row-title {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--navy-deep);
}

.settings-row-desc {
  font-size: 0.82rem;
  line-height: 1.38;
  color: var(--text-muted);
}

.ato-switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
  flex: 0 0 44px;
}

.ato-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.ato-switch-slider {
  position: absolute;
  inset: 0;
  background-color: #CBD5E1;
  border-radius: 999px;
  transition: background-color 0.2s ease;
  cursor: pointer;
}

.ato-switch-slider::before {
  content: "";
  position: absolute;
  width: 18px;
  height: 18px;
  left: 3px;
  bottom: 3px;
  background-color: #FFFFFF;
  border-radius: 50%;
  transition: transform 0.2s ease;
  box-shadow: 0 1px 3px rgba(7, 22, 43, 0.25);
}

.ato-switch input:checked + .ato-switch-slider {
  background-color: var(--blue-accent);
}

.ato-switch input:checked + .ato-switch-slider::before {
  transform: translateX(20px);
}

.settings-segmented {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
}

.settings-segmented.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.settings-seg-btn {
  padding: 0.48rem 0.5rem;
  border: 1.5px solid var(--border-subtle);
  border-radius: 8px;
  background-color: #F8FBFF;
  color: var(--navy-deep);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s ease;
}

.settings-seg-btn.active {
  background-color: var(--navy-deep);
  border-color: var(--navy-deep);
  color: #FFFFFF;
}

.settings-danger-card {
  background-color: #FEF2F2;
  border: 1.5px solid #FECACA;
  border-radius: 12px;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.settings-danger-title {
  font-size: 0.92rem;
  font-weight: 700;
  color: #991B1B;
}

.settings-danger-confirm-text {
  font-size: 0.83rem;
  line-height: 1.4;
  color: #7F1D1D;
}

.auth-danger-btn {
  align-self: flex-start;
  color: #991B1B;
  border-color: #FCA5A5;
  background-color: #FFFFFF;
}

.auth-danger-btn:hover {
  background-color: #DC2626;
  border-color: #DC2626;
  color: #FFFFFF;
}

.auth-danger-solid-btn {
  background-color: #DC2626;
  border-color: #DC2626;
  color: #FFFFFF;
}

.auth-danger-solid-btn:hover {
  background-color: #B91C1C;
  border-color: #B91C1C;
}

@media (max-width: 480px) {
  .settings-segmented {
    grid-template-columns: 1fr;
  }
}

/* Система ачивок на вкладке «Профиль» */
.achievements-section {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding-top: 0.35rem;
  border-top: 1px solid var(--border-subtle);
}

.achievements-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.achievements-counter {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--blue-accent);
  background-color: #EBF4FF;
  border: 1px solid #B6D2F2;
  padding: 0.18rem 0.6rem;
  border-radius: 999px;
  white-space: nowrap;
}

.achievements-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
}

.achievement-badge {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  padding: 0.6rem 0.7rem;
  border-radius: 10px;
  border: 1.5px solid var(--border-subtle);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.achievement-badge.unlocked {
  background: linear-gradient(135deg, #F4F9FF 0%, #E6F0FC 100%);
  border-color: #93C5FD;
  box-shadow: 0 4px 12px -6px rgba(10, 116, 218, 0.25);
}

.achievement-badge.locked {
  background-color: #F8FAFC;
  border-color: #E2E8F0;
  opacity: 0.72;
}

.achievement-icon {
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1rem;
  background-color: #FFFFFF;
  border: 1px solid #CFE0F5;
}

.achievement-badge.locked .achievement-icon {
  filter: grayscale(1);
  background-color: #F1F5F9;
  border-color: #E2E8F0;
}

.achievement-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
}

.achievement-title {
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--navy-deep);
  line-height: 1.2;
}

.achievement-hint {
  font-size: 0.74rem;
  line-height: 1.3;
  color: var(--text-muted);
}

@media (max-width: 480px) {
  .achievements-grid {
    grid-template-columns: 1fr;
  }
}

/* ================= ТЁМНАЯ ТЕМА (БЕЗ ЗОЛОТА) ================= */
[data-theme="dark"] {
  --bg-page: #09182B;
  --bg-surface: #0D213A;
  --bg-tint: #132D4E;
  --navy-deep: #E8F1FC;
  --navy-mid: #16355C;
  --blue-accent: #38BDF8;
  --blue-bright: #60A5FA;
  --border-subtle: #1E3E66;
  --text-main: #E8F1FC;
  --text-muted: #9CB4D1;
  --shadow-card: 0 12px 28px -8px rgba(2, 8, 18, 0.55);
  --shadow-hover: 0 18px 36px -10px rgba(56, 189, 248, 0.22);
}

[data-theme="dark"] body {
  background-color: #09182B;
  background-image:
    radial-gradient(circle at 15% 0%, rgba(56, 189, 248, 0.08) 0%, transparent 45%),
    radial-gradient(circle at 85% 15%, rgba(30, 136, 229, 0.08) 0%, transparent 48%);
  color: #E8F1FC;
}

[data-theme="dark"] .zmanim-bar {
  background-color: #061120;
  border-bottom-color: #1E3E66;
}

[data-theme="dark"] header {
  background: linear-gradient(135deg, #09182B 0%, #0D213A 65%, #122C4D 100%);
  border-bottom-color: #1E3E66;
}

[data-theme="dark"] .logo-frame {
  background-color: #FFFFFF;
  border-color: #274D7D;
}

[data-theme="dark"] h1,
[data-theme="dark"] .card-title,
[data-theme="dark"] .daily-quote-text,
[data-theme="dark"] .quiz-heading,
[data-theme="dark"] .quiz-question-text,
[data-theme="dark"] .nigun-row-title,
[data-theme="dark"] .auth-user-title,
[data-theme="dark"] .auth-stat-value,
[data-theme="dark"] .auth-summary-val,
[data-theme="dark"] .auth-form-heading,
[data-theme="dark"] .auth-field-label,
[data-theme="dark"] .settings-row-title,
[data-theme="dark"] .achievement-title,
[data-theme="dark"] .donate-box h2,
[data-theme="dark"] .about-hero h2,
[data-theme="dark"] .about-card h3,
[data-theme="dark"] .patron-name {
  color: #E8F1FC;
}

[data-theme="dark"] .card,
[data-theme="dark"] .calendar-strip,
[data-theme="dark"] .patrons-box,
[data-theme="dark"] .donate-box,
[data-theme="dark"] .about-hero,
[data-theme="dark"] .about-card,
[data-theme="dark"] .about-contact-bar,
[data-theme="dark"] .nigun-list-toolbar,
[data-theme="dark"] .nigun-row,
[data-theme="dark"] .auth-dialog,
[data-theme="dark"] .legal-dialog,
[data-theme="dark"] .pdf-dialog,
[data-theme="dark"] .settings-toggle-row,
[data-theme="dark"] .settings-block-card,
[data-theme="dark"] .auth-profile-summary,
[data-theme="dark"] .author-profile-bar,
[data-theme="dark"] .status-box {
  background: #0D213A;
  background-color: #0D213A;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .card-top,
[data-theme="dark"] .legal-toolbar,
[data-theme="dark"] .pdf-toolbar,
[data-theme="dark"] .nigun-player-bar,
[data-theme="dark"] .patrons-header,
[data-theme="dark"] .featured-issue-banner,
[data-theme="dark"] .quiz-score-banner {
  background: linear-gradient(135deg, #081526 0%, #0F2745 100%);
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-player-bar {
  border-top: 2px solid var(--blue-accent);
}

[data-theme="dark"] .card.issue-card .card-top,
[data-theme="dark"] .card.news-afisha .card-top,
[data-theme="dark"] .card.news-release .card-top {
  background: linear-gradient(90deg, #0D3A73 0%, #0284C7 100%);
  border-color: #1E3E66;
  color: #FFFFFF;
}

[data-theme="dark"] .daily-quote-box,
[data-theme="dark"] .parsha-quiz-card,
[data-theme="dark"] .resume-nigun-banner,
[data-theme="dark"] .anon-question-bar,
[data-theme="dark"] .calendar-filter-bar,
[data-theme="dark"] .auth-user-banner,
[data-theme="dark"] .auth-stat-tile,
[data-theme="dark"] .auth-loading-box,
[data-theme="dark"] .tg-widget-wrap {
  background: linear-gradient(135deg, #0D213A 0%, #122B4B 100%);
  border-color: #244B7A;
  color: #E8F1FC;
}

[data-theme="dark"] .calendar-strip-chip,
[data-theme="dark"] .quiz-option-btn,
[data-theme="dark"] .quiz-feedback,
[data-theme="dark"] .quiz-source-spoiler,
[data-theme="dark"] .quiz-empty-state,
[data-theme="dark"] .auth-tabs-bar,
[data-theme="dark"] .auth-interest-chip,
[data-theme="dark"] .settings-seg-btn,
[data-theme="dark"] .patron-row {
  background-color: #102847;
  border-color: #1F436E;
  color: #E8F1FC;
}

[data-theme="dark"] .quiz-option-btn:hover:not(:disabled),
[data-theme="dark"] .patron-row:hover {
  background-color: #16365E;
  border-color: #38BDF8;
}

[data-theme="dark"] .quiz-option-btn.is-correct {
  background-color: rgba(22, 163, 74, 0.2);
  border-color: #22C55E;
  color: #DCFCE7;
}

[data-theme="dark"] .quiz-option-btn.is-wrong {
  background-color: rgba(220, 38, 38, 0.22);
  border-color: #EF4444;
  color: #FEE2E2;
}

[data-theme="dark"] .quiz-feedback.correct {
  background-color: rgba(22, 163, 74, 0.14);
}

[data-theme="dark"] .quiz-feedback.wrong {
  background-color: rgba(220, 38, 38, 0.14);
}

[data-theme="dark"] .quiz-feedback.correct .quiz-feedback-status {
  color: #4ADE80;
}

[data-theme="dark"] .quiz-feedback.wrong .quiz-feedback-status {
  color: #FCA5A5;
}

[data-theme="dark"] .quiz-source-line,
[data-theme="dark"] .quiz-source-spoiler-body {
  color: #93C5FD;
}

[data-theme="dark"] .calendar-chip-tag,
[data-theme="dark"] .achievements-counter,
[data-theme="dark"] .quiz-option-letter,
[data-theme="dark"] .patron-tier {
  background-color: #173861;
  border-color: #29558A;
  color: #7DD3FC;
}

[data-theme="dark"] .calendar-chip-title,
[data-theme="dark"] .calendar-strip-label {
  color: #E8F1FC;
}

[data-theme="dark"] .main-tabs .filter-btn,
[data-theme="dark"] .sub-btn,
[data-theme="dark"] .search-input,
[data-theme="dark"] .quote-btn,
[data-theme="dark"] .read-btn,
[data-theme="dark"] .card-share-btn,
[data-theme="dark"] .bookmark-btn,
[data-theme="dark"] .nigun-row-share,
[data-theme="dark"] .nigun-row-article,
[data-theme="dark"] .nigun-row-dl,
[data-theme="dark"] .auth-login-chip,
[data-theme="dark"] .auth-user-chip,
[data-theme="dark"] .auth-input,
[data-theme="dark"] .tg-btn.secondary,
[data-theme="dark"] .resume-nigun-close {
  background-color: #112A4A;
  border-color: #254C7C;
  color: #E8F1FC;
}

[data-theme="dark"] .search-input::placeholder,
[data-theme="dark"] .auth-input::placeholder {
  color: #84A3C7;
}

[data-theme="dark"] .main-tabs .filter-btn.active,
[data-theme="dark"] .sub-btn.active,
[data-theme="dark"] .quote-btn.primary,
[data-theme="dark"] .tg-btn.primary,
[data-theme="dark"] .auth-tab-btn.active,
[data-theme="dark"] .settings-seg-btn.active,
[data-theme="dark"] .quiz-tier-btn.active,
[data-theme="dark"] .quiz-cat-btn.active,
[data-theme="dark"] .quiz-topic-btn.active,
[data-theme="dark"] .calendar-strip-jump,
[data-theme="dark"] .anon-question-btn,
[data-theme="dark"] .about-contact-btn,
[data-theme="dark"] .donate-cta {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .read-btn:hover,
[data-theme="dark"] .quote-btn:hover,
[data-theme="dark"] .card-share-btn:hover,
[data-theme="dark"] .bookmark-btn:hover,
[data-theme="dark"] .nigun-row-share:hover,
[data-theme="dark"] .nigun-row-article:hover,
[data-theme="dark"] .nigun-row-dl:hover {
  background-color: #183B66;
  border-color: #38BDF8;
  color: #FFFFFF;
}

/* Тёмная тема: без золота и жёлтого — используем светло-голубые акценты */
[data-theme="dark"] .auth-streak-badge,
[data-theme="dark"] .quiz-best-pill,
[data-theme="dark"] .bookmark-btn.active,
[data-theme="dark"] .sub-btn.fav-sub-btn.active {
  background-color: rgba(56, 189, 248, 0.18);
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .quiz-result-best {
  color: #7DD3FC;
}

[data-theme="dark"] .achievement-badge.unlocked {
  background: linear-gradient(135deg, #102B4D 0%, #173B69 100%);
  border-color: #38BDF8;
  box-shadow: 0 6px 16px -6px rgba(56, 189, 248, 0.28);
}

[data-theme="dark"] .achievement-badge.locked {
  background-color: #0B1B30;
  border-color: #1B3759;
  opacity: 0.7;
}

[data-theme="dark"] .achievement-icon {
  background-color: #0D213A;
  border-color: #274F80;
}

[data-theme="dark"] .achievement-badge.locked .achievement-icon {
  background-color: #09182B;
  border-color: #1A3352;
}

[data-theme="dark"] .settings-danger-card,
[data-theme="dark"] .auth-error-box {
  background-color: rgba(153, 27, 27, 0.22);
  border-color: #EF4444;
  color: #FECACA;
}

[data-theme="dark"] .settings-danger-title,
[data-theme="dark"] .settings-danger-confirm-text {
  color: #FECACA;
}

[data-theme="dark"] .auth-logout-btn,
[data-theme="dark"] .auth-danger-btn {
  background-color: rgba(127, 29, 29, 0.25);
  border-color: #EF4444;
  color: #FECACA;
}

[data-theme="dark"] footer {
  background-color: #061120;
  border-top-color: #1E3E66;
}

[data-theme="dark"] .scroll-top-btn {
  background: linear-gradient(135deg, #0E2A4D 0%, #163C6B 100%);
  border-color: #38BDF8;
}


/* ================= РАЗГРУЗКА ИНТЕРФЕЙСА, ЕЩЁ, ПЛЕЙЛИСТЫ И ТОП ЧИТАТЕЛЕЙ ================= */
.controls {
  position: relative;
  z-index: 40;
  margin: 1.35rem auto 1.25rem;
  gap: 0.85rem 1.25rem;
  padding-bottom: 1.05rem;
}

.grid {
  gap: 1.65rem;
}

.card:not(.issue-card):not(.news-release):not(.news-spoiler):not(.news-site-update) .card-top {
  background: var(--bg-tint);
  color: var(--navy-deep);
  border-bottom: 1px solid var(--border-subtle);
}

.card:not(.issue-card):not(.news-release):not(.news-spoiler):not(.news-site-update) .author-top-btn {
  background-color: var(--bg-surface);
  border-color: var(--border-subtle);
  color: var(--blue-accent);
}

[data-theme="dark"] .card:not(.issue-card):not(.news-release):not(.news-spoiler):not(.news-site-update) .author-top-btn {
  background-color: #112A4A;
  border-color: #254C7C;
  color: #7DD3FC;
}

.card-desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.5;
}

/* Выпадающее меню «Ещё» */
.more-menu-wrap {
  position: relative;
  display: inline-flex;
}

.more-menu-popover {
  position: absolute;
  top: calc(100% + 0.45rem);
  right: 0;
  min-width: 236px;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
  box-shadow: 0 18px 40px -10px rgba(7, 22, 43, 0.24);
  padding: 0.4rem;
  display: none;
  flex-direction: column;
  gap: 0.2rem;
  z-index: 600;
}

.more-menu-wrap.open .more-menu-popover {
  display: flex;
}

.more-menu-item {
  width: 100%;
  text-align: left;
  background: transparent;
  border: none;
  border-radius: 8px;
  padding: 0.55rem 0.78rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--navy-deep);
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.more-menu-item:hover,
.more-menu-item.active {
  background-color: var(--bg-tint);
  color: var(--blue-accent);
}

/* Главная: секции с воздухом и сегментированный переключатель */
.home-overview-section {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  margin-bottom: 1.75rem;
}

.home-section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
  margin-bottom: 1.15rem;
}

.home-section-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.35rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
}

.section-breadcrumb-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;
  margin-bottom: 1.25rem;
}

.section-breadcrumb-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.2rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
}

.section-segmented-switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding: 0.3rem;
  background-color: var(--bg-tint);
  border: 1.5px solid var(--border-subtle);
  border-radius: 11px;
  margin-bottom: 1rem;
}

.seg-switch-btn {
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.44rem 0.95rem;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}

.seg-switch-btn:hover {
  color: var(--blue-accent);
}

.seg-switch-btn.active {
  background-color: var(--bg-surface);
  color: var(--navy-deep);
  box-shadow: 0 3px 10px -4px rgba(7, 22, 43, 0.25);
}

#rubricSubBar.sub-filters {
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 1.35rem;
}

.rubric-chips-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

/* Нижний компактный док дополнительных разделов */
.bottom-community-dock {
  margin-top: 2.5rem;
  padding-top: 1.35rem;
  border-top: 1px solid var(--border-subtle);
}

.bottom-dock-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
}

.dock-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  border-radius: 999px;
  padding: 0.48rem 1rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease, background-color 0.2s ease;
}

.dock-pill-btn:hover,
.dock-pill-btn.active {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  background-color: var(--bg-tint);
}

.dock-bot-link {
  background-color: var(--bg-tint);
  border-color: #B6D2F2;
  color: var(--blue-accent);
}

/* Нигуним: компактные действия + Мои плейлисты */
.nigun-row-submeta {
  font-size: 0.76rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nigun-toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.nigun-icon-action,
.compact-icon-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-page);
  color: var(--navy-deep);
  font-size: 0.92rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.18s ease;
}

.nigun-icon-action:hover,
.compact-icon-btn:hover {
  border-color: var(--blue-accent);
  background-color: var(--bg-tint);
  color: var(--blue-accent);
}

.nigun-icon-action.danger:hover {
  border-color: #EF4444;
  background-color: #FEF2F2;
  color: #DC2626;
}

.playlists-shell {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.playlist-create-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  align-items: center;
}

.playlist-create-bar .auth-input {
  flex: 1 1 240px;
}

.playlist-active-card {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 14px;
  padding: 1.1rem 1.2rem;
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.playlist-active-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.playlist-title-meta {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.playlist-active-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.22rem;
  text-transform: uppercase;
  color: var(--navy-deep);
}

.playlist-active-count {
  font-size: 0.84rem;
  color: var(--text-muted);
}

.playlist-active-actions,
.playlist-rename-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.playlist-rename-form {
  width: 100%;
}

.playlist-rename-form .auth-input {
  flex: 1 1 220px;
}

.playlist-picker-dialog {
  max-width: 440px;
}

.playlist-picker-track-name {
  font-family: 'Oswald', sans-serif;
  font-size: 1.05rem;
  color: var(--navy-deep);
}

.playlist-picker-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.playlist-pick-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.6rem 0.85rem;
  border-radius: 10px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-surface);
  color: var(--navy-deep);
  cursor: pointer;
  font-size: 0.92rem;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.playlist-pick-row:hover {
  border-color: var(--blue-accent);
}

.playlist-pick-row.active {
  background-color: var(--bg-tint);
  border-color: var(--blue-accent);
}

.playlist-pick-name {
  font-weight: 600;
  text-align: left;
}

.playlist-pick-meta {
  font-size: 0.8rem;
  color: var(--blue-accent);
  font-weight: 600;
  white-space: nowrap;
}

.playlist-picker-empty {
  font-size: 0.88rem;
  color: var(--text-muted);
  padding: 0.5rem 0;
}

.playlist-create-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding-top: 0.6rem;
  border-top: 1px solid var(--border-subtle);
}

.playlist-create-inline .auth-input {
  flex: 1 1 180px;
}

/* Топ читателей АТО */
.leaderboard-card {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 16px;
  box-shadow: var(--shadow-card);
  padding: 1.35rem 1.45rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.leaderboard-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.leaderboard-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.45rem;
  text-transform: uppercase;
  color: var(--navy-deep);
}

.leaderboard-subtitle {
  margin-top: 0.15rem;
  font-size: 0.88rem;
  color: var(--text-muted);
}

.leaderboard-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.leaderboard-row {
  display: grid;
  grid-template-columns: 38px 1fr auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.7rem 0.9rem;
  border-radius: 11px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-surface);
}

.leaderboard-row.top-3 {
  background-color: #F4F9FF;
  border-color: #93C5FD;
}

.leaderboard-rank {
  font-family: 'Oswald', sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--text-muted);
  text-align: center;
}

.leaderboard-row.top-3 .leaderboard-rank {
  color: var(--blue-accent);
}

.leaderboard-user {
  min-width: 0;
}

.leaderboard-name {
  font-weight: 700;
  font-size: 0.96rem;
  color: var(--navy-deep);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.leaderboard-role {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.leaderboard-metrics {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.15rem;
}

.leaderboard-streak-pill {
  display: inline-flex;
  align-items: center;
  background-color: var(--bg-tint);
  border: 1px solid #93C5FD;
  color: var(--navy-deep);
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 700;
  white-space: nowrap;
}

.leaderboard-best-meta {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.leaderboard-footer-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border-subtle);
  font-size: 0.85rem;
  color: var(--text-muted);
}

/* Тёмная тема для новых блоков (строго без золота/жёлтого) */
[data-theme="dark"] .card:not(.issue-card):not(.news-release):not(.news-spoiler):not(.news-site-update) .card-top {
  background-color: #081526;
  color: #E8F1FC;
  border-bottom-color: #1E3E66;
}

[data-theme="dark"] .home-section-title,
[data-theme="dark"] .section-breadcrumb-title,
[data-theme="dark"] .playlist-active-title,
[data-theme="dark"] .playlist-picker-track-name,
[data-theme="dark"] .leaderboard-title,
[data-theme="dark"] .leaderboard-name {
  color: #E8F1FC;
}

[data-theme="dark"] .section-segmented-switch {
  background-color: #081526;
  border-color: #1E3E66;
}

[data-theme="dark"] .seg-switch-btn {
  color: #9CB4D1;
}

[data-theme="dark"] .seg-switch-btn.active {
  background-color: #132D4E;
  color: #E8F1FC;
}

[data-theme="dark"] .more-menu-popover,
[data-theme="dark"] .playlist-active-card,
[data-theme="dark"] .playlist-pick-row,
[data-theme="dark"] .leaderboard-card,
[data-theme="dark"] .leaderboard-row {
  background-color: #0D213A;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .more-menu-item {
  color: #E8F1FC;
}

[data-theme="dark"] .more-menu-item:hover,
[data-theme="dark"] .more-menu-item.active {
  background-color: #16365E;
  color: #7DD3FC;
}

[data-theme="dark"] .card-icon-btn,
[data-theme="dark"] .nigun-icon-action,
[data-theme="dark"] .compact-icon-btn,
[data-theme="dark"] .dock-pill-btn {
  background-color: #112A4A;
  border-color: #254C7C;
  color: #E8F1FC;
}

[data-theme="dark"] .card-icon-btn:hover,
[data-theme="dark"] .nigun-icon-action:hover,
[data-theme="dark"] .compact-icon-btn:hover,
[data-theme="dark"] .dock-pill-btn:hover,
[data-theme="dark"] .dock-pill-btn.active,
[data-theme="dark"] .playlist-pick-row.active {
  background-color: #183B66;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .leaderboard-row.top-3 {
  background: linear-gradient(135deg, #102B4D 0%, #153763 100%);
  border-color: #38BDF8;
}

[data-theme="dark"] .leaderboard-row.top-3 .leaderboard-rank,
[data-theme="dark"] .playlist-pick-meta {
  color: #7DD3FC;
}

[data-theme="dark"] .leaderboard-streak-pill {
  background-color: rgba(56, 189, 248, 0.16);
  border-color: #38BDF8;
  color: #BAE6FD;
}

/* Адаптив для узких смартфонов (360-414 px) */
@media (max-width: 540px) {
  main {
    padding: 0 0.85rem 3.5rem;
  }
  .subtitle {
    display: none;
  }
  .section-segmented-switch {
    width: 100%;
  }
  .seg-switch-btn {
    flex: 1 1 auto;
    text-align: center;
    padding: 0.42rem 0.55rem;
    font-size: 0.82rem;
  }
  .more-menu-popover {
    right: 0;
    left: auto;
    min-width: 236px;
  }
  .leaderboard-card {
    padding: 1rem 0.95rem;
  }
  .leaderboard-row {
    grid-template-columns: 30px 1fr auto;
    gap: 0.5rem;
    padding: 0.6rem 0.65rem;
  }
}


/* ================= МИНИ-ПЛЕЕР В ЧИТАЛКЕ, КАРТОЧКА МЫСЛИ ДНЯ И МЕСЯЦЫ 5787 ================= */
.pdf-mini-player {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 1.15rem;
  background-color: var(--bg-tint);
  border-bottom: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  flex: 0 0 auto;
}

.pdf-mini-play-btn {
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  border-radius: 50%;
  border: none;
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  color: #FFFFFF;
  font-size: 0.86rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(10, 116, 218, 0.32);
  transition: transform 0.18s ease;
}

.pdf-mini-play-btn:hover {
  transform: scale(1.06);
}

.pdf-mini-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  flex: 1 1 180px;
}

.pdf-mini-badge {
  background-color: var(--navy-deep);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.16rem 0.5rem;
  border-radius: 6px;
  white-space: nowrap;
}

.pdf-mini-title {
  font-family: 'Oswald', sans-serif;
  font-size: 0.96rem;
  color: var(--navy-deep);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pdf-mini-progress-wrap {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex: 1 1 190px;
  max-width: 300px;
}

.pdf-mini-progress {
  flex: 1;
  min-width: 70px;
  height: 5px;
  accent-color: var(--blue-accent);
  cursor: pointer;
}

.pdf-mini-time {
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  color: var(--text-muted);
  min-width: 32px;
  text-align: center;
}

/* Превью JPEG-карточки «Мысль дня» */
.quote-card-dialog {
  max-width: 560px;
}

.quote-card-preview-body {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.quote-card-img-wrap {
  border-radius: 12px;
  overflow: hidden;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-tint);
  display: flex;
  justify-content: center;
}

.quote-card-preview-img {
  width: 100%;
  max-height: 62vh;
  object-fit: contain;
  display: block;
}

.quote-card-preview-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  justify-content: center;
}

/* Компактный фильтр по месяцам 5787 внутри «Читать» */
.month-chips-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.month-filter-label {
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-right: 0.15rem;
}

[data-theme="dark"] .pdf-mini-player {
  background-color: #0D213A;
  border-bottom-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .pdf-mini-badge {
  background-color: #173861;
  color: #7DD3FC;
  border: 1px solid #29558A;
}

[data-theme="dark"] .pdf-mini-title {
  color: #E8F1FC;
}

[data-theme="dark"] .pdf-mini-time,
[data-theme="dark"] .month-filter-label {
  color: #9CB4D1;
}

[data-theme="dark"] .pdf-mini-progress {
  accent-color: #38BDF8;
}

[data-theme="dark"] .quote-card-img-wrap {
  background-color: #081526;
  border-color: #1E3E66;
}

[data-theme="dark"] .resume-nigun-pill,
[data-theme="dark"] .ato-toast,
[data-theme="dark"] .patron-row:first-child .patron-rank {
  background: linear-gradient(135deg, #133157 0%, #173B69 100%);
  border: 1px solid #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .pdf-action-btn,
[data-theme="dark"] .filter-btn.active,
[data-theme="dark"] .quote-btn.primary:hover,
[data-theme="dark"] .quiz-tg-btn:hover {
  background: #0284C7;
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .quiz-progress-fill,
[data-theme="dark"] .ato-preloader-bar-fill {
  background: linear-gradient(90deg, #1D4ED8 0%, #38BDF8 100%);
}

/* Переключатель темы внутри выпадающего меню «Ещё» */
.more-menu-divider {
  height: 1px;
  background-color: var(--border-subtle);
  margin: 0.25rem 0.45rem;
}

.more-menu-theme-block {
  padding: 0.35rem 0.55rem 0.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
}

.more-menu-theme-label {
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.more-theme-segmented {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.25rem;
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 0.2rem;
}

.more-theme-btn {
  background: transparent;
  border: none;
  border-radius: 6px;
  padding: 0.34rem 0.35rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.more-theme-btn:hover {
  color: var(--navy-deep);
}

.more-theme-btn.active {
  background-color: var(--bg-surface);
  color: var(--navy-deep);
  box-shadow: 0 2px 6px rgba(7, 22, 43, 0.1);
}

[data-theme="dark"] .more-menu-divider {
  background-color: #1E3E66;
}

[data-theme="dark"] .more-menu-theme-label,
[data-theme="dark"] .more-theme-btn {
  color: #9CB4D1;
}

[data-theme="dark"] .more-theme-btn:hover {
  color: #E8F1FC;
}

[data-theme="dark"] .more-theme-segmented {
  background-color: #081526;
  border-color: #1E3E66;
}

[data-theme="dark"] .more-theme-btn.active {
  background-color: #133157;
  color: #BAE6FD;
  box-shadow: none;
}

@media (max-width: 600px) {
  .pdf-mini-player {
    flex-wrap: wrap;
    padding: 0.5rem 0.75rem;
    gap: 0.45rem 0.65rem;
  }
  .pdf-mini-meta {
    flex: 1 1 calc(100% - 48px);
  }
  .pdf-mini-progress-wrap {
    flex: 1 1 100%;
    max-width: none;
  }
}

/* ================= КУРС ИВРИТА (BETA) ================= */
.ato-beta-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.12rem 0.45rem;
  border-radius: 999px;
  font-family: 'Oswald', sans-serif;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background-color: #E0F2FE;
  color: #0369A1;
  border: 1px solid #BAE6FD;
  line-height: 1.2;
}

.ato-beta-pill.large {
  font-size: 0.76rem;
  padding: 0.2rem 0.58rem;
}

.more-menu-item-beta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.dock-pill-beta {
  gap: 0.4rem;
}

.hebrew-rtl,
.hebrew-inline-rtl {
  font-family: 'Noto Sans Hebrew', 'Rubik', 'Arial', 'Segoe UI', sans-serif;
  direction: rtl;
  unicode-bidi: isolate;
  font-feature-settings: "kern" 1, "mark" 1, "mkmk" 1;
}

.hebrew-inline-rtl {
  display: inline;
  font-size: 1.12em;
  line-height: 1.6;
  padding: 0 0.14rem;
}

.hebrew-course-shell {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  animation: fadeSlideUp 0.35s ease-out both;
}

.hebrew-hero-card,
.hebrew-lesson-header-card,
.hebrew-subcard,
.hebrew-flashcards-shell,
.hebrew-exercise-card,
.hebrew-grammar-card {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  padding: 1.2rem 1.35rem;
}

.hebrew-hero-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.hebrew-hero-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.85rem;
}

.hebrew-title-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.hebrew-main-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.55rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
  margin: 0;
}

.hebrew-main-sub {
  margin: 0.25rem 0 0;
  font-size: 0.9rem;
  color: var(--text-muted);
}

.hebrew-tracks-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.hebrew-track-btn {
  text-align: left;
  background-color: var(--bg-tint);
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
  padding: 0.85rem 1rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  transition: border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
}

.hebrew-track-btn:hover {
  border-color: var(--blue-accent);
}

.hebrew-track-btn.active {
  background: linear-gradient(135deg, #EFF6FF 0%, #E0F2FE 100%);
  border-color: var(--blue-accent);
  box-shadow: 0 8px 20px -8px rgba(10, 116, 218, 0.28);
}

.hebrew-track-btn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.hebrew-track-btn-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.12rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
}

.hebrew-track-btn-progress {
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  color: var(--blue-accent);
  white-space: nowrap;
}

.hebrew-track-btn-sub {
  font-size: 0.82rem;
  line-height: 1.4;
  color: var(--text-muted);
}

.hebrew-progress-box {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
}

.hebrew-progress-info {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--navy-deep);
}

.hebrew-lessons-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.hebrew-lesson-pill {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.48rem 0.88rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.86rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
  cursor: pointer;
  transition: all 0.18s ease;
}

.hebrew-lesson-pill:hover {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.hebrew-lesson-pill.done {
  border-color: #86EFAC;
  background-color: #F0FDF4;
  color: #166534;
}

.hebrew-lesson-pill.active {
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  border-color: var(--navy-deep);
  color: #FFFFFF;
}

.hebrew-lesson-header-card {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.hebrew-lh-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.85rem;
}

.hebrew-lh-meta {
  flex: 1 1 280px;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.hebrew-lesson-kicker {
  font-family: 'Oswald', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--blue-accent);
}

.hebrew-lesson-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.38rem;
  color: var(--navy-deep);
  margin: 0;
  line-height: 1.25;
}

.hebrew-lesson-goal {
  font-size: 0.93rem;
  color: var(--text-muted);
  margin: 0;
  line-height: 1.5;
}

.hebrew-complete-btn {
  background-color: var(--bg-tint);
  border: 1.5px solid var(--blue-accent);
  color: var(--blue-accent);
  border-radius: 10px;
  padding: 0.56rem 1rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.hebrew-complete-btn:hover {
  background-color: var(--blue-accent);
  color: #FFFFFF;
}

.hebrew-complete-btn.completed {
  background-color: #16A34A;
  border-color: #16A34A;
  color: #FFFFFF;
}

.hebrew-lesson-sections,
.hebrew-exercises-wrap,
.hebrew-cheat-wrap {
  display: flex;
  flex-direction: column;
  gap: 1.05rem;
}

.hebrew-subcard {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.hebrew-subcard-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.hebrew-subcard-title,
.hebrew-block-heading {
  font-family: 'Oswald', sans-serif;
  font-size: 1.18rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--navy-deep);
  margin: 0;
}

.hebrew-soft-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.58rem;
  border-radius: 999px;
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.hebrew-rule-item {
  border-top: 1px solid var(--border-subtle);
  padding-top: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.hebrew-rule-item:first-of-type {
  border-top: none;
  padding-top: 0;
}

.hebrew-rule-title {
  font-size: 1rem;
  font-weight: 700;
  color: var(--navy-deep);
  margin: 0;
}

.hebrew-rule-exp {
  margin: 0;
  font-size: 0.94rem;
  line-height: 1.65;
  color: var(--text-main);
}

.hebrew-examples-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 0.65rem;
  margin-top: 0.25rem;
}

.hebrew-mini-example {
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.65rem 0.78rem;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.hebrew-mini-heb {
  font-size: 1.32rem;
  font-weight: 600;
  line-height: 1.75;
  color: var(--navy-deep);
}

.hebrew-mini-tr {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--blue-accent);
}

.hebrew-mini-ru {
  font-size: 0.84rem;
  color: var(--text-muted);
}

.hebrew-dialogue-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.hebrew-dialogue-row {
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--blue-accent);
  border-radius: 10px;
  padding: 0.72rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.24rem;
}

.hebrew-dialogue-speaker {
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--blue-accent);
}

.hebrew-dialogue-heb {
  font-size: 1.34rem;
  font-weight: 600;
  line-height: 1.8;
  color: var(--navy-deep);
}

.hebrew-dialogue-tr {
  font-size: 0.84rem;
  font-style: italic;
  color: var(--text-muted);
}

.hebrew-dialogue-ru {
  font-size: 0.92rem;
  color: var(--text-main);
}

.hebrew-reading-box {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.hebrew-reading-heb {
  background-color: var(--bg-tint);
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
  padding: 1.05rem 1.15rem;
  font-size: 1.48rem;
  font-weight: 500;
  line-height: 2;
  color: var(--navy-deep);
}

.hebrew-reading-ru {
  font-size: 0.96rem;
  line-height: 1.65;
  color: var(--text-muted);
  padding: 0 0.2rem;
}

.hebrew-vocab-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.hebrew-vocab-row {
  display: grid;
  grid-template-columns: 36px minmax(110px, 1.15fr) minmax(110px, 1fr) minmax(140px, 1.6fr) auto;
  align-items: center;
  gap: 0.55rem 0.75rem;
  padding: 0.55rem 0.75rem;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-tint);
}

.hebrew-vocab-num {
  font-family: 'Oswald', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-muted);
  text-align: center;
}

.hebrew-vocab-heb {
  font-size: 1.38rem;
  font-weight: 600;
  line-height: 1.7;
  color: var(--navy-deep);
}

.hebrew-vocab-tr {
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--blue-accent);
}

.hebrew-vocab-ru {
  font-size: 0.9rem;
  color: var(--text-main);
}

.hebrew-vocab-actions {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.hebrew-mini-mark {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-surface);
  color: var(--text-muted);
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.hebrew-mini-mark.know.active {
  background-color: #16A34A;
  border-color: #16A34A;
  color: #FFFFFF;
}

.hebrew-mini-mark.repeat.active {
  background-color: #0284C7;
  border-color: #0284C7;
  color: #FFFFFF;
}

/* Тренажёр карточек слов */
.hebrew-flashcards-shell {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.hebrew-cards-topbar,
.hebrew-flashcard-meta,
.hebrew-flashcard-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.hebrew-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.hebrew-track-vocab-pill {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--navy-deep);
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  border-radius: 999px;
  padding: 0.3rem 0.78rem;
}

.hebrew-flip-card {
  width: 100%;
  min-height: 230px;
  background: linear-gradient(145deg, var(--bg-surface) 0%, var(--bg-tint) 100%);
  border: 2px solid var(--border-subtle);
  border-radius: 16px;
  padding: 1.2rem 1.4rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  text-align: center;
  transition: border-color 0.2s ease, transform 0.18s ease, box-shadow 0.2s ease;
}

.hebrew-flip-card:hover {
  border-color: var(--blue-accent);
  box-shadow: var(--shadow-hover);
}

.hebrew-flip-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  width: 100%;
}

.hebrew-word-state {
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.hebrew-word-state.know {
  background-color: #DCFCE7;
  border-color: #86EFAC;
  color: #166534;
}

.hebrew-word-state.repeat {
  background-color: #E0F2FE;
  border-color: #7DD3FC;
  color: #0369A1;
}

.hebrew-flip-hint {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.hebrew-flip-main {
  margin: auto 0;
  padding: 1rem 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.hebrew-flip-word {
  font-size: clamp(2.1rem, 5vw, 3rem);
  font-weight: 700;
  line-height: 1.55;
  color: var(--navy-deep);
}

.hebrew-flip-back {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.32rem;
  padding-top: 0.65rem;
  border-top: 1px dashed var(--border-subtle);
  width: 100%;
  max-width: 440px;
}

.hebrew-flip-tr {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--blue-accent);
}

.hebrew-flip-ru {
  font-size: 1.18rem;
  font-weight: 600;
  color: var(--navy-deep);
}

.hebrew-rate-group,
.hebrew-nav-group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.hebrew-rate-btn {
  padding: 0.56rem 1.05rem;
  border-radius: 10px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-surface);
  font-family: 'Oswald', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: all 0.18s ease;
}

.hebrew-rate-btn.know {
  border-color: #22C55E;
  color: #15803D;
}

.hebrew-rate-btn.know.active,
.hebrew-rate-btn.know:hover {
  background-color: #16A34A;
  border-color: #16A34A;
  color: #FFFFFF;
}

.hebrew-rate-btn.repeat {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.hebrew-rate-btn.repeat.active,
.hebrew-rate-btn.repeat:hover {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

/* Упражнения */
.hebrew-exercise-card {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.hebrew-exercise-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.hebrew-type-pill {
  font-family: 'Oswald', sans-serif;
  font-size: 0.74rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.16rem 0.55rem;
  border-radius: 6px;
}

.hebrew-type-pill.auto {
  background-color: #E0F2FE;
  color: #0369A1;
}

.hebrew-type-pill.manual {
  background-color: #F1F5F9;
  color: #334155;
}

.hebrew-exercise-prompt {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.65;
  color: var(--navy-deep);
}

.hebrew-exercise-prompt-lead {
  color: inherit;
}

.hebrew-exercise-heb-box {
  padding: 0.85rem 1.05rem;
  border-radius: 10px;
  background-color: var(--bg-tint);
  border: 1.5px solid var(--border-subtle);
  font-size: 1.32rem;
  font-weight: 600;
  line-height: 1.8;
  text-align: right;
  color: var(--navy-deep);
  overflow-wrap: anywhere;
}

.hebrew-blank-slot {
  display: inline-block;
  min-width: 3.4em;
  border-bottom: 2.5px dashed #0284C7;
  background-color: rgba(2, 132, 199, 0.09);
  border-radius: 5px 5px 2px 2px;
  margin: 0 0.28em;
  padding: 0 0.35em;
  line-height: 1.3;
  vertical-align: baseline;
  user-select: none;
}

.hebrew-prompt-list {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
  padding: 0.7rem 0.9rem;
  border-radius: 10px;
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  font-weight: 500;
}

.hebrew-prompt-list-item {
  line-height: 1.65;
}

.hebrew-option-text {
  font-size: 1.24rem;
  font-weight: 600;
  line-height: 1.6;
}

.hebrew-option-mixed {
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.6;
}

.hebrew-written-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.hebrew-written-input {
  width: 100%;
  font-family: 'Noto Sans Hebrew', 'Rubik', 'Arial', sans-serif;
  font-size: 1.24rem;
  line-height: 1.75;
  padding: 0.72rem 0.9rem;
  border-radius: 10px;
  border: 1.5px solid var(--border-subtle);
  background-color: var(--bg-tint);
  color: var(--navy-deep);
  resize: vertical;
}

.hebrew-written-input:focus {
  outline: none;
  border-color: var(--blue-accent);
  box-shadow: 0 0 0 3px rgba(10, 116, 218, 0.15);
}

.hebrew-written-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.hebrew-reveal-box {
  border-radius: 10px;
  padding: 0.78rem 0.95rem;
  font-size: 0.93rem;
  line-height: 1.7;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-tint);
  color: var(--text-main);
}

.hebrew-reveal-box.answer {
  border-left: 3.5px solid var(--blue-accent);
}

.hebrew-reveal-title {
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--blue-accent);
  margin-bottom: 0.35rem;
}

.hebrew-source-ref {
  font-size: 0.82rem;
  color: var(--text-muted);
}

/* Грамматика / Шпаргалка */
.hebrew-cheat-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.hebrew-muted-note,
.hebrew-meta-line {
  font-size: 0.86rem;
  color: var(--text-muted);
  margin: 0.2rem 0 0;
}

.hebrew-cheat-subbar {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.hebrew-grammar-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

.hebrew-grammar-card {
  display: flex;
  flex-direction: column;
  gap: 0.78rem;
}

.hebrew-grammar-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.hebrew-prep-head-main {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
}

.hebrew-prep-word,
.hebrew-binyan-heb {
  font-size: 1.45rem;
  font-weight: 700;
  line-height: 1.65;
  color: var(--navy-deep);
}

.hebrew-transcription-tag {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--blue-accent);
}

.hebrew-binyan-ru,
.hebrew-grammar-meaning {
  font-size: 0.94rem;
  font-weight: 600;
  color: var(--text-main);
}

.hebrew-tenses-list {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
}

.hebrew-tense-row {
  display: grid;
  grid-template-columns: 115px 1fr;
  align-items: baseline;
  gap: 0.65rem;
  padding: 0.42rem 0.65rem;
  border-radius: 8px;
  background-color: var(--bg-tint);
}

.hebrew-tense-label {
  font-family: 'Oswald', sans-serif;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.hebrew-tense-value,
.hebrew-verbs-text {
  font-size: 1.15rem;
  line-height: 1.7;
  color: var(--navy-deep);
}

.hebrew-declension-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 0.45rem;
}

.hebrew-declension-cell {
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 0.4rem 0.55rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem 0.4rem;
  min-width: 0;
}

.hebrew-decl-pronoun {
  font-size: 0.98rem;
  color: var(--text-muted);
}

.hebrew-decl-form {
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--navy-deep);
  min-width: 0;
}

.hebrew-decl-form.hebrew-decl-form-mixed {
  direction: ltr;
  unicode-bidi: isolate;
  font-size: 0.86rem;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
  max-width: 100%;
}

.hebrew-example-box {
  border-left: 3px solid var(--blue-accent);
  background-color: var(--bg-tint);
  border-radius: 8px;
  padding: 0.58rem 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.hebrew-example-heb {
  font-size: 1.22rem;
  font-weight: 600;
  line-height: 1.75;
  color: var(--navy-deep);
}

.hebrew-example-tr {
  font-size: 0.82rem;
  font-style: italic;
  color: var(--blue-accent);
}

.hebrew-example-ru {
  font-size: 0.88rem;
  color: var(--text-main);
}

.hebrew-other-verbs {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding-top: 0.35rem;
  border-top: 1px dashed var(--border-subtle);
}

/* Тёмная тема для курса иврита (без золота/жёлтого) */
[data-theme="dark"] .ato-beta-pill {
  background-color: rgba(56, 189, 248, 0.16);
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .hebrew-hero-card,
[data-theme="dark"] .hebrew-lesson-header-card,
[data-theme="dark"] .hebrew-subcard,
[data-theme="dark"] .hebrew-flashcards-shell,
[data-theme="dark"] .hebrew-exercise-card,
[data-theme="dark"] .hebrew-grammar-card {
  background-color: #0D213A;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .hebrew-track-btn {
  background-color: #102847;
  border-color: #1E3E66;
}

[data-theme="dark"] .hebrew-track-btn.active {
  background: linear-gradient(135deg, #133157 0%, #194275 100%);
  border-color: #38BDF8;
}

[data-theme="dark"] .hebrew-track-btn-progress,
[data-theme="dark"] .hebrew-soft-pill,
[data-theme="dark"] .hebrew-word-state {
  background-color: #132D4E;
  border-color: #29558A;
  color: #93C5FD;
}

[data-theme="dark"] .hebrew-word-state.know {
  background-color: rgba(22, 163, 74, 0.22);
  border-color: #22C55E;
  color: #86EFAC;
}

[data-theme="dark"] .hebrew-word-state.repeat,
[data-theme="dark"] .hebrew-type-pill.auto {
  background-color: rgba(56, 189, 248, 0.18);
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .hebrew-type-pill.manual {
  background-color: #132D4E;
  color: #CBD5E1;
}

[data-theme="dark"] .hebrew-lesson-pill {
  background-color: #102847;
  border-color: #254C7C;
  color: #E8F1FC;
}

[data-theme="dark"] .hebrew-lesson-pill.done {
  background-color: rgba(22, 163, 74, 0.18);
  border-color: #22C55E;
  color: #86EFAC;
}

[data-theme="dark"] .hebrew-lesson-pill.active,
[data-theme="dark"] .hebrew-lesson-pill.done.active {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-flip-card {
  background: linear-gradient(145deg, #0D213A 0%, #132F54 100%);
  border-color: #254C7C;
}

[data-theme="dark"] .hebrew-flip-card:hover {
  border-color: #38BDF8;
}

[data-theme="dark"] .hebrew-written-input,
[data-theme="dark"] .hebrew-vocab-row,
[data-theme="dark"] .hebrew-mini-example,
[data-theme="dark"] .hebrew-dialogue-row,
[data-theme="dark"] .hebrew-reading-heb,
[data-theme="dark"] .hebrew-tense-row,
[data-theme="dark"] .hebrew-declension-cell,
[data-theme="dark"] .hebrew-example-box,
[data-theme="dark"] .hebrew-reveal-box,
[data-theme="dark"] .hebrew-exercise-heb-box,
[data-theme="dark"] .hebrew-prompt-list,
[data-theme="dark"] .hebrew-track-vocab-pill {
  background-color: #102847;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .hebrew-blank-slot {
  border-bottom-color: #38BDF8;
  background-color: rgba(56, 189, 248, 0.14);
}

[data-theme="dark"] .hebrew-mini-mark {
  background-color: #0D213A;
  border-color: #254C7C;
  color: #9CB4D1;
}

[data-theme="dark"] .hebrew-mini-mark.know.active {
  background-color: #16A34A;
  border-color: #22C55E;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-mini-mark.repeat.active {
  background-color: #0284C7;
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-rate-btn {
  background-color: #102847;
}

[data-theme="dark"] .hebrew-rate-btn.know {
  border-color: #22C55E;
  color: #86EFAC;
}

[data-theme="dark"] .hebrew-rate-btn.know.active,
[data-theme="dark"] .hebrew-rate-btn.know:hover {
  background-color: #16A34A;
  border-color: #22C55E;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-rate-btn.repeat {
  border-color: #38BDF8;
  color: #7DD3FC;
}

[data-theme="dark"] .hebrew-rate-btn.repeat.active,
[data-theme="dark"] .hebrew-rate-btn.repeat:hover {
  background-color: #0284C7;
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-complete-btn {
  background-color: #102847;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .hebrew-complete-btn.completed {
  background-color: #16A34A;
  border-color: #22C55E;
  color: #FFFFFF;
}

@media (max-width: 720px) {
  .hebrew-tracks-switch {
    grid-template-columns: 1fr;
  }
  .hebrew-vocab-row {
    grid-template-columns: 28px 1fr auto;
    gap: 0.35rem 0.6rem;
  }
  .hebrew-vocab-heb {
    grid-column: 2;
    font-size: 1.35rem;
  }
  .hebrew-vocab-actions {
    grid-column: 3;
    grid-row: 1;
  }
  .hebrew-vocab-tr,
  .hebrew-vocab-ru {
    grid-column: 2 / -1;
  }
  .hebrew-tense-row {
    grid-template-columns: 1fr;
    gap: 0.2rem;
  }
}

/* ================= КАРТА КУРСА, ФОКУС-УРОКИ, ИНТЕРАКТИВ И ШТОРКА ШПАРГАЛКИ ================= */
.hebrew-map-header,
.hebrew-continue-card,
.hebrew-learner-me-card,
.hebrew-done-card,
.hebrew-word-quiz-card {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 14px;
  box-shadow: var(--shadow-card);
  padding: 1.15rem 1.3rem;
}

.hebrew-map-header {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.hebrew-map-title-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.hebrew-back-link {
  align-self: flex-start;
  background: transparent;
  border: none;
  padding: 0;
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--blue-accent);
  cursor: pointer;
}

.hebrew-back-link:hover {
  text-decoration: underline;
}

.hebrew-track-purpose {
  font-size: 0.84rem;
  line-height: 1.4;
  color: var(--text-muted);
}

.hebrew-continue-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 1.25rem;
  background: linear-gradient(135deg, var(--bg-surface) 0%, var(--bg-tint) 100%);
  border-color: #B6D2F2;
}

.hebrew-continue-info {
  flex: 1 1 260px;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.hebrew-continue-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.28rem;
  color: var(--navy-deep);
  line-height: 1.25;
}

.hebrew-continue-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
}

.hebrew-start-btn {
  padding: 0.62rem 1.2rem;
  font-size: 0.95rem;
}

.hebrew-lesson-roadmap {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.hebrew-roadmap-item {
  width: 100%;
  text-align: left;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 13px;
  padding: 0.9rem 1.1rem;
  display: grid;
  grid-template-columns: 42px 1fr auto;
  align-items: center;
  gap: 0.85rem;
  cursor: pointer;
  transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.hebrew-roadmap-item:hover {
  border-color: var(--blue-accent);
  transform: translateY(-2px);
  box-shadow: var(--shadow-hover);
}

.hebrew-roadmap-item.done {
  border-color: #86EFAC;
}

.hebrew-roadmap-num {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  background-color: var(--bg-tint);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 1.1rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hebrew-roadmap-num.done {
  background-color: #16A34A;
  border-color: #16A34A;
  color: #FFFFFF;
}

.hebrew-roadmap-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
}

.hebrew-roadmap-kicker {
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--blue-accent);
}

.hebrew-roadmap-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1.12rem;
  color: var(--navy-deep);
  line-height: 1.25;
}

.hebrew-roadmap-goal {
  font-size: 0.84rem;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.hebrew-roadmap-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.32rem;
}

.hebrew-roadmap-arrow {
  font-family: 'Oswald', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--blue-accent);
  white-space: nowrap;
}

/* Фокус-режим урока */
.hebrew-focus-topbar {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 12px;
  padding: 0.65rem 0.9rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.hebrew-focus-title {
  font-family: 'Oswald', sans-serif;
  font-size: 1rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--navy-deep);
}

.hebrew-steps-nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.45rem;
}

.hebrew-step-pill {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.48rem 0.45rem;
  font-family: 'Oswald', sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.16s ease;
}

.hebrew-step-pill.passed {
  border-color: #93C5FD;
  color: var(--navy-deep);
}

.hebrew-step-pill.active {
  background: linear-gradient(135deg, var(--navy-deep) 0%, var(--navy-mid) 100%);
  border-color: var(--navy-deep);
  color: #FFFFFF;
}

.hebrew-step-content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.hebrew-reader-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
}

.hebrew-ctrl-pill {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 999px;
  padding: 0.34rem 0.82rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.16s ease;
}

.hebrew-ctrl-pill.active {
  background-color: #E0F2FE;
  border-color: var(--blue-accent);
  color: #0369A1;
}

.hebrew-reader-hint {
  font-size: 0.84rem;
  color: var(--text-muted);
}

.hebrew-dialogue-row.interactive {
  width: 100%;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.hebrew-dialogue-row.interactive:hover {
  border-color: var(--blue-accent);
}

.hebrew-dialogue-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  width: 100%;
}

.hebrew-dialogue-tap-hint {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.hebrew-dialogue-reveal {
  margin-top: 0.35rem;
  padding-top: 0.42rem;
  border-top: 1px dashed var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  width: 100%;
}

.hebrew-tap-word {
  background: transparent;
  border: none;
  border-bottom: 1.5px dashed var(--blue-accent);
  padding: 0 0.08rem;
  margin: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.hebrew-tap-word:hover,
.hebrew-tap-word.active {
  background-color: rgba(10, 116, 218, 0.14);
  color: var(--blue-accent);
}

.hebrew-word-popover {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding: 0.72rem 0.95rem;
  border-radius: 11px;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--blue-accent);
  box-shadow: 0 8px 20px -8px rgba(10, 116, 218, 0.25);
}

.hebrew-word-popover-info {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.45rem 0.6rem;
}

.hebrew-word-popover-heb {
  font-size: 1.38rem;
  font-weight: 700;
  color: var(--navy-deep);
}

.hebrew-word-popover-ru {
  font-size: 0.94rem;
  font-weight: 600;
  color: var(--text-main);
}

.hebrew-reading-ru-box {
  background-color: var(--bg-tint);
  border-left: 3px solid var(--blue-accent);
  border-radius: 10px;
  padding: 0.78rem 0.95rem;
  font-size: 0.94rem;
  line-height: 1.65;
  color: var(--text-main);
}

.hebrew-mini-example.tap-tile {
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease;
}

.hebrew-mini-example.tap-tile:hover {
  border-color: var(--blue-accent);
}

.hebrew-focus-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  padding-top: 0.3rem;
}

.hebrew-focus-footer-right {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
}

/* Мини-квиз слов */
.hebrew-word-quiz-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.hebrew-quiz-word-box {
  text-align: center;
  padding: 1.15rem 1rem;
  border-radius: 12px;
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
}

.hebrew-quiz-next-btn {
  align-self: flex-end;
}

.hebrew-quiz-done-box {
  text-align: center;
  padding: 1.1rem 0.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.65rem;
}

.hebrew-quiz-done-score {
  font-family: 'Oswald', sans-serif;
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--navy-deep);
}

/* Экран завершения урока и Личная карточка ученика */
.hebrew-done-card {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
  padding: 1.8rem 1.4rem;
}

.hebrew-done-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background-color: #16A34A;
  color: #FFFFFF;
  font-size: 1.7rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hebrew-done-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
  width: 100%;
  max-width: 520px;
}

.hebrew-stat-tile {
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 0.68rem 0.6rem;
  text-align: center;
}

.hebrew-stat-val {
  font-family: 'Oswald', sans-serif;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--navy-deep);
}

.hebrew-stat-lbl {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.hebrew-done-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.65rem;
}

.hebrew-top-wrap {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.hebrew-learner-me-card {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.hebrew-xp-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.34rem 0.85rem;
  border-radius: 999px;
  background-color: #E0F2FE;
  border: 1.5px solid var(--blue-accent);
  color: #0369A1;
  font-family: 'Oswald', sans-serif;
  font-size: 0.96rem;
  font-weight: 700;
  white-space: nowrap;
}

.leaderboard-row.hebrew-me-row {
  border-color: var(--blue-accent);
}

/* Шторка / модалка шпаргалки */
.hebrew-grammar-dialog {
  max-width: 820px;
}

.hebrew-grammar-modal-body {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

/* Тёмная тема для нового UX курса (строго без золота/жёлтого) */
[data-theme="dark"] .hebrew-map-header,
[data-theme="dark"] .hebrew-continue-card,
[data-theme="dark"] .hebrew-learner-me-card,
[data-theme="dark"] .hebrew-done-card,
[data-theme="dark"] .hebrew-word-quiz-card,
[data-theme="dark"] .hebrew-focus-topbar,
[data-theme="dark"] .hebrew-roadmap-item,
[data-theme="dark"] .hebrew-word-popover {
  background: #0D213A;
  background-color: #0D213A;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .hebrew-continue-card {
  background: linear-gradient(135deg, #0D213A 0%, #132F54 100%);
  border-color: #29558A;
}

[data-theme="dark"] .hebrew-roadmap-item:hover,
[data-theme="dark"] .hebrew-word-popover {
  border-color: #38BDF8;
}

[data-theme="dark"] .hebrew-roadmap-item.done {
  border-color: #22C55E;
}

[data-theme="dark"] .hebrew-roadmap-num,
[data-theme="dark"] .hebrew-step-pill,
[data-theme="dark"] .hebrew-ctrl-pill,
[data-theme="dark"] .hebrew-quiz-word-box,
[data-theme="dark"] .hebrew-stat-tile,
[data-theme="dark"] .hebrew-reading-ru-box {
  background-color: #102847;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .hebrew-roadmap-num.done {
  background-color: #16A34A;
  border-color: #22C55E;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-step-pill.active {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .hebrew-ctrl-pill.active,
[data-theme="dark"] .hebrew-xp-pill {
  background-color: rgba(56, 189, 248, 0.16);
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .hebrew-tap-word {
  border-bottom-color: #38BDF8;
}

[data-theme="dark"] .hebrew-tap-word:hover,
[data-theme="dark"] .hebrew-tap-word.active {
  background-color: rgba(56, 189, 248, 0.2);
  color: #BAE6FD;
}

@media (max-width: 640px) {
  .hebrew-steps-nav {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hebrew-roadmap-item {
    grid-template-columns: 36px 1fr;
    gap: 0.65rem;
  }
  .hebrew-roadmap-right {
    grid-column: 2;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .hebrew-done-stats {
    grid-template-columns: 1fr;
  }
}

/* ================= КОМПАКТНЫЙ КАТАЛОГ НИГУНИМ (VARIANT 2) ================= */
.nigun-hub-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem 0.85rem;
  margin-bottom: 0.65rem;
  position: relative;
}

.nigun-hub-header .section-segmented-switch {
  margin-bottom: 0;
}

.nigun-hub-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.42rem;
  position: relative;
}

.nigun-r2-pill,
.nigun-r2-info-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.25;
  padding: 0.35rem 0.72rem;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}

.nigun-r2-pill {
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  color: var(--navy-deep);
}

.nigun-r2-pill:hover {
  border-color: var(--blue-accent);
  background-color: var(--bg-tint);
  color: var(--blue-accent);
}

.nigun-r2-pill.active {
  background-color: var(--blue-accent);
  border-color: var(--blue-accent);
  color: #FFFFFF;
  box-shadow: 0 4px 12px -3px rgba(10, 116, 218, 0.35);
}

.nigun-r2-info-btn {
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.nigun-r2-info-btn:hover,
.nigun-r2-info-btn[aria-expanded="true"],
.nigun-r2-info-btn.active {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  background-color: var(--bg-surface);
}

.nigun-r2-popover {
  width: 100%;
  margin: 0 0 0.65rem;
  padding: 0.6rem 0.85rem;
  border-radius: 10px;
  border: 1px solid #B6D2F2;
  background-color: var(--bg-tint);
  color: var(--navy-deep);
  font-size: 0.83rem;
  line-height: 1.42;
}

.nigun-hub-header > .nigun-r2-popover {
  flex: 1 0 100%;
  margin: 0.1rem 0 0;
}

.nigun-hub-status > .nigun-r2-popover {
  position: absolute;
  top: calc(100% + 0.4rem);
  right: 0;
  width: min(380px, calc(100vw - 2rem));
  margin: 0;
  z-index: 60;
  box-shadow: 0 14px 30px -8px rgba(7, 22, 43, 0.24);
}

.nigun-r2-popover[hidden] {
  display: none;
}

.nigun-r2-meta {
  font-size: 0.81rem;
  font-weight: 500;
  color: var(--text-muted);
  white-space: nowrap;
}

.nigun-controls-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.75rem;
  margin-bottom: 0.65rem;
  padding: 0.48rem 0.78rem;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: 11px;
}

.nigun-section-group {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  flex: 1 1 260px;
  min-width: 0;
  max-width: 420px;
}

.nigun-step-btn {
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-page);
  color: var(--navy-deep);
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.nigun-step-btn:hover:not(:disabled) {
  border-color: var(--blue-accent);
  background-color: var(--bg-tint);
  color: var(--blue-accent);
}

.nigun-step-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.nigun-select-group {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.82rem;
  min-width: 0;
}

.nigun-select-label {
  color: var(--text-muted);
  font-weight: 600;
  white-space: nowrap;
}

.nigun-filter-select {
  padding: 0.32rem 0.6rem;
  min-height: 36px;
  height: auto;
  line-height: 1.25;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-page);
  color: var(--navy-deep);
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  max-width: 230px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nigun-filter-select.nigun-section-select {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 100%;
}

.nigun-filter-select:focus {
  outline: none;
  border-color: var(--blue-accent);
}

.nigun-reset-btn {
  margin-left: auto;
  padding: 0.3rem 0.72rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
  border-radius: 8px;
}

.nigun-row-dur {
  font-size: 0.77rem;
  font-weight: 600;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  margin-right: 0.15rem;
  white-space: nowrap;
}

.nigun-pending-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.14rem 0.48rem;
  border-radius: 999px;
  font-size: 0.71rem;
  font-weight: 600;
  background-color: var(--bg-tint);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
  white-space: nowrap;
}

.nigun-row.is-pending-r2 {
  opacity: 0.9;
}

.nigun-row.is-pending-r2 .nigun-row-play {
  background-color: var(--bg-page);
  border-style: dashed;
  border-color: var(--border-subtle);
  color: var(--text-muted);
  font-size: 0.85rem;
}

.nigun-row.is-pending-r2:hover .nigun-row-play {
  border-color: var(--blue-accent);
  color: var(--blue-accent);
  background-color: var(--bg-tint);
}

.nigun-row-secondary {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
}

.nigun-row-more-btn {
  display: none;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-page);
  color: var(--navy-deep);
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.nigun-row-more-btn:hover,
.nigun-row-more-btn[aria-expanded="true"] {
  border-color: var(--blue-accent);
  background-color: var(--bg-tint);
  color: var(--blue-accent);
}

.nigun-row-more-menu {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
}

.nigun-load-more-wrap {
  display: flex;
  justify-content: center;
  margin-top: 0.85rem;
}

.nigun-load-more-btn {
  min-width: 240px;
}

/* Тёмная тема для Нигуним (строго navy / sky-blue, без золота и жёлтого) */
[data-theme="dark"] .nigun-r2-pill {
  background-color: #102847;
  border-color: #254C7C;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-r2-pill:hover {
  background-color: #16365E;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .nigun-r2-pill.active {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .nigun-r2-info-btn {
  background-color: #0D213A;
  border-color: #1E3E66;
  color: #9CB4D1;
}

[data-theme="dark"] .nigun-r2-info-btn:hover,
[data-theme="dark"] .nigun-r2-info-btn[aria-expanded="true"],
[data-theme="dark"] .nigun-r2-info-btn.active {
  background-color: #132D4E;
  border-color: #38BDF8;
  color: #7DD3FC;
}

[data-theme="dark"] .nigun-r2-popover {
  background-color: #102847;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-hub-status > .nigun-r2-popover {
  box-shadow: 0 14px 30px -8px rgba(2, 8, 18, 0.65);
}

[data-theme="dark"] .nigun-r2-meta {
  color: #9CB4D1;
}

[data-theme="dark"] .nigun-col-chip {
  background-color: #0D213A;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-col-chip.is-r2-pending {
  background-color: #09182B;
  border-color: #1E3E66;
  color: #9CB4D1;
}

[data-theme="dark"] .nigun-col-chip:hover {
  background-color: #132D4E;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .nigun-col-chip.active {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .nigun-controls-row {
  background-color: #0D213A;
  border-color: #1E3E66;
}

[data-theme="dark"] .nigun-step-btn {
  background-color: #09182B;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-step-btn:hover:not(:disabled) {
  background-color: #132D4E;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .nigun-row:hover {
  background-color: #132D4E;
  border-color: #38BDF8;
}

[data-theme="dark"] .nigun-row.active-track {
  border-color: #38BDF8;
  background: linear-gradient(90deg, #16365E 0%, #0D213A 100%);
}

[data-theme="dark"] .nigun-row.active-track .nigun-row-title {
  color: #7DD3FC;
}

[data-theme="dark"] .nigun-row-play {
  background-color: #132D4E;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-row:not(.is-pending-r2):hover .nigun-row-play,
[data-theme="dark"] .nigun-row.active-track .nigun-row-play {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .nigun-row.is-pending-r2 .nigun-row-play {
  background-color: #09182B;
  border-color: #1E3E66;
  color: #9CB4D1;
}

[data-theme="dark"] .nigun-row.is-pending-r2:hover .nigun-row-play {
  background-color: #102847;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .nigun-pending-badge {
  background-color: #102847;
  border-color: #1E3E66;
  color: #9CB4D1;
}

[data-theme="dark"] .nigun-row-more-btn {
  background-color: #102847;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-row-more-btn:hover,
[data-theme="dark"] .nigun-row-more-btn[aria-expanded="true"] {
  background-color: #132D4E;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .nigun-row-share.copied {
  background-color: #102847;
  border-color: #38BDF8;
  color: #BAE6FD;
}

[data-theme="dark"] .nigun-filter-select {
  background-color: #09182B;
  border-color: #1E3E66;
  color: #E8F1FC;
}

[data-theme="dark"] .nigun-select-label,
[data-theme="dark"] .nigun-row-dur {
  color: #9CB4D1;
}

@media (max-width: 640px) {
  .nigun-hub-header {
    gap: 0.45rem;
    margin-bottom: 0.55rem;
  }

  .nigun-hub-status {
    width: 100%;
    justify-content: space-between;
  }

  .nigun-hub-status > .nigun-r2-popover {
    left: 0;
    right: 0;
    width: 100%;
  }

  .nigun-r2-pill,
  .nigun-r2-info-btn {
    padding: 0.34rem 0.65rem;
    font-size: 0.78rem;
  }

  .nigun-controls-row {
    gap: 0.4rem;
    padding: 0.5rem 0.62rem;
  }

  .nigun-section-group {
    flex: 1 1 100%;
    max-width: none;
  }

  .nigun-step-btn {
    width: 34px;
    height: 34px;
    flex: 0 0 34px;
  }

  .nigun-select-group {
    flex: 1 1 calc(50% - 0.25rem);
    min-width: 0;
    flex-direction: column;
    align-items: stretch;
    gap: 0.16rem;
  }

  .nigun-select-label {
    font-size: 0.72rem;
  }

  .nigun-filter-select {
    width: 100%;
    max-width: none;
    min-height: 36px;
    height: auto;
  }

  .nigun-reset-btn {
    width: 100%;
    margin-left: 0;
    text-align: center;
  }

  .nigun-list-toolbar {
    padding: 0.46rem 0.65rem;
    gap: 0.45rem;
  }

  .nigun-row-more-btn {
    display: inline-flex;
  }

  .nigun-row-more-menu {
    display: none;
    position: absolute;
    right: 0;
    top: calc(100% + 0.35rem);
    z-index: 90;
    background-color: var(--bg-surface);
    border: 1.5px solid var(--border-subtle);
    border-radius: 10px;
    padding: 0.38rem;
    box-shadow: 0 14px 30px -8px rgba(7, 22, 43, 0.25);
    gap: 0.35rem;
    align-items: center;
    flex-wrap: nowrap;
  }

  .nigun-row-more-menu.open {
    display: flex;
  }

  [data-theme="dark"] .nigun-row-more-menu {
    background-color: #0D213A;
    border-color: #1E3E66;
    box-shadow: 0 14px 30px -8px rgba(2, 8, 18, 0.65);
  }

  .nigun-row-more-menu .nigun-icon-action,
  .nigun-row-more-menu .nigun-row-share,
  .nigun-row-more-menu .nigun-row-dl,
  .nigun-row-more-menu .nigun-row-article {
    min-height: 36px;
    min-width: 36px;
  }

  .nigun-row-bookmark,
  .nigun-row-actions > .nigun-icon-action {
    width: 36px;
    height: 36px;
  }
}

@media (max-width: 420px) {
  .nigun-row-dur {
    display: none;
  }
}

/* ================= ВИТРИНА «СВЕЖИЕ МАТЕРИАЛЫ» (СИММЕТРИЧНАЯ 2×2 СЕТКА) ================= */
.fresh-showcase-section {
  margin-bottom: 1.75rem;
}

.fresh-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}

.fresh-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}

.fresh-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.72rem;
  padding: 1rem 1.15rem;
  border-radius: 14px;
  background-color: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  box-shadow: var(--shadow-card);
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
  animation: fadeSlideUp 0.38s ease-out both;
}

.fresh-card.is-clickable {
  cursor: pointer;
}

.fresh-card:hover {
  transform: translateY(-2px);
  border-color: #93B9E6;
  box-shadow: 0 12px 24px -12px rgba(7, 22, 43, 0.2);
}

.fresh-card.is-latest {
  background: linear-gradient(160deg, #FFFFFF 0%, #F1F7FE 100%);
  border-color: #9FC5EE;
}

.fresh-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem 0.65rem;
}

.fresh-card-badges {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.fresh-new-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.58rem;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  color: #FFFFFF;
  font-family: 'Oswald', sans-serif;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.fresh-num-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.7rem;
  height: 1.45rem;
  padding: 0 0.4rem;
  border-radius: 7px;
  font-family: 'Oswald', sans-serif;
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--blue-accent);
  background-color: #EBF4FE;
  border: 1px solid #C6DDF7;
}

.fresh-rubric-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-muted);
}

.fresh-author-pill {
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-tint);
  color: var(--navy-mid);
  font-family: inherit;
  font-size: 0.76rem;
  font-weight: 600;
  padding: 0.18rem 0.58rem;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.fresh-author-pill:hover {
  background-color: #E3F0FC;
  border-color: var(--blue-accent);
  color: var(--blue-accent);
}

.fresh-card-body {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.fresh-card-title {
  font-family: 'Inter', sans-serif;
  font-size: 1.06rem;
  font-weight: 700;
  line-height: 1.38;
  color: var(--navy-deep);
  margin: 0;
}

.fresh-card-desc {
  font-size: 0.86rem;
  line-height: 1.48;
  color: var(--text-muted);
  margin: 0;
}

.fresh-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--border-subtle);
}

.fresh-read-pill {
  border: 1px solid #BBD5F2;
  background-color: #F0F6FE;
  color: var(--navy-deep);
  font-family: 'Oswald', sans-serif;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  padding: 0.42rem 0.85rem;
  border-radius: 9px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.fresh-read-pill:hover,
.fresh-read-pill.primary {
  background: linear-gradient(135deg, var(--blue-accent) 0%, var(--blue-bright) 100%);
  border-color: var(--blue-accent);
  color: #FFFFFF;
}

.fresh-read-pill.primary:hover {
  filter: brightness(1.06);
}

.fresh-stub-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-muted);
}

/* Тёмная тема для витрины «Свежие материалы» (строго без золота/жёлтого) */
[data-theme="dark"] .fresh-card {
  background-color: #0D213A;
  border-color: #1E3E66;
}

[data-theme="dark"] .fresh-card.is-latest {
  background: linear-gradient(160deg, #102A4C 0%, #0B1D34 100%);
  border-color: #2B62A3;
}

[data-theme="dark"] .fresh-card:hover {
  border-color: #38BDF8;
  box-shadow: 0 12px 26px -12px rgba(2, 8, 18, 0.7);
}

[data-theme="dark"] .fresh-num-badge {
  background-color: #133157;
  border-color: #29558A;
  color: #7DD3FC;
}

[data-theme="dark"] .fresh-rubric-label {
  color: #9CB4D1;
}

[data-theme="dark"] .fresh-author-pill {
  background-color: #102B4D;
  border-color: #26558A;
  color: #CBE3FC;
}

[data-theme="dark"] .fresh-author-pill:hover {
  background-color: #163963;
  border-color: #38BDF8;
  color: #FFFFFF;
}

[data-theme="dark"] .fresh-card-title {
  color: #F0F6FF;
}

[data-theme="dark"] .fresh-card-desc {
  color: #B4CBE3;
}

[data-theme="dark"] .fresh-card-footer {
  border-top-color: #1A365A;
}

[data-theme="dark"] .fresh-read-pill {
  background-color: #133157;
  border-color: #29558A;
  color: #BAE6FD;
}

[data-theme="dark"] .fresh-read-pill:hover,
[data-theme="dark"] .fresh-read-pill.primary {
  background: linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%);
  border-color: #38BDF8;
  color: #FFFFFF;
}

@media (max-width: 719px) {
  .fresh-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }

  .fresh-card {
    padding: 0.92rem 1rem;
  }
}

```
