// ================= КУРС ИВРИТА (BETA) — КАРТА КУРСА, ФОКУС-УРОКИ И ШПАРГАЛКА =================
(function () {
  const STORAGE_KEY = "ato_hebrew_course_v1";
  const HEBREW_CHAR_RE = /[\u0590-\u05FF]/;
  const HEBREW_NIQQUD_RE = /[\u0591-\u05C7]/g;
  const HEBREW_QUOTE_RE = /«([^«»]*[\u0590-\u05FF][^«»]*)»/g;
  const HEBREW_SEGMENT_RE = /(?:_{2,}\s+)?[\u0590-\u05FF](?:[\u0590-\u05FF\s"'״׳־.?!:;–—]|\s*_{2,}\s*|,\s+(?=[\u0590-\u05FF]+\s+[\u0590-\u05FF]))*(?:\s+_{2,})?(?:[?!]+|\.)?/g;

  const TRACK_PRESENTATION = {
    conversational: {
      badge: "Для жизни и общения",
      shortBook: "«Живой иврит»",
      unitLabel: "ур.",
    },
    study: {
      badge: "Раши, Тания и тексты",
      shortBook: "«Тиферет а-Тмимим»",
      unitLabel: "дн.",
    },
  };

  const LEARNER_LEVELS = [
    { minXp: 0, title: "Новичок" },
    { minXp: 100, title: "Читатель" },
    { minXp: 250, title: "Талмид" },
    { minXp: 450, title: "Знаток" },
    { minXp: 700, title: "Мастер иврита" },
  ];

  // Неперсистентное состояние текущей сессии (раскрытые реплики, подсказка слова, мини-квиз)
  const sessionUi = {
    revealedDialogueLines: {},
    revealedReadingText: {},
    activeReadingWord: null,
    wordQuiz: null, // { lessonId, trackId, questions: [...], index, score, selectedIndex, finished }
    modalBound: false,
    lastArea: null,
  };

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function stripNiqqud(text) {
    return String(text || "").replace(HEBREW_NIQQUD_RE, "");
  }

  function formatHebrew(text, showNiqqud) {
    const raw = String(text || "");
    return showNiqqud ? raw : stripNiqqud(raw);
  }

  function normalizeHebrewLookup(token) {
    return stripNiqqud(token)
      .replace(/[^\u05D0-\u05EA]/g, "")
      .trim();
  }

  function getDefaultState() {
    return {
      activeTrack: "conversational",
      viewMode: "map", // "map" | "lesson" | "repeat"
      mapTab: "lessons", // "lessons" | "leaderboard" | "achievements"
      lessonByTrack: { conversational: "", study: "" },
      lessonStepById: {}, // { [lessonId]: 0..4 }
      wordMode: "cards", // "cards" | "quiz" | "list"
      showNiqqud: true,
      showAllTranslations: false,
      usedNoNiqqud: false,
      grammarTab: "binyanim",
      prepGroup: "ALL",
      completedLessons: {},
      vocabStatus: {},
      cardIndexByKey: {},
      cardOrderByKey: {},
      cardFlipped: false,
      selectedExIndexByLesson: {},
      choiceAnswers: {},
      writtenNotes: {},
      writtenRevealed: {},
      wordQuizRounds: 0,
      perfectWordQuizzes: 0,
    };
  }

  function getState() {
    const def = getDefaultState();
    const saved = readStorage(STORAGE_KEY, null);
    if (!saved || typeof saved !== "object") return def;
    return {
      activeTrack: saved.activeTrack === "study" ? "study" : "conversational",
      viewMode: saved.viewMode === "lesson" || saved.viewMode === "repeat" ? saved.viewMode : "map",
      mapTab: ["lessons", "leaderboard", "achievements"].includes(saved.mapTab) ? saved.mapTab : "lessons",
      lessonByTrack: { ...def.lessonByTrack, ...(saved.lessonByTrack || {}) },
      lessonStepById: saved.lessonStepById && typeof saved.lessonStepById === "object" ? saved.lessonStepById : {},
      wordMode: ["cards", "quiz", "list"].includes(saved.wordMode) ? saved.wordMode : "cards",
      showNiqqud: typeof saved.showNiqqud === "boolean" ? saved.showNiqqud : true,
      showAllTranslations: Boolean(saved.showAllTranslations),
      usedNoNiqqud: Boolean(saved.usedNoNiqqud),
      grammarTab: saved.grammarTab === "prepositions" ? "prepositions" : "binyanim",
      prepGroup: typeof saved.prepGroup === "string" && saved.prepGroup ? saved.prepGroup : "ALL",
      completedLessons: saved.completedLessons && typeof saved.completedLessons === "object" ? saved.completedLessons : {},
      vocabStatus: saved.vocabStatus && typeof saved.vocabStatus === "object" ? saved.vocabStatus : {},
      cardIndexByKey: saved.cardIndexByKey && typeof saved.cardIndexByKey === "object" ? saved.cardIndexByKey : {},
      cardOrderByKey: saved.cardOrderByKey && typeof saved.cardOrderByKey === "object" ? saved.cardOrderByKey : {},
      cardFlipped: Boolean(saved.cardFlipped),
      selectedExIndexByLesson: saved.selectedExIndexByLesson && typeof saved.selectedExIndexByLesson === "object" ? saved.selectedExIndexByLesson : {},
      choiceAnswers: saved.choiceAnswers && typeof saved.choiceAnswers === "object" ? saved.choiceAnswers : {},
      writtenNotes: saved.writtenNotes && typeof saved.writtenNotes === "object" ? saved.writtenNotes : {},
      writtenRevealed: saved.writtenRevealed && typeof saved.writtenRevealed === "object" ? saved.writtenRevealed : {},
      wordQuizRounds: Math.max(0, Number(saved.wordQuizRounds || 0) || 0),
      perfectWordQuizzes: Math.max(0, Number(saved.perfectWordQuizzes || 0) || 0),
    };
  }

  function saveState(nextState) {
    writeStorage(STORAGE_KEY, nextState);
    if (typeof window.evaluateAchievements === "function") {
      window.evaluateAchievements(true);
    }
    return nextState;
  }

  function notifyToast(msg) {
    if (typeof window.showAtoToast === "function") {
      window.showAtoToast(msg);
    }
  }

  function getWordKey(trackId, word) {
    return `${trackId}:${String(word?.hebrew || "").trim()}::${String(word?.ru || "").trim()}`;
  }

  function getTrackUniqueVocab(track) {
    const seen = new Set();
    const list = [];
    (track?.lessons || []).forEach((lesson) => {
      (lesson.vocabulary || []).forEach((word) => {
        const key = getWordKey(track.id, word);
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ ...word, _key: key, _lessonId: lesson.id, _lessonNumber: lesson.number, _lessonTitle: lesson.title });
        }
      });
    });
    return list;
  }

  function getTrackStats(track, state) {
    const lessons = track?.lessons || [];
    const lessonsDone = lessons.filter((l) => Boolean(state.completedLessons[l.id])).length;
    const uniqueWords = getTrackUniqueVocab(track);
    let knowCount = 0;
    let repeatCount = 0;
    uniqueWords.forEach((w) => {
      const st = state.vocabStatus[w._key];
      if (st === "know") knowCount += 1;
      else if (st === "repeat") repeatCount += 1;
    });
    return {
      lessonsTotal: lessons.length,
      lessonsDone,
      vocabTotal: uniqueWords.length,
      knowCount,
      repeatCount,
      uniqueWords,
    };
  }

  function getLessonVocabKnownCount(trackId, lesson, state) {
    return (lesson?.vocabulary || []).filter((w) => state.vocabStatus[getWordKey(trackId, w)] === "know").length;
  }

  function computeHebrewMetrics(stateInput, courseDataInput) {
    const state = stateInput || getState();
    const data = courseDataInput || (typeof window !== "undefined" ? window.HEBREW_COURSE_DATA : null);
    const tracks = data?.tracks || {};
    const trackList = ["conversational", "study"].map((id) => tracks[id]).filter(Boolean);

    let totalLessons = 0;
    let completedLessons = 0;
    let anyTrackCompleted = false;
    let knownWords = 0;
    let repeatWords = 0;
    let totalWords = 0;
    let correctChoiceCount = 0;

    trackList.forEach((track) => {
      const st = getTrackStats(track, state);
      totalLessons += st.lessonsTotal;
      completedLessons += st.lessonsDone;
      if (st.lessonsTotal > 0 && st.lessonsDone >= st.lessonsTotal) {
        anyTrackCompleted = true;
      }
      knownWords += st.knowCount;
      repeatWords += st.repeatCount;
      totalWords += st.vocabTotal;

      (track.lessons || []).forEach((lesson) => {
        (lesson.exercises || []).forEach((ex) => {
          if (ex.autoCheck === true && ex.type === "choice") {
            const options = Array.isArray(ex.options) ? ex.options : [];
            const correctIdx = typeof ex.correctIndex === "number"
              ? ex.correctIndex
              : options.indexOf(ex.correctAnswer);
            if (Object.prototype.hasOwnProperty.call(state.choiceAnswers, ex.id) && Number(state.choiceAnswers[ex.id]) === correctIdx) {
              correctChoiceCount += 1;
            }
          }
        });
      });
    });

    const xp =
      completedLessons * 50 +
      knownWords * 5 +
      correctChoiceCount * 15 +
      state.wordQuizRounds * 25;

    let currentLevel = LEARNER_LEVELS[0];
    let nextLevel = null;
    for (let i = 0; i < LEARNER_LEVELS.length; i++) {
      if (xp >= LEARNER_LEVELS[i].minXp) {
        currentLevel = LEARNER_LEVELS[i];
        nextLevel = LEARNER_LEVELS[i + 1] || null;
      }
    }

    return {
      totalLessons,
      completedLessons,
      anyTrackCompleted,
      knownWords,
      repeatWords,
      totalWords,
      correctChoiceCount,
      wordQuizRounds: state.wordQuizRounds,
      perfectWordQuizzes: state.perfectWordQuizzes,
      usedNoNiqqud: state.usedNoNiqqud,
      xp,
      levelTitle: currentLevel.title,
      levelMinXp: currentLevel.minXp,
      nextLevel,
    };
  }

  function appendHebrewWithBlanks(container, text, showNiqqud = true) {
    const raw = formatHebrew(text, showNiqqud);
    if (!/_{2,}/.test(raw)) {
      container.textContent = raw;
      return;
    }
    raw.split(/(_{2,})/).forEach((part) => {
      if (!part) return;
      if (/^_{2,}$/.test(part)) {
        const blank = document.createElement("span");
        blank.className = "hebrew-blank-slot";
        blank.dir = "rtl";
        blank.setAttribute("aria-label", "пропуск");
        blank.textContent = "\u200F\u00A0";
        container.appendChild(blank);
      } else {
        container.appendChild(document.createTextNode(part));
      }
    });
  }

  function createHebrewEl(tagName, className, text, showNiqqud) {
    const el = document.createElement(tagName);
    if (className) el.className = className;
    el.dir = "rtl";
    el.lang = "he";
    appendHebrewWithBlanks(el, text, showNiqqud);
    return el;
  }

  function parseExercisePrompt(rawPrompt) {
    const s = String(rawPrompt || "").trim();
    const hasCyr = /[а-яА-ЯёЁ]/;
    let m = /^(.*?):\s*«([^«»]+)»([.?]?)$/.exec(s);
    if (m && HEBREW_CHAR_RE.test(m[2]) && !hasCyr.test(m[2]) && (/\s/.test(m[2]) || /_{2,}/.test(m[2]))) {
      return { kind: "box", lead: `${m[1]}:`, box: m[2].trim() };
    }
    m = /^(.*?):\s*([^:«»]*[\u0590-\u05FF][^:«»]*_{2,}[^:«»]*)$/.exec(s);
    if (m && !hasCyr.test(m[2])) {
      return { kind: "box", lead: `${m[1]}:`, box: m[2].trim() };
    }
    m = /^(.*?\s+в предложении)\s+«([^«»]*[\u0590-\u05FF][^«»]*)»([?]?)$/.exec(s);
    if (m && !hasCyr.test(m[2])) {
      return { kind: "box", lead: m[1] + (m[3] || ":"), box: m[2].trim() };
    }
    m = /^(.*?):\s+(1\)\s+.*)$/.exec(s);
    if (m) {
      return { kind: "list", lead: `${m[1]}:`, items: m[2].split(/\s+(?=\d+\)\s+)/) };
    }
    return { kind: "plain", lead: s };
  }

  function renderExercisePrompt(container, rawPrompt, showNiqqud = true) {
    const parsed = parseExercisePrompt(rawPrompt);
    if (parsed.kind === "plain") {
      appendBidiText(container, parsed.lead, showNiqqud);
      return;
    }
    const leadEl = document.createElement("div");
    leadEl.className = "hebrew-exercise-prompt-lead";
    appendBidiText(leadEl, parsed.lead, showNiqqud);
    container.appendChild(leadEl);
    if (parsed.kind === "box") {
      container.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-exercise-heb-box", parsed.box, showNiqqud));
      return;
    }
    if (parsed.kind === "list") {
      const listEl = document.createElement("div");
      listEl.className = "hebrew-prompt-list";
      parsed.items.forEach((item) => {
        const row = document.createElement("div");
        row.className = "hebrew-prompt-list-item";
        appendBidiText(row, item, showNiqqud);
        listEl.appendChild(row);
      });
      container.appendChild(listEl);
    }
  }

  function appendBidiLine(container, line, showNiqqud = true) {
    const pushRaw = (segment) => {
      let hl = 0;
      HEBREW_SEGMENT_RE.lastIndex = 0;
      let hm;
      while ((hm = HEBREW_SEGMENT_RE.exec(segment)) !== null) {
        let txt = hm[0];
        let end = hm.index + txt.length;
        const trMatch = /(\s+|[.,:;?!]+)$/.exec(txt);
        if (trMatch) {
          const suf = trMatch[1];
          const core = txt.slice(0, txt.length - suf.length);
          const isMulti = /\s|_/.test(core);
          if (!(isMulti && /^[?!.]+$/.test(suf))) {
            txt = core;
            end = hm.index + core.length;
          }
        }
        if (hm.index > hl) {
          container.appendChild(document.createTextNode(segment.slice(hl, hm.index)));
        }
        container.appendChild(createHebrewEl("bdi", "hebrew-inline-rtl", txt, showNiqqud));
        hl = end;
        HEBREW_SEGMENT_RE.lastIndex = end;
      }
      if (hl < segment.length) {
        container.appendChild(document.createTextNode(segment.slice(hl)));
      }
    };

    let ql = 0;
    HEBREW_QUOTE_RE.lastIndex = 0;
    let qm;
    while ((qm = HEBREW_QUOTE_RE.exec(line)) !== null) {
      if (!/[а-яА-ЯёЁ]/.test(qm[1])) {
        if (qm.index > ql) pushRaw(line.slice(ql, qm.index));
        container.appendChild(document.createTextNode("«"));
        container.appendChild(createHebrewEl("bdi", "hebrew-inline-rtl", qm[1], showNiqqud));
        container.appendChild(document.createTextNode("»"));
        ql = qm.index + qm[0].length;
      }
    }
    if (ql < line.length) pushRaw(line.slice(ql));
  }

  function appendBidiText(container, text, showNiqqud = true) {
    const lines = String(text || "").split(/\r?\n/);
    lines.forEach((line, lineIdx) => {
      if (lineIdx > 0) container.appendChild(document.createElement("br"));
      appendBidiLine(container, line, showNiqqud);
    });
  }

  function buildNiqqudToggleBtn(state, onAfterToggle) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = state.showNiqqud ? "hebrew-ctrl-pill active" : "hebrew-ctrl-pill";
    btn.setAttribute("aria-pressed", state.showNiqqud ? "true" : "false");
    btn.textContent = state.showNiqqud ? "Огласовки: Вкл" : "Огласовки: Выкл";
    btn.title = "Скрыть или показать огласовки (никуд) для тренировки беглого чтения";
    btn.onclick = () => {
      state.showNiqqud = !state.showNiqqud;
      if (!state.showNiqqud) {
        state.usedNoNiqqud = true;
      }
      saveState(state);
      if (onAfterToggle) onAfterToggle();
    };
    return btn;
  }

  // ================= ШПАРГАЛКА-ШТОРКА (#hebrewGrammarModal) =================
  function bindGrammarModalOnce() {
    if (sessionUi.modalBound) return;
    const modal = document.getElementById("hebrewGrammarModal");
    if (!modal) return;
    sessionUi.modalBound = true;
    const closeBtn = document.getElementById("hebrewGrammarCloseBtn");
    if (closeBtn) closeBtn.addEventListener("click", closeHebrewGrammarModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeHebrewGrammarModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("open")) {
        closeHebrewGrammarModal();
      }
    });
  }

  function renderGrammarDrawerContent() {
    const bodyEl = document.getElementById("hebrewGrammarModalBody");
    const courseData = typeof window !== "undefined" ? window.HEBREW_COURSE_DATA : null;
    if (!bodyEl) return;
    bodyEl.innerHTML = "";

    const cheat = courseData?.grammarCheatSheet;
    if (!cheat) {
      bodyEl.innerHTML = '<div class="status-box">Справочник грамматики недоступен.</div>';
      return;
    }

    const state = getState();
    const rerenderDrawer = () => {
      renderGrammarDrawerContent();
      if (sessionUi.lastArea && document.getElementById("contentArea")) {
        renderHebrewCourseSection(sessionUi.lastArea);
      }
    };

    const topControls = document.createElement("div");
    topControls.className = "hebrew-cheat-head";

    const tabs = document.createElement("div");
    tabs.className = "section-segmented-switch";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Разделы грамматики");
    [
      { id: "binyanim", label: "Биньяны" },
      { id: "prepositions", label: "Предлоги" },
    ].forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = state.grammarTab === tab.id ? "seg-switch-btn active" : "seg-switch-btn";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", state.grammarTab === tab.id ? "true" : "false");
      btn.textContent = tab.label;
      btn.onclick = () => {
        state.grammarTab = tab.id;
        saveState(state);
        renderGrammarDrawerContent();
      };
      tabs.appendChild(btn);
    });

    topControls.append(tabs, buildNiqqudToggleBtn(state, rerenderDrawer));
    bodyEl.appendChild(topControls);

    if (cheat.sourceNote) {
      const note = document.createElement("p");
      note.className = "hebrew-muted-note";
      note.textContent = cheat.sourceNote;
      bodyEl.appendChild(note);
    }

    if (state.grammarTab === "prepositions") {
      const prepData = cheat.prepositions || {};
      const items = Array.isArray(prepData.items) ? prepData.items : [];
      const groups = [...new Set(items.map((i) => i.group).filter(Boolean))];

      const meta = document.createElement("div");
      meta.className = "hebrew-meta-line";
      meta.textContent = [prepData.title, prepData.targetBookPages].filter(Boolean).join(" • ");
      bodyEl.appendChild(meta);

      const groupRow = document.createElement("div");
      groupRow.className = "hebrew-chip-row";
      const allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className = state.prepGroup === "ALL" ? "sub-btn active" : "sub-btn";
      allBtn.textContent = `Все (${items.length})`;
      allBtn.onclick = () => {
        state.prepGroup = "ALL";
        saveState(state);
        renderGrammarDrawerContent();
      };
      groupRow.appendChild(allBtn);

      groups.forEach((g) => {
        const cnt = items.filter((i) => i.group === g).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = state.prepGroup === g ? "sub-btn active" : "sub-btn";
        btn.textContent = `${g} (${cnt})`;
        btn.onclick = () => {
          state.prepGroup = g;
          saveState(state);
          renderGrammarDrawerContent();
        };
        groupRow.appendChild(btn);
      });
      bodyEl.appendChild(groupRow);

      const visible = state.prepGroup === "ALL" ? items : items.filter((i) => i.group === state.prepGroup);
      const grid = document.createElement("div");
      grid.className = "hebrew-grammar-grid";

      visible.forEach((prep) => {
        const card = document.createElement("article");
        card.className = "hebrew-grammar-card";

        const top = document.createElement("div");
        top.className = "hebrew-grammar-card-top";
        const headMain = document.createElement("div");
        headMain.className = "hebrew-prep-head-main";
        headMain.appendChild(createHebrewEl("span", "hebrew-rtl hebrew-prep-word", prep.hebrew, state.showNiqqud));
        const tr = document.createElement("span");
        tr.className = "hebrew-transcription-tag";
        tr.textContent = `[${prep.transcription || ""}]`;
        headMain.appendChild(tr);

        const badge = document.createElement("span");
        badge.className = "hebrew-soft-pill";
        badge.textContent = prep.group || "";
        top.append(headMain, badge);

        const meaning = document.createElement("div");
        meaning.className = "hebrew-grammar-meaning";
        appendBidiText(meaning, prep.ru || "", state.showNiqqud);
        card.append(top, meaning);

        if (prep.declension && typeof prep.declension === "object") {
          const declGrid = document.createElement("div");
          declGrid.className = "hebrew-declension-grid";
          Object.entries(prep.declension).forEach(([pronoun, form]) => {
            const cell = document.createElement("div");
            cell.className = "hebrew-declension-cell";
            const formEl = /[а-яА-ЯёЁ]/.test(String(form || ""))
              ? (() => {
                  const sp = document.createElement("span");
                  sp.className = "hebrew-decl-form hebrew-decl-form-mixed";
                  appendBidiText(sp, form, state.showNiqqud);
                  return sp;
                })()
              : createHebrewEl("span", "hebrew-rtl hebrew-decl-form", form, state.showNiqqud);
            cell.append(
              createHebrewEl("span", "hebrew-rtl hebrew-decl-pronoun", pronoun, state.showNiqqud),
              formEl
            );
            declGrid.appendChild(cell);
          });
          card.appendChild(declGrid);
        }

        if (prep.example) {
          const exBox = document.createElement("div");
          exBox.className = "hebrew-example-box";
          exBox.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-example-heb", prep.example.hebrew, state.showNiqqud));
          const exTr = document.createElement("div");
          exTr.className = "hebrew-example-tr";
          exTr.textContent = prep.example.transcription || "";
          const exRu = document.createElement("div");
          exRu.className = "hebrew-example-ru";
          exRu.textContent = prep.example.ru || "";
          exBox.append(exTr, exRu);
          card.appendChild(exBox);
        }

        grid.appendChild(card);
      });
      bodyEl.appendChild(grid);
    } else {
      const binData = cheat.binyanim || {};
      const items = Array.isArray(binData.items) ? binData.items : [];

      const meta = document.createElement("div");
      meta.className = "hebrew-meta-line";
      meta.textContent = [binData.title, binData.targetBookPages].filter(Boolean).join(" • ");
      bodyEl.appendChild(meta);

      const grid = document.createElement("div");
      grid.className = "hebrew-grammar-grid";

      items.forEach((b) => {
        const card = document.createElement("article");
        card.className = "hebrew-grammar-card";

        const head = document.createElement("div");
        head.className = "hebrew-binyan-head";
        head.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-binyan-heb", b.nameHebrew, state.showNiqqud));
        const ru = document.createElement("div");
        ru.className = "hebrew-binyan-ru";
        ru.textContent = b.nameRu || "";
        head.appendChild(ru);
        card.appendChild(head);

        const tenses = document.createElement("div");
        tenses.className = "hebrew-tenses-list";
        [
          { label: "Инфинитив", value: b.patternInfinitive },
          { label: "Настоящее", value: b.patternPresent },
          { label: "Прошедшее", value: b.patternPast },
          { label: "Будущее", value: b.patternFuture },
        ].forEach((rowInfo) => {
          if (!rowInfo.value) return;
          const row = document.createElement("div");
          row.className = "hebrew-tense-row";
          const lbl = document.createElement("span");
          lbl.className = "hebrew-tense-label";
          lbl.textContent = rowInfo.label;
          const val = createHebrewEl("div", "hebrew-rtl hebrew-tense-value", rowInfo.value, state.showNiqqud);
          row.append(lbl, val);
          tenses.appendChild(row);
        });
        card.appendChild(tenses);

        if (b.example) {
          const exBox = document.createElement("div");
          exBox.className = "hebrew-example-box";
          exBox.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-example-heb", b.example.hebrew, state.showNiqqud));
          const exTr = document.createElement("div");
          exTr.className = "hebrew-example-tr";
          exTr.textContent = b.example.transcription || "";
          const exRu = document.createElement("div");
          exRu.className = "hebrew-example-ru";
          exRu.textContent = b.example.ru || "";
          exBox.append(exTr, exRu);
          card.appendChild(exBox);
        }

        if (b.otherVerbs) {
          const verbs = document.createElement("div");
          verbs.className = "hebrew-other-verbs";
          const lbl = document.createElement("span");
          lbl.className = "hebrew-tense-label";
          lbl.textContent = "Глаголы этой модели:";
          verbs.append(lbl, createHebrewEl("div", "hebrew-rtl hebrew-verbs-text", b.otherVerbs, state.showNiqqud));
          card.appendChild(verbs);
        }

        grid.appendChild(card);
      });
      bodyEl.appendChild(grid);
    }
  }

  function openHebrewGrammarModal(initialTab) {
    bindGrammarModalOnce();
    const modal = document.getElementById("hebrewGrammarModal");
    if (!modal) return;
    if (initialTab === "binyanim" || initialTab === "prepositions") {
      const state = getState();
      state.grammarTab = initialTab;
      saveState(state);
    }
    renderGrammarDrawerContent();
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeHebrewGrammarModal() {
    const modal = document.getElementById("hebrewGrammarModal");
    if (!modal) return;
    modal.classList.remove("open");
    document.body.style.overflow = "";
  }

  // ================= КАРТОЧКИ СЛОВ И МИНИ-КВИЗ =================
  function renderFlashcardDeckWidget(container, { track, words, deckKey, state, rerender }) {
    const trackStats = getTrackStats(track, state);
    let deck = [...words];
    const orderKeys = Array.isArray(state.cardOrderByKey[deckKey]) ? state.cardOrderByKey[deckKey] : null;
    if (orderKeys && orderKeys.length) {
      const rank = new Map(orderKeys.map((k, i) => [k, i]));
      deck.sort((a, b) => (rank.has(a._key) ? rank.get(a._key) : 99999) - (rank.has(b._key) ? rank.get(b._key) : 99999));
    }

    const panel = document.createElement("div");
    panel.className = "hebrew-flashcards-shell";

    const topMeta = document.createElement("div");
    topMeta.className = "hebrew-flashcard-meta";

    const statPill = document.createElement("span");
    statPill.className = "hebrew-track-vocab-pill";
    statPill.textContent = `По треку знаю: ${trackStats.knowCount} / ${trackStats.vocabTotal} · повторить: ${trackStats.repeatCount}`;

    const rightBtns = document.createElement("div");
    rightBtns.className = "hebrew-chip-row";

    const shuffleBtn = document.createElement("button");
    shuffleBtn.type = "button";
    shuffleBtn.className = "quote-btn";
    shuffleBtn.textContent = orderKeys ? "↺ По порядку" : "🔀 Перемешать";
    shuffleBtn.onclick = () => {
      if (state.cardOrderByKey[deckKey]) {
        delete state.cardOrderByKey[deckKey];
      } else {
        const keys = deck.map((w) => w._key);
        for (let i = keys.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [keys[i], keys[j]] = [keys[j], keys[i]];
        }
        state.cardOrderByKey[deckKey] = keys;
      }
      state.cardIndexByKey[deckKey] = 0;
      state.cardFlipped = false;
      saveState(state);
      rerender();
    };

    rightBtns.append(shuffleBtn);
    topMeta.append(statPill, rightBtns);
    panel.appendChild(topMeta);

    if (!deck.length) {
      const empty = document.createElement("div");
      empty.className = "quiz-empty-state";
      empty.textContent = "Нет слов в этом списке. Отмечайте трудные слова кнопкой «Повторить».";
      panel.appendChild(empty);
      container.appendChild(panel);
      return;
    }

    let idx = Number(state.cardIndexByKey[deckKey] || 0);
    if (idx < 0 || idx >= deck.length) idx = 0;
    state.cardIndexByKey[deckKey] = idx;
    const word = deck[idx];
    const wordStatus = state.vocabStatus[word._key] || "";

    const cardBtn = document.createElement("button");
    cardBtn.type = "button";
    cardBtn.className = state.cardFlipped ? "hebrew-flip-card flipped" : "hebrew-flip-card";
    cardBtn.setAttribute("aria-pressed", state.cardFlipped ? "true" : "false");

    const cardTop = document.createElement("div");
    cardTop.className = "hebrew-flip-top";
    const statusTag = document.createElement("span");
    statusTag.className = wordStatus === "know"
      ? "hebrew-word-state know"
      : (wordStatus === "repeat" ? "hebrew-word-state repeat" : "hebrew-word-state");
    statusTag.textContent = wordStatus === "know" ? "Знаю ✓" : (wordStatus === "repeat" ? "Повторить ↻" : `${idx + 1} / ${deck.length}`);

    const hintSpan = document.createElement("span");
    hintSpan.className = "hebrew-flip-hint";
    hintSpan.textContent = state.cardFlipped
      ? `Карточка ${idx + 1} из ${deck.length} · нажмите, чтобы скрыть`
      : `Карточка ${idx + 1} из ${deck.length} · нажмите, чтобы перевернуть`;
    cardTop.append(statusTag, hintSpan);

    const cardMain = document.createElement("div");
    cardMain.className = "hebrew-flip-main";
    cardMain.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-flip-word", word.hebrew, state.showNiqqud));

    if (state.cardFlipped) {
      const back = document.createElement("div");
      back.className = "hebrew-flip-back";
      const tr = document.createElement("div");
      tr.className = "hebrew-flip-tr";
      tr.textContent = `[${word.transcription || ""}]`;
      const ru = document.createElement("div");
      ru.className = "hebrew-flip-ru";
      ru.textContent = word.ru || "";
      back.append(tr, ru);
      cardMain.appendChild(back);
    }

    cardBtn.append(cardTop, cardMain);
    cardBtn.onclick = () => {
      state.cardFlipped = !state.cardFlipped;
      saveState(state);
      rerender();
    };
    panel.appendChild(cardBtn);

    const actions = document.createElement("div");
    actions.className = "hebrew-flashcard-actions";

    const rateGroup = document.createElement("div");
    rateGroup.className = "hebrew-rate-group";

    const mark = (statusVal) => {
      state.vocabStatus[word._key] = statusVal;
      state.cardFlipped = false;
      if (deck.length > 1 && idx + 1 < deck.length) {
        state.cardIndexByKey[deckKey] = idx + 1;
      }
      saveState(state);
      rerender();
    };

    const repBtn = document.createElement("button");
    repBtn.type = "button";
    repBtn.className = wordStatus === "repeat" ? "hebrew-rate-btn repeat active" : "hebrew-rate-btn repeat";
    repBtn.textContent = "↻ Повторить";
    repBtn.onclick = () => mark("repeat");

    const knowBtn = document.createElement("button");
    knowBtn.type = "button";
    knowBtn.className = wordStatus === "know" ? "hebrew-rate-btn know active" : "hebrew-rate-btn know";
    knowBtn.textContent = "✓ Знаю";
    knowBtn.onclick = () => mark("know");

    rateGroup.append(repBtn, knowBtn);

    const navGroup = document.createElement("div");
    navGroup.className = "hebrew-nav-group";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "quote-btn";
    prevBtn.textContent = "←";
    prevBtn.disabled = deck.length <= 1;
    prevBtn.onclick = () => {
      state.cardIndexByKey[deckKey] = (idx - 1 + deck.length) % deck.length;
      state.cardFlipped = false;
      saveState(state);
      rerender();
    };

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "quote-btn primary";
    nextBtn.textContent = "Дальше →";
    nextBtn.disabled = deck.length <= 1;
    nextBtn.onclick = () => {
      state.cardIndexByKey[deckKey] = (idx + 1) % deck.length;
      state.cardFlipped = false;
      saveState(state);
      rerender();
    };

    navGroup.append(prevBtn, nextBtn);
    actions.append(rateGroup, navGroup);
    panel.appendChild(actions);

    container.appendChild(panel);
  }

  function startWordQuizRound(track, lesson) {
    const lessonWords = (lesson.vocabulary || []).map((w) => ({ ...w, _key: getWordKey(track.id, w) }));
    const trackWords = getTrackUniqueVocab(track);
    const shuffled = [...lessonWords].sort(() => Math.random() - 0.5);
    const picked = shuffled.slice(0, Math.min(5, shuffled.length));

    const questions = picked.map((word) => {
      const distractorPool = (lessonWords.length >= 4 ? lessonWords : trackWords)
        .filter((w) => w.ru && w.ru !== word.ru)
        .sort(() => Math.random() - 0.5);

      const seenRu = new Set([word.ru]);
      const opts = [{ label: word.ru, isCorrect: true }];
      for (const cand of distractorPool) {
        if (opts.length >= 4) break;
        if (!seenRu.has(cand.ru)) {
          seenRu.add(cand.ru);
          opts.push({ label: cand.ru, isCorrect: false });
        }
      }
      opts.sort(() => Math.random() - 0.5);
      return {
        word,
        options: opts,
        correctIndex: opts.findIndex((o) => o.isCorrect),
      };
    });

    sessionUi.wordQuiz = {
      trackId: track.id,
      lessonId: lesson.id,
      questions,
      index: 0,
      score: 0,
      selectedIndex: null,
      finished: false,
    };
  }

  function renderWordQuizWidget(container, track, lesson, state, rerender) {
    if (!sessionUi.wordQuiz || sessionUi.wordQuiz.lessonId !== lesson.id || sessionUi.wordQuiz.trackId !== track.id) {
      startWordQuizRound(track, lesson);
    }
    const qState = sessionUi.wordQuiz;
    const card = document.createElement("div");
    card.className = "hebrew-word-quiz-card";

    if (!qState.questions.length) {
      card.innerHTML = '<div class="quiz-empty-state">Недостаточно слов для мини-квиза.</div>';
      container.appendChild(card);
      return;
    }

    if (qState.finished) {
      const perfect = qState.score === qState.questions.length;
      const banner = document.createElement("div");
      banner.className = "hebrew-quiz-done-box";
      const badge = document.createElement("div");
      badge.className = "hebrew-lesson-kicker";
      badge.textContent = perfect ? "⚡ Идеальный раунд!" : "Раунд завершён";
      const scoreEl = document.createElement("div");
      scoreEl.className = "hebrew-quiz-done-score";
      scoreEl.textContent = `${qState.score} из ${qState.questions.length} верных ответов`;
      const desc = document.createElement("p");
      desc.className = "hebrew-lesson-goal";
      desc.textContent = perfect
        ? "Все слова угаданы с первого раза (+25 XP)!"
        : "Отличная тренировка (+25 XP). Попробуйте ещё один раунд, чтобы закрепить трудные слова.";

      const againBtn = document.createElement("button");
      againBtn.type = "button";
      againBtn.className = "quote-btn primary";
      againBtn.textContent = "Новый раунд (5 слов) ↻";
      againBtn.onclick = () => {
        startWordQuizRound(track, lesson);
        rerender();
      };

      banner.append(badge, scoreEl, desc, againBtn);
      card.appendChild(banner);
      container.appendChild(card);
      return;
    }

    const q = qState.questions[qState.index];
    const head = document.createElement("div");
    head.className = "hebrew-flashcard-meta";
    const stepSpan = document.createElement("span");
    stepSpan.className = "hebrew-soft-pill";
    stepSpan.textContent = `Мини-квиз · Вопрос ${qState.index + 1} из ${qState.questions.length}`;
    const scoreSpan = document.createElement("span");
    scoreSpan.className = "hebrew-meta-line";
    scoreSpan.textContent = `Счёт: ${qState.score}`;
    head.append(stepSpan, scoreSpan);

    const promptWord = document.createElement("div");
    promptWord.className = "hebrew-quiz-word-box";
    promptWord.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-flip-word", q.word.hebrew, state.showNiqqud));
    if (qState.selectedIndex !== null) {
      const tr = document.createElement("div");
      tr.className = "hebrew-flip-tr";
      tr.textContent = `[${q.word.transcription || ""}]`;
      promptWord.appendChild(tr);
    }

    const optsWrap = document.createElement("div");
    optsWrap.className = "quiz-options";
    q.options.forEach((opt, oIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-option-btn";
      if (qState.selectedIndex !== null) {
        btn.disabled = true;
        if (oIdx === q.correctIndex) btn.classList.add("is-correct");
        else if (oIdx === qState.selectedIndex) btn.classList.add("is-wrong");
      }

      const letter = document.createElement("span");
      letter.className = "quiz-option-letter";
      letter.textContent = String.fromCharCode(65 + oIdx);
      const textSpan = document.createElement("span");
      textSpan.textContent = opt.label;
      btn.append(letter, textSpan);

      btn.onclick = () => {
        qState.selectedIndex = oIdx;
        if (oIdx === q.correctIndex) {
          qState.score += 1;
          state.vocabStatus[q.word._key] = "know";
        } else {
          state.vocabStatus[q.word._key] = "repeat";
        }
        saveState(state);
        rerender();
      };
      optsWrap.appendChild(btn);
    });

    card.append(head, promptWord, optsWrap);

    if (qState.selectedIndex !== null) {
      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "quote-btn primary hebrew-quiz-next-btn";
      const isLast = qState.index + 1 >= qState.questions.length;
      nextBtn.textContent = isLast ? "Показать итог раунда →" : "Следующее слово →";
      nextBtn.onclick = () => {
        if (isLast) {
          qState.finished = true;
          state.wordQuizRounds += 1;
          if (qState.score === qState.questions.length) {
            state.perfectWordQuizzes += 1;
          }
          saveState(state);
        } else {
          qState.index += 1;
          qState.selectedIndex = null;
        }
        rerender();
      };
      card.appendChild(nextBtn);
    }

    container.appendChild(card);
  }

  // ================= ШАГ 2: ИНТЕРАКТИВНОЕ ЧТЕНИЕ И ДИАЛОГ =================
  function buildVocabLookupForLesson(track, lesson) {
    const map = new Map();
    const addWords = (arr) => {
      (arr || []).forEach((w) => {
        const clean = normalizeHebrewLookup(w.hebrew);
        if (clean && !map.has(clean)) map.set(clean, w);
        // Поддержка парных словарных записей через "/" или пробел (например "זֶה / זֹאת")
        String(w.hebrew || "").split(/[\/,;]+/).forEach((part) => {
          const pClean = normalizeHebrewLookup(part);
          if (pClean && pClean.length >= 2 && !map.has(pClean)) map.set(pClean, w);
        });
      });
    };
    addWords(lesson.vocabulary);
    // Фолбэк на слова предыдущих уроков того же трека
    (track.lessons || []).forEach((l) => {
      if (l.number <= lesson.number) addWords(l.vocabulary);
    });
    return map;
  }

  function matchWordInLookup(rawToken, lookup) {
    const clean = normalizeHebrewLookup(rawToken);
    if (!clean || clean.length < 2) return null;
    if (lookup.has(clean)) return lookup.get(clean);
    // Снятие одного слитного префикса иврита (ה, ו, ב, ל, כ, מ, ש)
    if (clean.length >= 3 && /^[הובלכמש]/.test(clean)) {
      const stripped1 = clean.slice(1);
      if (lookup.has(stripped1)) return lookup.get(stripped1);
      // Два префикса, например וְהַ... / שֶׁהַ...
      if (stripped1.length >= 3 && /^[הובלכמש]/.test(stripped1)) {
        const stripped2 = stripped1.slice(1);
        if (lookup.has(stripped2)) return lookup.get(stripped2);
      }
    }
    return null;
  }

  function renderInteractiveReadingBlock(sec, track, lesson, state, rerender) {
    const reading = lesson.reading;
    const head = document.createElement("div");
    head.className = "hebrew-subcard-head";
    const h = document.createElement("h3");
    h.className = "hebrew-subcard-title";
    h.textContent = `Чтение: ${reading.title || ""}`;
    head.appendChild(h);

    const metaParts = [];
    if (reading.sourceRef) metaParts.push(reading.sourceRef);
    if (reading.sourcePage) metaParts.push(`с. ${reading.sourcePage}`);
    if (metaParts.length) {
      const pg = document.createElement("span");
      pg.className = "hebrew-soft-pill";
      pg.textContent = metaParts.join(" · ");
      head.appendChild(pg);
    }
    sec.appendChild(head);

    const tip = document.createElement("div");
    tip.className = "hebrew-reader-hint";
    tip.textContent = "Нажмите на подчёркнутое слово в тексте, чтобы увидеть его перевод и транскрипцию.";
    sec.appendChild(tip);

    const lookup = buildVocabLookupForLesson(track, lesson);
    const textBox = document.createElement("div");
    textBox.className = "hebrew-reading-heb hebrew-rtl";
    textBox.dir = "rtl";
    textBox.lang = "he";

    const tokens = String(reading.text || "").split(/(\s+)/);
    tokens.forEach((tok) => {
      if (!tok) return;
      if (/^\s+$/.test(tok)) {
        textBox.appendChild(document.createTextNode(tok));
        return;
      }
      const matched = matchWordInLookup(tok, lookup);
      const displayTok = formatHebrew(tok, state.showNiqqud);
      if (matched) {
        const wordBtn = document.createElement("button");
        wordBtn.type = "button";
        const isSelected = sessionUi.activeReadingWord &&
          sessionUi.activeReadingWord.lessonId === lesson.id &&
          sessionUi.activeReadingWord.token === tok &&
          sessionUi.activeReadingWord.word.hebrew === matched.hebrew;
        wordBtn.className = isSelected ? "hebrew-tap-word active" : "hebrew-tap-word";
        wordBtn.textContent = displayTok;
        wordBtn.onclick = () => {
          sessionUi.activeReadingWord = isSelected
            ? null
            : { lessonId: lesson.id, token: tok, word: matched };
          rerender();
        };
        textBox.appendChild(wordBtn);
      } else {
        textBox.appendChild(document.createTextNode(displayTok));
      }
    });
    sec.appendChild(textBox);

    if (sessionUi.activeReadingWord && sessionUi.activeReadingWord.lessonId === lesson.id) {
      const w = sessionUi.activeReadingWord.word;
      const wKey = getWordKey(track.id, w);
      const st = state.vocabStatus[wKey] || "";

      const pop = document.createElement("div");
      pop.className = "hebrew-word-popover";

      const info = document.createElement("div");
      info.className = "hebrew-word-popover-info";
      info.appendChild(createHebrewEl("span", "hebrew-rtl hebrew-word-popover-heb", w.hebrew, state.showNiqqud));
      const tr = document.createElement("span");
      tr.className = "hebrew-transcription-tag";
      tr.textContent = `[${w.transcription || ""}]`;
      const ru = document.createElement("span");
      ru.className = "hebrew-word-popover-ru";
      ru.textContent = `— ${w.ru || ""}`;
      info.append(tr, ru);

      const popActions = document.createElement("div");
      popActions.className = "hebrew-vocab-actions";

      const knowBtn = document.createElement("button");
      knowBtn.type = "button";
      knowBtn.className = st === "know" ? "hebrew-mini-mark know active" : "hebrew-mini-mark know";
      knowBtn.title = "Отметить «Знаю»";
      knowBtn.textContent = "✓";
      knowBtn.onclick = () => {
        state.vocabStatus[wKey] = st === "know" ? "" : "know";
        if (!state.vocabStatus[wKey]) delete state.vocabStatus[wKey];
        saveState(state);
        rerender();
      };

      const repBtn = document.createElement("button");
      repBtn.type = "button";
      repBtn.className = st === "repeat" ? "hebrew-mini-mark repeat active" : "hebrew-mini-mark repeat";
      repBtn.title = "Добавить на повторение";
      repBtn.textContent = "↻";
      repBtn.onclick = () => {
        state.vocabStatus[wKey] = st === "repeat" ? "" : "repeat";
        if (!state.vocabStatus[wKey]) delete state.vocabStatus[wKey];
        saveState(state);
        rerender();
      };

      const closePop = document.createElement("button");
      closePop.type = "button";
      closePop.className = "hebrew-mini-mark";
      closePop.title = "Закрыть подсказку";
      closePop.textContent = "✕";
      closePop.onclick = () => {
        sessionUi.activeReadingWord = null;
        rerender();
      };

      popActions.append(knowBtn, repBtn, closePop);
      pop.append(info, popActions);
      sec.appendChild(pop);
    }

    if (reading.translation) {
      const isShown = state.showAllTranslations || Boolean(sessionUi.revealedReadingText[lesson.id]);
      const transBtn = document.createElement("button");
      transBtn.type = "button";
      transBtn.className = "quote-btn";
      transBtn.textContent = isShown ? "Скрыть перевод текста" : "👁 Показать перевод всего текста";
      transBtn.onclick = () => {
        if (state.showAllTranslations) {
          state.showAllTranslations = false;
          sessionUi.revealedReadingText[lesson.id] = false;
          saveState(state);
        } else {
          sessionUi.revealedReadingText[lesson.id] = !sessionUi.revealedReadingText[lesson.id];
        }
        rerender();
      };
      sec.appendChild(transBtn);

      if (isShown) {
        const ruBox = document.createElement("div");
        ruBox.className = "hebrew-reading-ru-box";
        ruBox.textContent = reading.translation;
        sec.appendChild(ruBox);
      }
    }
  }

  function renderLessonStepContent(container, track, lesson, stepIdx, state, rerender) {
    const stepWrap = document.createElement("div");
    stepWrap.className = "hebrew-step-content";

    // ШАГ 0: Правила
    if (stepIdx === 0) {
      const intro = document.createElement("section");
      intro.className = "hebrew-subcard";

      const metaParts = [lesson.day ? `День ${lesson.day} · Урок ${lesson.number}` : `Урок ${lesson.number}`];
      if (lesson.pages) metaParts.push(`с. ${lesson.pages}`);
      if (lesson.wordRange) metaParts.push(`слова ${lesson.wordRange}`);
      if (lesson.sourceFile) metaParts.push(lesson.sourceFile);

      const topRow = document.createElement("div");
      topRow.className = "hebrew-subcard-head";
      const kicker = document.createElement("div");
      kicker.className = "hebrew-lesson-kicker";
      kicker.textContent = metaParts.join(" · ");
      topRow.append(kicker, buildNiqqudToggleBtn(state, rerender));

      const title = document.createElement("h2");
      title.className = "hebrew-lesson-title";
      appendBidiText(title, lesson.title || "", state.showNiqqud);

      const goal = document.createElement("p");
      goal.className = "hebrew-lesson-goal";
      appendBidiText(goal, lesson.goal || "", state.showNiqqud);

      intro.append(topRow, title, goal);

      (lesson.grammarRules || []).forEach((rule) => {
        const rBox = document.createElement("div");
        rBox.className = "hebrew-rule-item";
        const rTitle = document.createElement("h3");
        rTitle.className = "hebrew-rule-title";
        appendBidiText(rTitle, rule.title || "", state.showNiqqud);
        const rExp = document.createElement("p");
        rExp.className = "hebrew-rule-exp";
        appendBidiText(rExp, rule.explanation || "", state.showNiqqud);
        rBox.append(rTitle, rExp);

        if (Array.isArray(rule.examples) && rule.examples.length) {
          const exGrid = document.createElement("div");
          exGrid.className = "hebrew-examples-grid";
          rule.examples.forEach((ex) => {
            const pill = document.createElement("div");
            pill.className = "hebrew-mini-example";
            pill.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-mini-heb", ex.hebrew, state.showNiqqud));
            const tr = document.createElement("div");
            tr.className = "hebrew-mini-tr";
            tr.textContent = ex.transcription || "";
            const ru = document.createElement("div");
            ru.className = "hebrew-mini-ru";
            ru.textContent = ex.ru || "";
            pill.append(tr, ru);
            exGrid.appendChild(pill);
          });
          rBox.appendChild(exGrid);
        }
        intro.appendChild(rBox);
      });

      stepWrap.appendChild(intro);
    }

    // ШАГ 1: Интерактивное чтение / диалог
    if (stepIdx === 1) {
      const ctrlBar = document.createElement("div");
      ctrlBar.className = "hebrew-reader-toolbar";

      const trToggle = document.createElement("button");
      trToggle.type = "button";
      trToggle.className = state.showAllTranslations ? "hebrew-ctrl-pill active" : "hebrew-ctrl-pill";
      trToggle.setAttribute("aria-pressed", state.showAllTranslations ? "true" : "false");
      trToggle.textContent = state.showAllTranslations ? "Перевод: Показан весь" : "Перевод: По тапу";
      trToggle.onclick = () => {
        state.showAllTranslations = !state.showAllTranslations;
        saveState(state);
        rerender();
      };

      ctrlBar.append(buildNiqqudToggleBtn(state, rerender), trToggle);
      stepWrap.appendChild(ctrlBar);

      const hasDialogue = Boolean(lesson.dialogue && Array.isArray(lesson.dialogue.lines) && lesson.dialogue.lines.length);
      const hasReading = Boolean(lesson.reading && lesson.reading.text);

      if (hasDialogue) {
        const sec = document.createElement("section");
        sec.className = "hebrew-subcard";
        const head = document.createElement("div");
        head.className = "hebrew-subcard-head";
        const h = document.createElement("h3");
        h.className = "hebrew-subcard-title";
        h.textContent = `Диалог: ${lesson.dialogue.title || ""}`;
        head.appendChild(h);
        if (lesson.dialogue.sourcePage) {
          const pg = document.createElement("span");
          pg.className = "hebrew-soft-pill";
          pg.textContent = `с. ${lesson.dialogue.sourcePage}`;
          head.appendChild(pg);
        }
        sec.appendChild(head);

        if (!state.showAllTranslations) {
          const hint = document.createElement("div");
          hint.className = "hebrew-reader-hint";
          hint.textContent = "Сначала прочтите реплику на иврите, затем нажмите на неё, чтобы проверить перевод.";
          sec.appendChild(hint);
        }

        const list = document.createElement("div");
        list.className = "hebrew-dialogue-list";
        lesson.dialogue.lines.forEach((line, lIdx) => {
          const lineKey = `${lesson.id}:dl:${lIdx}`;
          const isOpen = state.showAllTranslations || Boolean(sessionUi.revealedDialogueLines[lineKey]);

          const row = document.createElement("button");
          row.type = "button";
          row.className = isOpen ? "hebrew-dialogue-row interactive open" : "hebrew-dialogue-row interactive";
          row.setAttribute("aria-expanded", isOpen ? "true" : "false");

          const rowTop = document.createElement("div");
          rowTop.className = "hebrew-dialogue-row-top";
          const spk = document.createElement("span");
          spk.className = "hebrew-dialogue-speaker";
          spk.textContent = line.speaker || `Реплика ${lIdx + 1}`;
          const tapHint = document.createElement("span");
          tapHint.className = "hebrew-dialogue-tap-hint";
          tapHint.textContent = isOpen ? "Скрыть перевод" : "Нажмите для перевода";
          rowTop.append(spk, tapHint);

          const heb = createHebrewEl("div", "hebrew-rtl hebrew-dialogue-heb", line.hebrew, state.showNiqqud);
          row.append(rowTop, heb);

          if (isOpen) {
            const reveal = document.createElement("div");
            reveal.className = "hebrew-dialogue-reveal";
            const tr = document.createElement("div");
            tr.className = "hebrew-dialogue-tr";
            tr.textContent = line.transcription || "";
            const ru = document.createElement("div");
            ru.className = "hebrew-dialogue-ru";
            ru.textContent = line.ru || "";
            reveal.append(tr, ru);
            row.appendChild(reveal);
          }

          row.onclick = () => {
            if (state.showAllTranslations) {
              state.showAllTranslations = false;
              saveState(state);
              sessionUi.revealedDialogueLines[lineKey] = false;
            } else {
              sessionUi.revealedDialogueLines[lineKey] = !sessionUi.revealedDialogueLines[lineKey];
            }
            rerender();
          };
          list.appendChild(row);
        });
        sec.appendChild(list);
        stepWrap.appendChild(sec);
      }

      if (hasReading) {
        const sec = document.createElement("section");
        sec.className = "hebrew-subcard";
        renderInteractiveReadingBlock(sec, track, lesson, state, rerender);
        stepWrap.appendChild(sec);
      }

      if (!hasDialogue && !hasReading) {
        // Урок 1 («Алфавит и правила чтения»): интерактивное чтение слов урока по тапу
        const sec = document.createElement("section");
        sec.className = "hebrew-subcard";
        const h = document.createElement("h3");
        h.className = "hebrew-subcard-title";
        h.textContent = "Практика чтения вслух";
        const hint = document.createElement("div");
        hint.className = "hebrew-reader-hint";
        hint.textContent = "Прочитайте слово вслух, затем нажмите на карточку, чтобы проверить произношение и перевод.";
        sec.append(h, hint);

        const grid = document.createElement("div");
        grid.className = "hebrew-examples-grid";
        (lesson.vocabulary || []).forEach((w, wIdx) => {
          const k = `${lesson.id}:readw:${wIdx}`;
          const isOpen = state.showAllTranslations || Boolean(sessionUi.revealedDialogueLines[k]);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = isOpen ? "hebrew-mini-example tap-tile open" : "hebrew-mini-example tap-tile";
          btn.appendChild(createHebrewEl("div", "hebrew-rtl hebrew-mini-heb", w.hebrew, state.showNiqqud));
          if (isOpen) {
            const tr = document.createElement("div");
            tr.className = "hebrew-mini-tr";
            tr.textContent = w.transcription || "";
            const ru = document.createElement("div");
            ru.className = "hebrew-mini-ru";
            ru.textContent = w.ru || "";
            btn.append(tr, ru);
          } else {
            const mask = document.createElement("div");
            mask.className = "hebrew-dialogue-tap-hint";
            mask.textContent = "Показать чтение";
            btn.appendChild(mask);
          }
          btn.onclick = () => {
            sessionUi.revealedDialogueLines[k] = !sessionUi.revealedDialogueLines[k];
            rerender();
          };
          grid.appendChild(btn);
        });
        sec.appendChild(grid);
        stepWrap.appendChild(sec);
      }
    }

    // ШАГ 2: Тренировка слов (Карточки / Мини-квиз / Список)
    if (stepIdx === 2) {
      const modeBar = document.createElement("div");
      modeBar.className = "hebrew-reader-toolbar";

      const seg = document.createElement("div");
      seg.className = "section-segmented-switch";
      seg.setAttribute("role", "tablist");
      [
        { id: "cards", label: "🗂 Карточки" },
        { id: "quiz", label: "⚡ Мини-квиз" },
        { id: "list", label: `📋 Список (${(lesson.vocabulary || []).length})` },
      ].forEach((m) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = state.wordMode === m.id ? "seg-switch-btn active" : "seg-switch-btn";
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", state.wordMode === m.id ? "true" : "false");
        btn.textContent = m.label;
        btn.onclick = () => {
          state.wordMode = m.id;
          if (m.id === "quiz") startWordQuizRound(track, lesson);
          saveState(state);
          rerender();
        };
        seg.appendChild(btn);
      });

      modeBar.append(seg, buildNiqqudToggleBtn(state, rerender));
      stepWrap.appendChild(modeBar);

      const lessonWords = (lesson.vocabulary || []).map((w) => ({
        ...w,
        _key: getWordKey(track.id, w),
        _lessonId: lesson.id,
        _lessonNumber: lesson.number,
      }));

      if (state.wordMode === "quiz") {
        renderWordQuizWidget(stepWrap, track, lesson, state, rerender);
      } else if (state.wordMode === "list") {
        const sec = document.createElement("section");
        sec.className = "hebrew-subcard";
        const listEl = document.createElement("div");
        listEl.className = "hebrew-vocab-list";
        lessonWords.forEach((word, wIdx) => {
          const st = state.vocabStatus[word._key] || "";
          const row = document.createElement("div");
          row.className = "hebrew-vocab-row";

          const num = document.createElement("span");
          num.className = "hebrew-vocab-num";
          num.textContent = String(word.num || (wIdx + 1));

          const heb = createHebrewEl("div", "hebrew-rtl hebrew-vocab-heb", word.hebrew, state.showNiqqud);
          const tr = document.createElement("div");
          tr.className = "hebrew-vocab-tr";
          tr.textContent = word.transcription || "";
          const ru = document.createElement("div");
          ru.className = "hebrew-vocab-ru";
          ru.textContent = word.ru || "";

          const acts = document.createElement("div");
          acts.className = "hebrew-vocab-actions";
          const knowBtn = document.createElement("button");
          knowBtn.type = "button";
          knowBtn.className = st === "know" ? "hebrew-mini-mark know active" : "hebrew-mini-mark know";
          knowBtn.title = "Знаю";
          knowBtn.textContent = "✓";
          knowBtn.onclick = () => {
            state.vocabStatus[word._key] = st === "know" ? "" : "know";
            if (!state.vocabStatus[word._key]) delete state.vocabStatus[word._key];
            saveState(state);
            rerender();
          };
          const repBtn = document.createElement("button");
          repBtn.type = "button";
          repBtn.className = st === "repeat" ? "hebrew-mini-mark repeat active" : "hebrew-mini-mark repeat";
          repBtn.title = "Повторить";
          repBtn.textContent = "↻";
          repBtn.onclick = () => {
            state.vocabStatus[word._key] = st === "repeat" ? "" : "repeat";
            if (!state.vocabStatus[word._key]) delete state.vocabStatus[word._key];
            saveState(state);
            rerender();
          };
          acts.append(knowBtn, repBtn);
          row.append(num, heb, tr, ru, acts);
          listEl.appendChild(row);
        });
        sec.appendChild(listEl);
        stepWrap.appendChild(sec);
      } else {
        renderFlashcardDeckWidget(stepWrap, {
          track,
          words: lessonWords,
          deckKey: `lesson:${lesson.id}`,
          state,
          rerender,
        });
      }
    }

    // ШАГ 3: Практика (по 1 заданию на экран, строго по autoCheck)
    if (stepIdx === 3) {
      const exercises = Array.isArray(lesson.exercises) ? lesson.exercises : [];
      if (!exercises.length) {
        const empty = document.createElement("div");
        empty.className = "quiz-empty-state";
        empty.textContent = "Упражнения к этому уроку пока не добавлены.";
        stepWrap.appendChild(empty);
      } else {
        let exIdx = Number(state.selectedExIndexByLesson[lesson.id] || 0);
        if (exIdx < 0 || exIdx >= exercises.length) exIdx = 0;

        // Переключатель заданий 1 / 2 / 3
        const exNav = document.createElement("div");
        exNav.className = "hebrew-chip-row";
        exercises.forEach((item, i) => {
          const isAnswered = item.autoCheck === true
            ? Object.prototype.hasOwnProperty.call(state.choiceAnswers, item.id)
            : Boolean((state.writtenNotes[item.id] || "").trim() || state.writtenRevealed[item.id]?.answer);
          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = "sub-btn" + (i === exIdx ? " active" : "") + (isAnswered ? " done-dot" : "");
          pill.textContent = (isAnswered ? "✓ " : "") + `Задание ${i + 1}`;
          pill.onclick = () => {
            state.selectedExIndexByLesson[lesson.id] = i;
            saveState(state);
            rerender();
          };
          exNav.appendChild(pill);
        });
        stepWrap.appendChild(exNav);

        const ex = exercises[exIdx];
        const card = document.createElement("article");
        card.className = "hebrew-exercise-card";

        const topMeta = document.createElement("div");
        topMeta.className = "hebrew-exercise-top";
        const numPill = document.createElement("span");
        numPill.className = "hebrew-soft-pill";
        numPill.textContent = `Задание ${exIdx + 1} из ${exercises.length}`;
        const typePill = document.createElement("span");
        typePill.className = ex.autoCheck === true ? "hebrew-type-pill auto" : "hebrew-type-pill manual";
        typePill.textContent = ex.autoCheck === true ? "Тест · автопроверка" : "Письменно · самопроверка";
        topMeta.append(numPill, typePill);
        card.appendChild(topMeta);

        const promptEl = document.createElement("div");
        promptEl.className = "hebrew-exercise-prompt";
        renderExercisePrompt(promptEl, ex.prompt || "", state.showNiqqud);
        card.appendChild(promptEl);

        if (ex.autoCheck === true && ex.type === "choice") {
          const options = Array.isArray(ex.options) ? ex.options : [];
          const correctIdx = typeof ex.correctIndex === "number"
            ? ex.correctIndex
            : options.indexOf(ex.correctAnswer);
          const savedIdx = Object.prototype.hasOwnProperty.call(state.choiceAnswers, ex.id)
            ? Number(state.choiceAnswers[ex.id])
            : null;
          const isAnswered = savedIdx !== null && !Number.isNaN(savedIdx);
          const isCorrect = isAnswered && savedIdx === correctIdx;

          const optList = document.createElement("div");
          optList.className = "quiz-options";
          options.forEach((optText, oIdx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "quiz-option-btn";
            if (isAnswered) {
              btn.disabled = true;
              if (oIdx === correctIdx) btn.classList.add("is-correct");
              else if (oIdx === savedIdx) btn.classList.add("is-wrong");
            }

            const letter = document.createElement("span");
            letter.className = "quiz-option-letter";
            letter.textContent = String.fromCharCode(65 + oIdx);

            const body = document.createElement("span");
            if (HEBREW_CHAR_RE.test(optText) && /[а-яА-ЯёЁ]/.test(optText)) {
              body.className = "hebrew-option-mixed";
              appendBidiText(body, optText, state.showNiqqud);
            } else if (HEBREW_CHAR_RE.test(optText)) {
              body.className = "hebrew-rtl hebrew-option-text";
              body.dir = "rtl";
              body.lang = "he";
              body.textContent = formatHebrew(optText, state.showNiqqud);
            } else {
              body.textContent = optText;
            }

            btn.append(letter, body);
            btn.onclick = () => {
              state.choiceAnswers[ex.id] = oIdx;
              saveState(state);
              rerender();
            };
            optList.appendChild(btn);
          });
          card.appendChild(optList);

          if (isAnswered) {
            const fb = document.createElement("div");
            fb.className = isCorrect ? "quiz-feedback correct" : "quiz-feedback wrong";
            const stEl = document.createElement("div");
            stEl.className = "quiz-feedback-status";
            if (isCorrect) {
              stEl.textContent = "Верно! (+15 XP)";
            } else {
              appendBidiText(stEl, `Неточно. Правильный ответ: ${ex.correctAnswer || options[correctIdx] || ""}`, state.showNiqqud);
            }
            fb.appendChild(stEl);

            if (ex.explanation) {
              const expEl = document.createElement("div");
              expEl.className = "quiz-feedback-exp";
              appendBidiText(expEl, ex.explanation, state.showNiqqud);
              fb.appendChild(expEl);
            }

            const fbActions = document.createElement("div");
            fbActions.className = "hebrew-written-actions";
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "quote-btn";
            retryBtn.textContent = "Сбросить ответ ↺";
            retryBtn.onclick = () => {
              delete state.choiceAnswers[ex.id];
              saveState(state);
              rerender();
            };
            fbActions.appendChild(retryBtn);

            if (exIdx + 1 < exercises.length) {
              const nextExBtn = document.createElement("button");
              nextExBtn.type = "button";
              nextExBtn.className = "quote-btn primary";
              nextExBtn.textContent = `К заданию ${exIdx + 2} →`;
              nextExBtn.onclick = () => {
                state.selectedExIndexByLesson[lesson.id] = exIdx + 1;
                saveState(state);
                rerender();
              };
              fbActions.appendChild(nextExBtn);
            }
            fb.appendChild(fbActions);
            card.appendChild(fb);
          }
        } else {
          // Письменное упражнение (autoCheck === false): строго без автопроверки строки!
          const areaWrap = document.createElement("div");
          areaWrap.className = "hebrew-written-wrap";

          const textarea = document.createElement("textarea");
          textarea.className = "hebrew-written-input";
          textarea.dir = "rtl";
          textarea.lang = "he";
          textarea.rows = 3;
          textarea.placeholder = "Запишите ответ на иврите (или заметку для самопроверки)...";
          textarea.value = typeof state.writtenNotes[ex.id] === "string" ? state.writtenNotes[ex.id] : "";
          textarea.addEventListener("input", () => {
            state.writtenNotes[ex.id] = textarea.value;
            writeStorage(STORAGE_KEY, state);
          });
          areaWrap.appendChild(textarea);

          const revState = state.writtenRevealed[ex.id] || {};
          const btnRow = document.createElement("div");
          btnRow.className = "hebrew-written-actions";

          if (ex.hint) {
            const hintBtn = document.createElement("button");
            hintBtn.type = "button";
            hintBtn.className = revState.hint ? "quote-btn primary" : "quote-btn";
            hintBtn.textContent = revState.hint ? "Скрыть подсказку" : "💡 Подсказка";
            hintBtn.onclick = () => {
              const cur = state.writtenRevealed[ex.id] || {};
              state.writtenRevealed[ex.id] = { ...cur, hint: !cur.hint };
              saveState(state);
              rerender();
            };
            btnRow.appendChild(hintBtn);
          }

          if (ex.modelAnswer) {
            const ansBtn = document.createElement("button");
            ansBtn.type = "button";
            ansBtn.className = revState.answer ? "quote-btn primary" : "quote-btn";
            ansBtn.textContent = revState.answer ? "Скрыть образец ответа" : "👁 Показать образец ответа";
            ansBtn.onclick = () => {
              const cur = state.writtenRevealed[ex.id] || {};
              state.writtenRevealed[ex.id] = { ...cur, answer: !cur.answer };
              saveState(state);
              rerender();
            };
            btnRow.appendChild(ansBtn);
          }

          const refCheatBtn = document.createElement("button");
          refCheatBtn.type = "button";
          refCheatBtn.className = "quote-btn";
          refCheatBtn.textContent = "📚 Шпаргалка";
          refCheatBtn.onclick = () => openHebrewGrammarModal();
          btnRow.appendChild(refCheatBtn);

          areaWrap.appendChild(btnRow);

          if (revState.hint && ex.hint) {
            const hintBox = document.createElement("div");
            hintBox.className = "hebrew-reveal-box hint";
            const lbl = document.createElement("strong");
            lbl.textContent = "Подсказка: ";
            hintBox.appendChild(lbl);
            appendBidiText(hintBox, ex.hint, state.showNiqqud);
            areaWrap.appendChild(hintBox);
          }

          if (revState.answer && ex.modelAnswer) {
            const ansBox = document.createElement("div");
            ansBox.className = "hebrew-reveal-box answer";
            const lbl = document.createElement("div");
            lbl.className = "hebrew-reveal-title";
            lbl.textContent = "Образец ответа (для самопроверки):";
            const body = document.createElement("div");
            body.className = "hebrew-reveal-body";
            appendBidiText(body, ex.modelAnswer, true);
            ansBox.append(lbl, body);
            areaWrap.appendChild(ansBox);
          }

          if (ex.sourcePage) {
            const srcLine = document.createElement("div");
            srcLine.className = "hebrew-source-ref";
            srcLine.textContent = `📖 Источник: ${ex.sourcePage}`;
            areaWrap.appendChild(srcLine);
          }

          card.appendChild(areaWrap);
        }

        stepWrap.appendChild(card);
      }
    }

    // ШАГ 4: Экран завершения урока
    if (stepIdx === 4) {
      const stats = getTrackStats(track, state);
      const metrics = computeHebrewMetrics(state);
      const lessons = track.lessons || [];
      const curPos = lessons.findIndex((l) => l.id === lesson.id);
      const nextLesson = curPos >= 0 && curPos + 1 < lessons.length ? lessons[curPos + 1] : null;

      const doneCard = document.createElement("section");
      doneCard.className = "hebrew-done-card";

      const badge = document.createElement("div");
      badge.className = "hebrew-done-icon";
      badge.textContent = "✓";

      const h = document.createElement("h2");
      h.className = "hebrew-main-title";
      h.textContent = lesson.day ? `День ${lesson.day} пройден!` : `Урок ${lesson.number} пройден!`;

      const sub = document.createElement("p");
      sub.className = "hebrew-lesson-goal";
      sub.textContent = lesson.title || "";

      const summary = document.createElement("div");
      summary.className = "hebrew-done-stats";
      [
        { label: "В треке", val: `${stats.lessonsDone} / ${stats.lessonsTotal}` },
        { label: "Слов знаю", val: `${stats.knowCount} / ${stats.vocabTotal}` },
        { label: "Очки учёбы", val: `${metrics.xp} XP` },
      ].forEach((m) => {
        const tile = document.createElement("div");
        tile.className = "hebrew-stat-tile";
        const v = document.createElement("div");
        v.className = "hebrew-stat-val";
        v.textContent = m.val;
        const l = document.createElement("div");
        l.className = "hebrew-stat-lbl";
        l.textContent = m.label;
        tile.append(v, l);
        summary.appendChild(tile);
      });

      const actions = document.createElement("div");
      actions.className = "hebrew-done-actions";

      const mapBtn = document.createElement("button");
      mapBtn.type = "button";
      mapBtn.className = "quote-btn";
      mapBtn.textContent = "← На карту курса";
      mapBtn.onclick = () => {
        state.viewMode = "map";
        state.mapTab = "lessons";
        saveState(state);
        rerender();
      };
      actions.appendChild(mapBtn);

      if (nextLesson) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "quote-btn primary";
        nextBtn.textContent = nextLesson.day
          ? `Перейти к Дню ${nextLesson.day} →`
          : `Перейти к Уроку ${nextLesson.number} →`;
        nextBtn.onclick = () => {
          state.lessonByTrack[track.id] = nextLesson.id;
          state.lessonStepById[nextLesson.id] = 0;
          state.cardFlipped = false;
          saveState(state);
          rerender();
        };
        actions.appendChild(nextBtn);
      }

      doneCard.append(badge, h, sub, summary, actions);
      stepWrap.appendChild(doneCard);
    }

    container.appendChild(stepWrap);
  }

  function renderFocusLessonView(shell, track, lesson, state, rerender) {
    const rawStep = Number(state.lessonStepById[lesson.id] || 0);
    const stepIdx = rawStep >= 0 && rawStep <= 4 ? rawStep : 0;
    const isDone = Boolean(state.completedLessons[lesson.id]);

    // 1. Тонкая верхняя полоска фокуса
    const focusBar = document.createElement("div");
    focusBar.className = "hebrew-focus-topbar";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "quote-btn";
    backBtn.textContent = "← Все уроки";
    backBtn.onclick = () => {
      state.viewMode = "map";
      saveState(state);
      rerender();
    };

    const centerMeta = document.createElement("div");
    centerMeta.className = "hebrew-focus-title";
    const stepLabel = stepIdx < 4 ? `Шаг ${stepIdx + 1} из 4` : "Итог урока";
    centerMeta.textContent = (lesson.day ? `День ${lesson.day}` : `Урок ${lesson.number}`) + ` · ${stepLabel}`;

    const cheatBtn = document.createElement("button");
    cheatBtn.type = "button";
    cheatBtn.className = "quote-btn";
    cheatBtn.textContent = "📚 Шпаргалка";
    cheatBtn.onclick = () => openHebrewGrammarModal();

    focusBar.append(backBtn, centerMeta, cheatBtn);
    shell.appendChild(focusBar);

    // 2. Полоска из 4 кликабельных шагов
    const stepsNav = document.createElement("div");
    stepsNav.className = "hebrew-steps-nav";
    stepsNav.setAttribute("role", "tablist");
    const stepDefs = [
      { idx: 0, label: "1. Правила" },
      { idx: 1, label: lesson.reading ? "2. Чтение" : (lesson.dialogue ? "2. Диалог" : "2. Вслух") },
      { idx: 2, label: "3. Слова" },
      { idx: 3, label: "4. Практика" },
    ];
    stepDefs.forEach((sd) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hebrew-step-pill" + (stepIdx === sd.idx ? " active" : "") + (stepIdx > sd.idx || isDone ? " passed" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", stepIdx === sd.idx ? "true" : "false");
      btn.textContent = sd.label;
      btn.onclick = () => {
        state.lessonStepById[lesson.id] = sd.idx;
        state.cardFlipped = false;
        saveState(state);
        rerender();
      };
      stepsNav.appendChild(btn);
    });
    shell.appendChild(stepsNav);

    // 3. Тело текущего шага
    renderLessonStepContent(shell, track, lesson, stepIdx, state, rerender);

    // 4. Нижняя панель переходов (если не экран завершения)
    if (stepIdx < 4) {
      const footer = document.createElement("div");
      footer.className = "hebrew-focus-footer";

      const prevBtn = document.createElement("button");
      prevBtn.type = "button";
      prevBtn.className = "quote-btn";
      prevBtn.textContent = stepIdx === 0 ? "← К карте курса" : "← Назад";
      prevBtn.onclick = () => {
        if (stepIdx === 0) {
          state.viewMode = "map";
        } else {
          state.lessonStepById[lesson.id] = stepIdx - 1;
        }
        saveState(state);
        rerender();
        document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
      };

      const rightWrap = document.createElement("div");
      rightWrap.className = "hebrew-focus-footer-right";

      if (stepIdx < 3) {
        const nextLabels = ["Дальше: чтение →", "Дальше: слова →", "Дальше: практика →"];
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "quote-btn primary";
        nextBtn.textContent = nextLabels[stepIdx];
        nextBtn.onclick = () => {
          state.lessonStepById[lesson.id] = stepIdx + 1;
          state.cardFlipped = false;
          saveState(state);
          rerender();
          document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
        };
        rightWrap.appendChild(nextBtn);
      } else {
        const completeBtn = document.createElement("button");
        completeBtn.type = "button";
        completeBtn.className = isDone ? "hebrew-complete-btn completed" : "hebrew-complete-btn";
        completeBtn.textContent = isDone ? "✓ Урок пройден (к итогу →)" : "Завершить урок ✓";
        completeBtn.onclick = () => {
          state.completedLessons[lesson.id] = true;
          state.lessonStepById[lesson.id] = 4;
          saveState(state);
          notifyToast(lesson.day ? `День ${lesson.day} пройден ✓ (+50 XP)` : `Урок ${lesson.number} пройден ✓ (+50 XP)`);
          rerender();
        };
        rightWrap.appendChild(completeBtn);
      }

      footer.append(prevBtn, rightWrap);
      shell.appendChild(footer);
    }
  }

  function renderRepeatFocusView(shell, track, state, rerender) {
    const repeatWords = getTrackUniqueVocab(track).filter((w) => state.vocabStatus[w._key] === "repeat");

    const topBar = document.createElement("div");
    topBar.className = "hebrew-focus-topbar";
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "quote-btn";
    backBtn.textContent = "← На карту курса";
    backBtn.onclick = () => {
      state.viewMode = "map";
      saveState(state);
      rerender();
    };
    const title = document.createElement("div");
    title.className = "hebrew-focus-title";
    title.textContent = `Повторение трудных слов (${repeatWords.length})`;
    const rightCtrl = document.createElement("div");
    rightCtrl.className = "hebrew-chip-row";
    rightCtrl.append(buildNiqqudToggleBtn(state, rerender));
    const cheatBtn = document.createElement("button");
    cheatBtn.type = "button";
    cheatBtn.className = "quote-btn";
    cheatBtn.textContent = "📚 Шпаргалка";
    cheatBtn.onclick = () => openHebrewGrammarModal();
    rightCtrl.appendChild(cheatBtn);

    topBar.append(backBtn, title, rightCtrl);
    shell.appendChild(topBar);

    renderFlashcardDeckWidget(shell, {
      track,
      words: repeatWords,
      deckKey: `repeat:${track.id}`,
      state,
      rerender,
    });
  }

  // ================= КАРТА КУРСА: ТОП УЧЕНИКОВ И АЧИВКИ =================
  function renderTopLearnersTab(shell, state, courseData, rerender) {
    const metrics = computeHebrewMetrics(state, courseData);
    const profile = (typeof authState !== "undefined" && authState?.profile) ? authState.profile : null;
    const isSignedIn = Boolean(typeof authState !== "undefined" && authState?.token && profile);
    const myName = isSignedIn && typeof getDisplayUserName === "function"
      ? getDisplayUserName(profile)
      : "Вы (локально)";
    const myRole = profile?.role_status || (isSignedIn ? "Читатель АТО" : "Гость · без входа");

    const wrap = document.createElement("div");
    wrap.className = "hebrew-top-wrap";

    // 1. Личная карточка ученика
    const meCard = document.createElement("section");
    meCard.className = "hebrew-learner-me-card";

    const meTop = document.createElement("div");
    meTop.className = "hebrew-hero-top";
    const meInfo = document.createElement("div");
    const meNameEl = document.createElement("div");
    meNameEl.className = "hebrew-lesson-title";
    meNameEl.textContent = myName;
    const meMetaEl = document.createElement("div");
    meMetaEl.className = "hebrew-main-sub";
    meMetaEl.textContent = `Уровень: ${metrics.levelTitle} · ${myRole}`;
    meInfo.append(meNameEl, meMetaEl);

    const xpPill = document.createElement("span");
    xpPill.className = "hebrew-xp-pill";
    xpPill.textContent = `⚡ ${metrics.xp} XP`;
    meTop.append(meInfo, xpPill);

    const tiles = document.createElement("div");
    tiles.className = "hebrew-done-stats";
    [
      { label: "Уроков пройдено", val: `${metrics.completedLessons} / ${metrics.totalLessons}` },
      { label: "Слов знаю", val: `${metrics.knownWords}` },
      { label: "Мини-квизов", val: `${metrics.wordQuizRounds}` },
    ].forEach((m) => {
      const t = document.createElement("div");
      t.className = "hebrew-stat-tile";
      const v = document.createElement("div");
      v.className = "hebrew-stat-val";
      v.textContent = m.val;
      const l = document.createElement("div");
      l.className = "hebrew-stat-lbl";
      l.textContent = m.label;
      t.append(v, l);
      tiles.appendChild(t);
    });

    const progWrap = document.createElement("div");
    progWrap.className = "hebrew-progress-box";
    const progLbl = document.createElement("div");
    progLbl.className = "hebrew-progress-info";
    let pct = 100;
    if (metrics.nextLevel) {
      const span = Math.max(1, metrics.nextLevel.minXp - metrics.levelMinXp);
      pct = Math.min(100, Math.round(((metrics.xp - metrics.levelMinXp) / span) * 100));
      progLbl.textContent = `До уровня «${metrics.nextLevel.title}»: ещё ${Math.max(0, metrics.nextLevel.minXp - metrics.xp)} XP`;
    } else {
      progLbl.textContent = "Максимальный уровень курса достигнут!";
    }
    const bar = document.createElement("div");
    bar.className = "quiz-progress-track";
    const fill = document.createElement("div");
    fill.className = "quiz-progress-fill";
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    progWrap.append(progLbl, bar);

    meCard.append(meTop, tiles, progWrap);
    wrap.appendChild(meCard);

    // 2. Список Топ учеников (связка с реальным лидербордом АТО + личный результат)
    const lbCard = document.createElement("section");
    lbCard.className = "leaderboard-card";

    const head = document.createElement("div");
    head.className = "leaderboard-header";
    const hWrap = document.createElement("div");
    const hTitle = document.createElement("h3");
    hTitle.className = "leaderboard-title";
    hTitle.textContent = "Топ учеников АТО";
    const hSub = document.createElement("p");
    hSub.className = "leaderboard-subtitle";
    hSub.textContent = "Очки учёбы (+50 за урок, +5 за слово, +15 за тест, +25 за мини-квиз)";
    hWrap.append(hTitle, hSub);

    const refreshBtn = document.createElement("button");
    refreshBtn.type = "button";
    refreshBtn.className = "quote-btn";
    const lbLoading = typeof leaderboardState !== "undefined" && leaderboardState.loading;
    refreshBtn.disabled = Boolean(lbLoading);
    refreshBtn.textContent = lbLoading ? "Загрузка..." : "↻ Обновить";
    refreshBtn.onclick = () => {
      if (typeof loadLeaderboard === "function") {
        loadLeaderboard(true).finally(() => rerender());
      }
    };
    head.append(hWrap, refreshBtn);
    lbCard.appendChild(head);

    if (typeof loadLeaderboard === "function" && typeof leaderboardState !== "undefined" && !leaderboardState.attempted && !leaderboardState.loading) {
      loadLeaderboard(false).finally(() => {
        if (sessionUi.lastArea) renderHebrewCourseSection(sessionUi.lastArea);
      });
    }

    const serverItems = (typeof leaderboardState !== "undefined" && Array.isArray(leaderboardState.items))
      ? leaderboardState.items
      : [];

    // Формируем честный список: реальные участники с сервера + ваша локальная строка
    const entries = serverItems.map((it) => ({
      name: it.display_name || "Ученик АТО",
      role: it.role_status || "",
      xp: Number(it.hebrew_xp || 0) || 0,
      streak: Math.max(0, Number(it.streak_days || 0) || 0),
      lessons: Number(it.hebrew_lessons || 0) || 0,
      words: Number(it.hebrew_words || 0) || 0,
      isMe: Boolean(isSignedIn && profile && (it.display_name === myName)),
    }));

    const existingMe = entries.find((e) => e.isMe);
    if (existingMe) {
      existingMe.xp = Math.max(existingMe.xp, metrics.xp);
      existingMe.lessons = Math.max(existingMe.lessons, metrics.completedLessons);
      existingMe.words = Math.max(existingMe.words, metrics.knownWords);
    } else {
      entries.push({
        name: myName,
        role: myRole,
        xp: metrics.xp,
        streak: Math.max(0, Number(profile?.streak_days || 0) || 0),
        lessons: metrics.completedLessons,
        words: metrics.knownWords,
        isMe: true,
      });
    }

    entries.sort((a, b) => (b.xp - a.xp) || (b.streak - a.streak));

    const list = document.createElement("div");
    list.className = "leaderboard-list";
    entries.slice(0, 10).forEach((entry, idx) => {
      const row = document.createElement("div");
      row.className = "leaderboard-row" + (idx < 3 ? " top-3" : "") + (entry.isMe ? " hebrew-me-row" : "");

      const rank = document.createElement("div");
      rank.className = "leaderboard-rank";
      rank.textContent = String(idx + 1).padStart(2, "0");

      const info = document.createElement("div");
      info.className = "leaderboard-user";
      const nameEl = document.createElement("div");
      nameEl.className = "leaderboard-name";
      nameEl.textContent = entry.isMe ? `${entry.name} (Вы)` : entry.name;
      info.appendChild(nameEl);
      if (entry.role) {
        const roleEl = document.createElement("div");
        roleEl.className = "leaderboard-role";
        roleEl.textContent = entry.role;
        info.appendChild(roleEl);
      }

      const mWrap = document.createElement("div");
      mWrap.className = "leaderboard-metrics";
      const pill = document.createElement("span");
      pill.className = "leaderboard-streak-pill";
      pill.textContent = entry.xp > 0 ? `⚡ ${entry.xp} XP` : `🔥 ${entry.streak} дн.`;
      const meta = document.createElement("span");
      meta.className = "leaderboard-best-meta";
      meta.textContent = entry.xp > 0
        ? `Уроков: ${entry.lessons} · слов: ${entry.words}`
        : "Активный участник АТО";
      mWrap.append(pill, meta);

      row.append(rank, info, mWrap);
      list.appendChild(row);
    });
    lbCard.appendChild(list);

    const footerNote = document.createElement("div");
    footerNote.className = "leaderboard-footer-note";
    const noteTxt = document.createElement("span");
    noteTxt.textContent = "Сейчас очки курса хранятся локально на вашем устройстве; общая серверная синхронизация учеников подключится после релиза курса из Beta.";
    const profileBtn = document.createElement("button");
    profileBtn.type = "button";
    profileBtn.className = "quote-btn";
    profileBtn.textContent = isSignedIn ? "Настройки профиля →" : "Войти через Telegram →";
    profileBtn.onclick = () => {
      if (typeof openAuthModal === "function") {
        openAuthModal(isSignedIn ? "settings" : "profile");
      }
    };
    footerNote.append(noteTxt, profileBtn);
    lbCard.appendChild(footerNote);

    wrap.appendChild(lbCard);
    shell.appendChild(wrap);
  }

  function renderStudyAchievementsTab(shell) {
    const achList = (typeof ACHIEVEMENTS_LIST !== "undefined" && Array.isArray(ACHIEVEMENTS_LIST))
      ? ACHIEVEMENTS_LIST.filter((a) => String(a.id || "").startsWith("hebrew_"))
      : [];
    const achState = typeof evaluateAchievements === "function" ? evaluateAchievements(false) : { unlocked: {} };
    const unlockedCount = achList.filter((a) => Boolean(achState?.unlocked?.[a.id])).length;

    const card = document.createElement("section");
    card.className = "hebrew-subcard";

    const head = document.createElement("div");
    head.className = "hebrew-subcard-head";
    const title = document.createElement("h3");
    title.className = "hebrew-subcard-title";
    title.textContent = "Ачивки за учёбу";
    const counter = document.createElement("span");
    counter.className = "achievements-counter";
    counter.textContent = `Открыто ${unlockedCount} из ${achList.length}`;
    head.append(title, counter);
    card.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "achievements-grid";
    achList.forEach((ach) => {
      const isUnlocked = Boolean(achState?.unlocked?.[ach.id]);
      const item = document.createElement("div");
      item.className = isUnlocked ? "achievement-badge unlocked" : "achievement-badge locked";
      const icon = document.createElement("div");
      icon.className = "achievement-icon";
      icon.textContent = ach.icon || "🏆";
      const info = document.createElement("div");
      info.className = "achievement-info";
      const t = document.createElement("div");
      t.className = "achievement-title";
      t.textContent = ach.title;
      const h = document.createElement("div");
      h.className = "achievement-hint";
      h.textContent = ach.hint;
      info.append(t, h);
      item.append(icon, info);
      grid.appendChild(item);
    });
    card.appendChild(grid);

    const foot = document.createElement("div");
    foot.className = "leaderboard-footer-note";
    const txt = document.createElement("span");
    txt.textContent = "Все учебные ачивки также отображаются в общей коллекции в вашем профиле АТО.";
    const openProfBtn = document.createElement("button");
    openProfBtn.type = "button";
    openProfBtn.className = "quote-btn";
    openProfBtn.textContent = "Открыть профиль →";
    openProfBtn.onclick = () => {
      if (typeof openAuthModal === "function") openAuthModal("profile");
    };
    foot.append(txt, openProfBtn);
    card.appendChild(foot);

    shell.appendChild(card);
  }

  // ================= ГЛАВНАЯ ТОЧКА ВХОДА: КАРТА КУРСА ИЛИ ФОКУС-УРОК =================
  function renderHebrewCourseSection(area) {
    if (!area) return;
    sessionUi.lastArea = area;
    area.innerHTML = "";
    bindGrammarModalOnce();

    const courseData = typeof window !== "undefined" ? window.HEBREW_COURSE_DATA : null;
    const shell = document.createElement("section");
    shell.className = "hebrew-course-shell";

    if (!courseData || !courseData.tracks) {
      shell.innerHTML = '<div class="status-box">Данные курса иврита не загружены (data/hebrew_course_data.js).</div>';
      area.appendChild(shell);
      return;
    }

    const state = getState();
    const rerender = () => renderHebrewCourseSection(area);

    const tracksMap = courseData.tracks;
    const trackOrder = ["conversational", "study"].filter((k) => Boolean(tracksMap[k]));
    const activeTrackId = tracksMap[state.activeTrack] ? state.activeTrack : (trackOrder[0] || "conversational");
    const activeTrack = tracksMap[activeTrackId];
    const lessons = activeTrack?.lessons || [];
    const activeLesson = lessons.find((l) => l.id === state.lessonByTrack[activeTrackId]) || lessons[0] || null;

    // Режим повторения трудных слов
    if (state.viewMode === "repeat" && activeTrack) {
      renderRepeatFocusView(shell, activeTrack, state, rerender);
      area.appendChild(shell);
      return;
    }

    // Фокус-режим конкретного урока
    if (state.viewMode === "lesson" && activeTrack && activeLesson) {
      renderFocusLessonView(shell, activeTrack, activeLesson, state, rerender);
      area.appendChild(shell);
      return;
    }

    // ЭКРАН 1: КАРТА КУРСА
    const metrics = computeHebrewMetrics(state, courseData);
    const achList = (typeof ACHIEVEMENTS_LIST !== "undefined" && Array.isArray(ACHIEVEMENTS_LIST))
      ? ACHIEVEMENTS_LIST.filter((a) => String(a.id || "").startsWith("hebrew_"))
      : [];
    const achState = typeof evaluateAchievements === "function" ? evaluateAchievements(false) : { unlocked: {} };
    const studyAchDone = achList.filter((a) => Boolean(achState?.unlocked?.[a.id])).length;

    const topHero = document.createElement("div");
    topHero.className = "hebrew-map-header";

    const topRow = document.createElement("div");
    topRow.className = "hebrew-hero-top";

    const leftTitle = document.createElement("div");
    leftTitle.className = "hebrew-map-title-group";

    const homeBackBtn = document.createElement("button");
    homeBackBtn.type = "button";
    homeBackBtn.className = "hebrew-back-link";
    homeBackBtn.textContent = "← На Главную";
    homeBackBtn.onclick = () => {
      if (typeof navigateToMode === "function") navigateToMode("HOME");
    };

    const titleRow = document.createElement("div");
    titleRow.className = "hebrew-title-row";
    const h2 = document.createElement("h2");
    h2.className = "hebrew-main-title";
    h2.textContent = "Курс иврита";
    const betaPill = document.createElement("span");
    betaPill.className = "ato-beta-pill large";
    betaPill.textContent = "Beta";
    titleRow.append(h2, betaPill);

    leftTitle.append(homeBackBtn, titleRow);

    const cheatBtn = document.createElement("button");
    cheatBtn.type = "button";
    cheatBtn.className = "quote-btn hebrew-grammar-toggle";
    cheatBtn.textContent = "📚 Шпаргалка";
    cheatBtn.onclick = () => openHebrewGrammarModal();

    topRow.append(leftTitle, cheatBtn);

    // Компактные 3 вкладки Карты курса
    const mapTabs = document.createElement("div");
    mapTabs.className = "section-segmented-switch";
    mapTabs.setAttribute("role", "tablist");
    [
      { id: "lessons", label: "🗺 Уроки" },
      { id: "leaderboard", label: "🏆 Топ учеников" },
      { id: "achievements", label: `🎖 Ачивки (${studyAchDone}/${achList.length || 5})` },
    ].forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = state.mapTab === tab.id ? "seg-switch-btn active" : "seg-switch-btn";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", state.mapTab === tab.id ? "true" : "false");
      btn.textContent = tab.label;
      btn.onclick = () => {
        state.mapTab = tab.id;
        saveState(state);
        rerender();
      };
      mapTabs.appendChild(btn);
    });

    topHero.append(topRow, mapTabs);
    shell.appendChild(topHero);

    if (state.mapTab === "leaderboard") {
      renderTopLearnersTab(shell, state, courseData, rerender);
      area.appendChild(shell);
      return;
    }

    if (state.mapTab === "achievements") {
      renderStudyAchievementsTab(shell);
      area.appendChild(shell);
      return;
    }

    // Вкладка «🗺 Уроки»
    const trackGrid = document.createElement("div");
    trackGrid.className = "hebrew-tracks-switch";
    trackGrid.setAttribute("role", "tablist");

    trackOrder.forEach((tkId) => {
      const tObj = tracksMap[tkId];
      const tStats = getTrackStats(tObj, state);
      const pres = TRACK_PRESENTATION[tkId] || { badge: "", shortBook: tObj.subtitle || "", unitLabel: "ур." };
      const isSelected = tkId === activeTrackId;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = isSelected ? "hebrew-track-btn active" : "hebrew-track-btn";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");

      const tHead = document.createElement("div");
      tHead.className = "hebrew-track-btn-head";
      const tTitle = document.createElement("span");
      tTitle.className = "hebrew-track-btn-title";
      tTitle.textContent = tObj.title || tkId;
      const tProg = document.createElement("span");
      tProg.className = "hebrew-track-btn-progress";
      tProg.textContent = `${tStats.lessonsDone}/${tStats.lessonsTotal} ${pres.unitLabel}`;
      tHead.append(tTitle, tProg);

      const tBadge = document.createElement("div");
      tBadge.className = "hebrew-track-purpose";
      tBadge.textContent = `${pres.badge} · ${pres.shortBook}`;

      btn.append(tHead, tBadge);
      btn.onclick = () => {
        state.activeTrack = tkId;
        state.cardFlipped = false;
        saveState(state);
        rerender();
      };
      trackGrid.appendChild(btn);
    });
    shell.appendChild(trackGrid);

    if (activeTrack) {
      const stats = getTrackStats(activeTrack, state);
      const nextLesson = lessons.find((l) => !state.completedLessons[l.id]) || activeLesson || lessons[0];

      // Главный баннер продолжения учёбы
      const ctaCard = document.createElement("div");
      ctaCard.className = "hebrew-continue-card";

      const ctaInfo = document.createElement("div");
      ctaInfo.className = "hebrew-continue-info";
      const ctaKicker = document.createElement("div");
      ctaKicker.className = "hebrew-lesson-kicker";
      ctaKicker.textContent = `Уроки: ${stats.lessonsDone}/${stats.lessonsTotal} · Слова: ${stats.knowCount}/${stats.vocabTotal} · ⚡ ${metrics.xp} XP`;
      const ctaTitle = document.createElement("div");
      ctaTitle.className = "hebrew-continue-title";
      ctaTitle.textContent = nextLesson
        ? (nextLesson.day ? `День ${nextLesson.day}: ${nextLesson.title}` : `Урок ${nextLesson.number}: ${nextLesson.title}`)
        : activeTrack.title;

      const pct = stats.lessonsTotal > 0 ? Math.round((stats.lessonsDone / stats.lessonsTotal) * 100) : 0;
      const bar = document.createElement("div");
      bar.className = "quiz-progress-track";
      const fill = document.createElement("div");
      fill.className = "quiz-progress-fill";
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);
      ctaInfo.append(ctaKicker, ctaTitle, bar);

      const ctaActions = document.createElement("div");
      ctaActions.className = "hebrew-continue-actions";

      if (nextLesson) {
        const goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.className = "quote-btn primary hebrew-start-btn";
        goBtn.textContent = stats.lessonsDone === 0 ? "Начать урок →" : "Продолжить →";
        goBtn.onclick = () => {
          state.lessonByTrack[activeTrackId] = nextLesson.id;
          if ((state.lessonStepById[nextLesson.id] || 0) >= 4) {
            state.lessonStepById[nextLesson.id] = 0;
          }
          state.viewMode = "lesson";
          state.cardFlipped = false;
          saveState(state);
          rerender();
        };
        ctaActions.appendChild(goBtn);
      }

      if (stats.repeatCount > 0) {
        const repBtn = document.createElement("button");
        repBtn.type = "button";
        repBtn.className = "quote-btn";
        repBtn.textContent = `↻ Трудные слова (${stats.repeatCount})`;
        repBtn.onclick = () => {
          state.viewMode = "repeat";
          state.cardFlipped = false;
          saveState(state);
          rerender();
        };
        ctaActions.appendChild(repBtn);
      }

      ctaCard.append(ctaInfo, ctaActions);
      shell.appendChild(ctaCard);

      // Дорожка из 5 уроков
      const road = document.createElement("div");
      road.className = "hebrew-lesson-roadmap";

      lessons.forEach((l) => {
        const isDone = Boolean(state.completedLessons[l.id]);
        const wordsTotal = (l.vocabulary || []).length;
        const wordsKnown = getLessonVocabKnownCount(activeTrackId, l, state);

        const itemBtn = document.createElement("button");
        itemBtn.type = "button";
        itemBtn.className = isDone ? "hebrew-roadmap-item done" : "hebrew-roadmap-item";

        const badge = document.createElement("div");
        badge.className = isDone ? "hebrew-roadmap-num done" : "hebrew-roadmap-num";
        badge.textContent = isDone ? "✓" : String(l.day || l.number);

        const body = document.createElement("div");
        body.className = "hebrew-roadmap-body";
        const metaRow = document.createElement("div");
        metaRow.className = "hebrew-roadmap-kicker";
        metaRow.textContent = (l.day ? `День ${l.day} · Урок ${l.number}` : `Урок ${l.number}`) +
          (l.pages ? ` · с. ${l.pages}` : "");

        const titleEl = document.createElement("div");
        titleEl.className = "hebrew-roadmap-title";
        appendBidiText(titleEl, l.title || "", true);

        const goalEl = document.createElement("div");
        goalEl.className = "hebrew-roadmap-goal";
        goalEl.textContent = l.goal || "";
        body.append(metaRow, titleEl, goalEl);

        const right = document.createElement("div");
        right.className = "hebrew-roadmap-right";
        const wordsBadge = document.createElement("span");
        wordsBadge.className = "hebrew-soft-pill";
        wordsBadge.textContent = `${wordsKnown}/${wordsTotal} слов`;
        const arrow = document.createElement("span");
        arrow.className = "hebrew-roadmap-arrow";
        arrow.textContent = isDone ? "Повторить →" : "Открыть →";
        right.append(wordsBadge, arrow);

        itemBtn.append(badge, body, right);
        itemBtn.onclick = () => {
          state.lessonByTrack[activeTrackId] = l.id;
          state.lessonStepById[l.id] = 0;
          state.viewMode = "lesson";
          state.cardFlipped = false;
          saveState(state);
          rerender();
          document.getElementById("mainTabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
        };

        road.appendChild(itemBtn);
      });

      shell.appendChild(road);
    }

    area.appendChild(shell);
  }

  window.renderHebrewCourseSection = renderHebrewCourseSection;
  window.openHebrewGrammarModal = openHebrewGrammarModal;
  window.closeHebrewGrammarModal = closeHebrewGrammarModal;
  window.getHebrewCourseMetrics = computeHebrewMetrics;
  window.appendAtoBidiText = appendBidiText;
})();
