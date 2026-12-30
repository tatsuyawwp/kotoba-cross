/* Kotoba Cross app: screens, input and saved progress. Logic that can be tested lives in core.js. */
(function () {
  "use strict";
  var K = window.KC;
  var KEY = "kotoba-cross-v1";
  var $ = function (id) { return document.getElementById(id); };

  // ---- saved progress (this device only) ----
  var save = { solved: {}, daily: {}, open: {}, last: null };
  try { var raw = localStorage.getItem(KEY); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) {}
  function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function solvedList(lv) { return save.solved[lv] || (save.solved[lv] = []); }
  function allDailyDates() {
    var out = [];
    Object.keys(save.daily).forEach(function (k) { out = out.concat(save.daily[k]); });
    return out;
  }

  var DATA = null, WORDS = null, S = null; // S = state of the open puzzle
  var levelById = {};
  K.LEVELS.forEach(function (l) { levelById[l.id] = l; });

  function show(view) {
    ["home", "list", "play"].forEach(function (v) { $("view-" + v).hidden = v !== view; });
    document.body.classList.toggle("playing", view === "play");
    window.scrollTo(0, 0);
  }

  function updateStreak() {
    var n = K.streak(allDailyDates(), K.jstDate());
    $("streak").textContent = n ? n + "-day streak" : "";
  }

  // ---- home ----
  function puzzleOf(lv, pid) { return DATA.sets[levelById[lv].set].filter(function (x) { return x.id === pid; })[0]; }
  function levelName(l) { return l.name.replace(/^N5 · /, ""); }

  // One big button: warm-up on the first visit, then the unfinished puzzle, then today's puzzle.
  function renderStart() {
    var b = $("start-btn"), note = $("start-note"), last = save.last, today = K.jstDate();
    var lastL = last && levelById[last.lv], lastP = lastL && !lastL.locked && puzzleOf(last.lv, last.pid);
    document.querySelector(".sample").hidden = !!last; // the picture explains the game to newcomers only
    var played = Object.keys(save.solved).some(function (k) { return save.solved[k].length; });
    if (lastP && save.open[last.lv + ":" + last.pid]) {
      b.textContent = "Continue: " + lastP.title;
      note.textContent = lastL.warmup ? "" : levelName(lastL) + " step";
      b.onclick = function () { openPuzzle(last.lv, last.pid, last.daily === today ? today : null); };
    } else if (!played) {
      b.textContent = "Start with 7 easy words";
      note.textContent = "About 2 minutes. You don't need to read kana.";
      b.onclick = function () { openPuzzle("n5-start", 1, null); };
    } else if (!Object.keys(save.solved).some(function (k) { return k !== "n5-start" && save.solved[k].length; })) {
      // Only the warm-up so far: today's puzzle may be dates or numbers, so offer the easiest theme first.
      var easy = K.playOrder(DATA.sets[levelById["n5-romaji"].set])[0];
      b.textContent = "Next: " + easy.title;
      note.textContent = "Romaji step";
      b.onclick = function () { openPuzzle("n5-romaji", easy.id, null); };
    } else {
      var lv = lastL && !lastL.warmup && !lastL.locked ? last.lv : "n5-romaji", set = DATA.sets[levelById[lv].set];
      var done = (save.daily[lv] || []).indexOf(today) >= 0, next = nextOpen(lv);
      b.textContent = done && next ? "Next puzzle: " + next.title : "Play today's puzzle";
      note.textContent = levelName(levelById[lv]) + " step";
      b.onclick = function () { if (done && next) openPuzzle(lv, next.id, null); else openPuzzle(lv, set[K.dailyIndex(today, lv, set.length)].id, today); };
    }
  }
  function nextOpen(lv) {
    var solved = solvedList(lv);
    return K.playOrder(DATA.sets[levelById[lv].set]).filter(function (x) { return solved.indexOf(x.id) < 0; })[0];
  }

  function renderHome() {
    updateStreak(); renderStart();
    var ol = $("levels"); ol.innerHTML = "";
    var today = K.jstDate();
    K.LEVELS.forEach(function (l) {
      if (l.warmup || l.locked) return;
      var li = document.createElement("li");
      li.className = "level";
      var badge = '<div class="badge"><small>Step</small>' + l.step + "</div>";
      var head = "<h3>" + esc(levelName(l)) + "<span>" + esc(l.ja) + "</span></h3><p>" + esc(l.desc) + "</p>";
      li.innerHTML = badge + head;
      {
        var set = DATA.sets[l.set], doneToday = (save.daily[l.id] || []).indexOf(today) >= 0;
        var acts = document.createElement("div"); acts.className = "acts";
        var d = btn(doneToday ? "Today's puzzle ✓" : "Today's puzzle", "pill" + (doneToday ? " done-today" : ""));
        d.id = "daily-" + l.id;
        d.onclick = function () { openPuzzle(l.id, set[K.dailyIndex(today, l.id, set.length)].id, today); };
        var all = btn("All puzzles", "pill");
        all.id = "all-" + l.id;
        all.insertAdjacentHTML("beforeend", '<span class="n">' + solvedList(l.id).length + "/" + set.length + "</span>");
        all.onclick = function () { renderList(l.id); };
        acts.appendChild(d); acts.appendChild(all); li.appendChild(acts);
      }
      ol.appendChild(li);
    });
    show("home");
  }

  function renderList(lv) {
    var l = levelById[lv], set = DATA.sets[l.set], solved = solvedList(lv);
    $("list-title").textContent = levelName(l) + " puzzles";
    var box = $("nums"); box.innerHTML = "";
    K.playOrder(set).forEach(function (p) {
      var b = btn(p.title, solved.indexOf(p.id) >= 0 ? "solved" : (save.open[lv + ":" + p.id] ? "started" : ""));
      b.dataset.id = p.id;
      b.onclick = function () { openPuzzle(lv, p.id, null); };
      box.appendChild(b);
    });
    S = null;
    show("list");
  }

  // ---- play ----
  function openPuzzle(lv, pid, dailyDate) {
    var l = levelById[lv], p = DATA.sets[l.set].filter(function (x) { return x.id === pid; })[0];
    var openKey = lv + ":" + pid, prev = save.open[openKey] || {};
    S = { l: l, p: p, cells: K.buildGrid(p), typed: prev.typed || {}, shown: prev.shown || {}, bad: {},
          sel: null, dir: "A", daily: dailyDate, openKey: openKey, buf: "", last: null };
    save.last = { lv: lv, pid: pid, daily: dailyDate }; store();
    $("play-title").textContent = (dailyDate ? "Today · " : p.title + " · ") + (l.warmup ? "7 easy words" : levelName(l));
    renderCoach();
    $("romaji-form").hidden = l.input !== "romaji";
    $("kbd").hidden = l.input !== "kana";
    clearRomaji(); $("kbd").classList.toggle("ro-on", l.id === "n5-kana"); $("kana-msg").hidden = l.input !== "kana";
    $("clues-box").open = false;
    var first = p.entries[p.start || 0];
    S.dir = first.dir; S.sel = first.row + "," + first.col;
    buildGridDom(); renderClueList(); refresh();
    show("play");
    // A mouse user can type at once. On a phone the keyboard would cover the grid, so wait for a tap.
    if (l.input === "romaji" && window.matchMedia && window.matchMedia("(pointer: fine)").matches) $("romaji-in").focus({ preventScroll: true });
  }

  // Three short lines until the first word is right, only for people who have not finished a puzzle on this step.
  function renderCoach() {
    var l = S.l, fresh = !solvedList(l.id).length && !(l.id === "n5-romaji" && solvedList("n5-start").length) && !Object.keys(S.typed).length, c = $("coach");
    c.hidden = !fresh;
    if (!fresh) return;
    c.innerHTML = l.input === "romaji"
      ? "<li>Read the clue in the blue bar.</li><li>Type the Japanese word in romaji. <b>cat</b> is <b>neko</b>.</li><li>Press <b>Fill</b>. It turns into kana.</li>"
      : l.clue === "ja"
        ? "<li>Read the kanji in the blue bar.</li><li>Tap how it is read, one kana per square. <b>水</b> is <b>みず</b>.</li>"
        : "<li>Tap the Japanese word, one kana per square.</li><li>For が (ga), tap か (ka) then <b>゛゜</b>. For small ゃ, tap や then <b>小</b>.</li>";
  }

  function buildGridDom() {
    var g = $("grid"); g.innerHTML = ""; g.classList.toggle("ro-on", S.l.input === "romaji");
    g.style.setProperty("--cols", S.p.cols);
    g.style.gridTemplateColumns = "repeat(" + S.p.cols + ", minmax(0, 1fr))";
    for (var r = 0; r < S.p.rows; r++) for (var c = 0; c < S.p.cols; c++) {
      var key = r + "," + c, cell = S.cells[key];
      var b = document.createElement("button");
      b.type = "button";
      if (!cell) { b.className = "cell void"; b.tabIndex = -1; b.setAttribute("aria-hidden", "true"); g.appendChild(b); continue; }
      b.className = "cell"; b.dataset.k = key; b.id = "c-" + r + "-" + c;
      b.setAttribute("role", "gridcell");
      b.onclick = (function (k) { return function () { tapCell(k); }; })(key);
      g.appendChild(b);
    }
  }

  function clearRomaji() { $("romaji-in").value = ""; $("romaji-out").textContent = ""; note("", false); }
  // One line of feedback under the grid. Green when it is good news.
  function note(text, good) { ["romaji-msg", "kana-msg"].forEach(function (id) { $(id).textContent = text; $(id).classList.toggle("okmsg", !!good); }); }
  function isWord(kana) {
    if (!WORDS) { WORDS = {}; Object.keys(DATA.sets).forEach(function (s) { DATA.sets[s].forEach(function (p) { p.entries.forEach(function (e) { WORDS[K.kataToHira(e.kana)] = 1; }); }); }); }
    return !!WORDS[kana];
  }

  function curEntry() {
    var cell = S.cells[S.sel];
    var i = cell.words[S.dir];
    if (i === undefined) { S.dir = S.dir === "A" ? "D" : "A"; i = cell.words[S.dir]; }
    return S.p.entries[i];
  }

  function tapCell(k) {
    // Tapping a red square of the word in hand only selects it, so the fix goes into the same word.
    var fixing = S.bad[k] && K.wordCells(curEntry()).indexOf(k) >= 0;
    if (!fixing && S.sel === k && Object.keys(S.cells[k].words).length === 2) S.dir = S.dir === "A" ? "D" : "A";
    var was = curEntry();
    S.sel = k; S.buf = ""; S.last = null; if (curEntry() !== was) clearRomaji(); refresh();
    if (S.l.input === "romaji") $("romaji-in").focus({ preventScroll: true });
  }

  function clueText(e) { return S.l.clue === "ja" ? e.clue : e.clue; }

  function refresh() {
    var e = curEntry(), wc = K.wordCells(e);
    $("clue-tag").textContent = e.n + (e.dir === "A" ? " Across" : " Down");
    var t = $("clue-text"); t.textContent = clueText(e); t.className = "clue-text" + (S.l.clue === "ja" ? " ja" : "");
    $("clue-len").textContent = e.kana.length + (S.l.clue === "ja" ? "文字" : " kana");
    Array.prototype.forEach.call($("grid").querySelectorAll(".cell[data-k]"), function (b) {
      var k = b.dataset.k, cell = S.cells[k], v = S.typed[k] || "";
      var html = cell.num ? '<span class="num">' + cell.num + "</span>" : "";
      html += esc(v);
      if (S.l.input === "romaji" && v) html += '<span class="ro">' + esc(K.romaOf(v)) + "</span>";
      b.innerHTML = html;
      b.classList.toggle("sel", k === S.sel);
      b.classList.toggle("in-word", wc.indexOf(k) >= 0);
      b.classList.toggle("bad", !!S.bad[k]);
      b.classList.toggle("shown", !!S.shown[k]);
      b.classList.toggle("good", lockedCell(k));
      b.setAttribute("aria-label", (cell.num ? cell.num + " " : "") + (v || "empty"));
    });
    Array.prototype.forEach.call(document.querySelectorAll(".clue-cols li button"), function (b) {
      var en = S.p.entries[+b.dataset.i];
      b.classList.toggle("cur", en === e);
      b.classList.toggle("solved", wordDone(en));
    });
    $("romaji-in").placeholder = "romaji for " + e.n + (e.dir === "A" ? " Across" : " Down") + " (" + e.kana.length + " kana)";
  }

  function renderClueList() {
    ["A", "D"].forEach(function (d) {
      var ol = $("clues-" + d); ol.innerHTML = "";
      S.p.entries.forEach(function (e, i) {
        if (e.dir !== d) return;
        var li = document.createElement("li"), b = document.createElement("button");
        b.type = "button"; b.dataset.i = i;
        b.innerHTML = "<b>" + e.n + "</b>" + esc(clueText(e));
        b.onclick = function () { S.dir = e.dir; S.sel = e.row + "," + e.col; clearRomaji(); refresh(); $("clue-bar").scrollIntoView({ block: "nearest" }); };
        li.appendChild(b); ol.appendChild(li);
      });
    });
  }

  // A square of a finished word: a wrong guess for a crossing word must not erase it.
  function lockedCell(k) {
    var w = S.cells[k].words;
    return Object.keys(w).some(function (d) { return wordDone(S.p.entries[w[d]]); });
  }

  function wordDone(e) {
    var wc = K.wordCells(e);
    return wc.every(function (k, j) { return K.cellMatches(S.typed[k], e.kana[j], j ? e.kana[j - 1] : null); });
  }

  function persist() {
    save.open[S.openKey] = { typed: S.typed, shown: S.shown };
    store();
  }

  function setCell(k, ch) {
    if (S.shown[k]) return false;
    S.typed[k] = ch; delete S.bad[k]; S.last = k;
    var b = $("c-" + k.replace(",", "-"));
    if (b) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
    return true;
  }

  function step(delta) {
    var wc = K.wordCells(curEntry()), i = wc.indexOf(S.sel);
    var j = Math.max(0, Math.min(wc.length - 1, i + delta));
    S.sel = wc[j];
  }

  function nextOpenWord() {
    var cur = curEntry(), list = S.p.entries, start = list.indexOf(cur);
    for (var s = 1; s <= list.length; s++) {
      var e = list[(start + s) % list.length];
      if (!wordDone(e)) {
        S.dir = e.dir;
        var wc = K.wordCells(e);
        S.sel = wc[0]; // always the first square: people type the whole word, finished squares just stay
        return;
      }
    }
  }

  function typeKana(ch) {
    var e = curEntry(), wc = K.wordCells(e), i = wc.indexOf(S.sel);
    if (!lockedCell(S.sel)) setCell(S.sel, ch);
    S.last = S.sel; // ゛ and 小 act on this square, also when it was finished and did not change
    if (i < wc.length - 1) S.sel = wc[i + 1];
    settle(e, i === wc.length - 1);
    after();
  }

  // After each kana: a finished word leads to the next one; a full but wrong word shows which squares.
  function settle(e, atEnd) {
    var wc = K.wordCells(e);
    note("", false);
    if (wordDone(e)) { if (atEnd) nextOpenWord(); }
    else if (wc.every(function (k) { return S.typed[k]; })) markWord(wc);
  }
  // か typed where が belongs: the person is about to press ゛, so don't call it wrong yet.
  function plain(c) { c = UNHAN[c] || c; c = UNDAK[c] || c; return UNSMALL[c] || c; }
  function pending(k) { return k === S.last && S.typed[k] !== S.cells[k].ans && plain(S.typed[k]) === S.typed[k] && plain(S.cells[k].ans) === S.typed[k]; }
  function markWord(wc) {
    var wrong = wc.filter(function (k) { return !K.cellOk(S.cells, k, S.typed) && !pending(k); });
    if (!wrong.length) return;
    wrong.forEach(function (k) { S.bad[k] = true; });
    note(wrong.length + " of " + wc.length + " squares " + (wrong.length > 1 ? "are" : "is") + " wrong (red). Tap a red square to change it.", false);
  }

  function backspace() {
    if (!S.typed[S.sel] || S.shown[S.sel] || lockedCell(S.sel)) step(-1);
    if (!S.shown[S.sel] && !lockedCell(S.sel)) { delete S.typed[S.sel]; delete S.bad[S.sel]; }
    S.buf = ""; after();
  }

  var DAK = { "か": "が", "き": "ぎ", "く": "ぐ", "け": "げ", "こ": "ご", "さ": "ざ", "し": "じ", "す": "ず", "せ": "ぜ", "そ": "ぞ",
    "た": "だ", "ち": "ぢ", "つ": "づ", "て": "で", "と": "ど", "は": "ば", "ひ": "び", "ふ": "ぶ", "へ": "べ", "ほ": "ぼ" };
  var HAN = { "ば": "ぱ", "び": "ぴ", "ぶ": "ぷ", "べ": "ぺ", "ぼ": "ぽ" };
  var SMALL = { "あ": "ぁ", "い": "ぃ", "う": "ぅ", "え": "ぇ", "お": "ぉ", "つ": "っ", "や": "ゃ", "ゆ": "ゅ", "よ": "ょ" };
  function invert(o) { var r = {}; Object.keys(o).forEach(function (k) { r[o[k]] = k; }); return r; }
  var UNDAK = invert(DAK), UNHAN = invert(HAN), UNSMALL = invert(SMALL);

  // ゛゜ and 小 change the letter just typed (or the selected square if it has one).
  function modify(kind) {
    var k = S.last && S.typed[S.last] ? S.last : (S.typed[S.sel] ? S.sel : null);
    if (!k || !S.typed[k] || S.shown[k] || lockedCell(k)) return;
    var c = S.typed[k], n = c;
    if (kind === "dak") {
      if (DAK[c]) n = DAK[c];             // か -> が
      else if (HAN[c]) n = HAN[c];        // ば -> ぱ
      else if (UNHAN[c]) n = UNDAK[UNHAN[c]] || UNHAN[c]; // ぱ -> は
      else if (UNDAK[c]) n = UNDAK[c];    // が -> か
    }
    if (kind === "small") n = SMALL[c] || UNSMALL[c] || c;
    setCell(k, n);
    var e = curEntry(), wc = K.wordCells(e);
    settle(e, k === wc[wc.length - 1]);
    after();
  }

  function after() {
    persist(); refresh();
    if (!$("coach").hidden && S.p.entries.some(wordDone)) $("coach").hidden = true;
    var on = $("c-" + S.sel.replace(",", "-"));
    if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
    if (K.isSolved(S.p, S.cells, S.typed)) finish();
  }

  // ---- kana keyboard ----
  var COLS = [
    "あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの",
    "はひふへほ", "まみむめも", "や ゆ よ", "らりるれろ", "わ ん を"
  ];
  function buildKbd() {
    var kb = $("kbd"); kb.innerHTML = "";
    for (var row = 0; row < 5; row++) for (var col = 0; col < 10; col++) {
      var ch = COLS[col][row];
      var b = btn(ch === " " ? "" : ch, ch === " " ? "blank" : "");
      if (ch !== " ") b.onclick = (function (c) { return function () { typeKana(c); }; })(ch);
      else b.tabIndex = -1;
      b.setAttribute("aria-label", ch === " " ? "" : ch);
      if (ch !== " ") b.innerHTML = esc(ch) + "<small>" + K.romaOf(ch) + "</small>";
      kb.appendChild(b);
    }
    [["⌫", backspace, "Delete"], ["゛ ゜", function () { modify("dak"); }, "Add dakuten"], ["小", function () { modify("small"); }, "Make small"],
     ["ー", function () { typeKana("ー"); }, "Long mark"], ["⇄", function () { flip(); }, "Switch across or down"]].forEach(function (f) {
      var b = btn(f[0], "fn"); b.onclick = f[1]; b.setAttribute("aria-label", f[2]); kb.appendChild(b);
    });
  }

  function flip() {
    if (Object.keys(S.cells[S.sel].words).length === 2) { S.dir = S.dir === "A" ? "D" : "A"; clearRomaji(); refresh(); }
  }

  // Physical keyboard: romaji letters become kana (kana level), arrows move, backspace deletes.
  document.addEventListener("keydown", function (ev) {
    if (!S || $("view-play").hidden || !$("done").hidden) return;
    if (ev.target === $("romaji-in")) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key;
    var moves = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };
    if (moves[k]) {
      ev.preventDefault();
      var cell = S.cells[S.sel], r = cell.r + moves[k][0], c = cell.c + moves[k][1];
      if (S.cells[r + "," + c]) { S.sel = r + "," + c; S.dir = moves[k][0] ? "D" : "A"; if (!S.cells[S.sel].words[S.dir]) S.dir = S.dir === "A" ? "D" : "A"; refresh(); }
      return;
    }
    if (k === "Backspace") { ev.preventDefault(); if (S.buf) { S.buf = S.buf.slice(0, -1); } else backspace(); return; }
    if (k === "Enter" && S.l.input === "kana") { ev.preventDefault(); if (/^nn?$/.test(S.buf)) { S.buf = ""; typeKana("ん"); } return; }
    if (S.l.input === "romaji") { if (/^[a-z'-]$/i.test(k)) { $("romaji-in").focus(); } return; }
    if (k.length === 1 && K.isKana(k)) { ev.preventDefault(); typeKana(K.kataToHira(k)); return; }
    if (/^[a-z'-]$/i.test(k)) {
      ev.preventDefault();
      var ch = k.toLowerCase(), extraN = S.autoN && ch === "n" && !/[なにぬねの]/.test(S.cells[S.sel].ans);
      S.autoN = false;
      if (extraN) return; // "honn": the first n already gave ん
      S.buf += ch;
      var ans = S.cells[S.sel].ans, wc = K.wordCells(curEntry());
      if (S.buf === "n") {
        // At the end of a word that ends in ん there is nothing to wait for; elsewhere wait: na, ni, nya ... or ん.
        if (ans === "ん" && S.sel === wc[wc.length - 1]) { S.buf = ""; S.autoN = true; typeKana("ん"); }
        return;
      }
      if (S.buf === "nn") return; // onna, konnichiwa: ん and then na, ni ...
      if (S.buf.slice(0, 2) === "nn") { typeKana("ん"); S.buf = S.buf.slice(1); }
      var kana = K.toKana(S.buf);
      if (/^こん(にち|ばん)は$/.test(curEntry().kana)) kana = kana.replace(/わ$/, "は"); // said "wa"
      if (/[a-z]/.test(kana)) { if (S.buf.length > 4) S.buf = ""; return; }
      S.buf = "";
      kana.split("").forEach(typeKana);
    }
  });

  // ---- romaji answer ----
  $("romaji-in").addEventListener("input", function () {
    var e = curEntry(), v = this.value.trim();
    note("", false);
    $("romaji-out").textContent = v ? K.fitRomaji(v, e.kana) : "";
  });
  $("romaji-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var e = curEntry(), v = $("romaji-in").value.trim();
    if (!v) return;
    var kana = K.fitRomaji(v, e.kana), short = kana !== e.kana && K.shortLong(v, e.kana, isWord);
    if (short) kana = e.kana;
    if (/[a-z]/i.test(kana) || kana.length !== e.kana.length) { $("romaji-out").textContent = ""; note(K.lengthHelp(v, e.kana), false); return; }
    var wrong = 0;
    K.wordCells(e).forEach(function (k, j) {
      var ok = K.cellMatches(kana[j], e.kana[j], j ? e.kana[j - 1] : null);
      if (!ok) wrong++;
      if (lockedCell(k)) return;
      setCell(k, kana[j]);
      if (!ok) S.bad[k] = true;
    });
    clearRomaji();
    if (wordDone(e)) { note(short ? "Right. In kana it has a long vowel: " + K.wordRomaji(e.kana) + "." : /^こん(にち|ばん)は$/.test(e.kana) ? "Right. The last kana は (ha) is said wa here." : "", true); nextOpenWord(); }
    else note('"' + v + '" doesn\'t fit here. ' + (wrong === kana.length ? "Try another word, or tap Show a kana." : (kana.length - wrong) + " of " + kana.length + " squares are right."), false);
    after();
  });

  // ---- hints ----
  $("hint-letter").onclick = function () {
    var wc = K.wordCells(curEntry());
    var k = !K.cellOk(S.cells, S.sel, S.typed) ? S.sel :
      wc.filter(function (x) { return !K.cellOk(S.cells, x, S.typed); })[0];
    if (!k) return;
    S.typed[k] = S.cells[k].ans; S.shown[k] = true; delete S.bad[k]; after();
  };
  $("hint-word").onclick = function () {
    var e = curEntry();
    K.wordCells(e).forEach(function (k, j) {
      if (!K.cellMatches(S.typed[k], e.kana[j], j ? e.kana[j - 1] : null)) { S.typed[k] = e.kana[j]; S.shown[k] = true; delete S.bad[k]; }
    });
    clearRomaji(); nextOpenWord(); after();
  };
  $("check").onclick = function () {
    var wrong = 0;
    Object.keys(S.cells).forEach(function (k) {
      if (S.typed[k] && !K.cellOk(S.cells, k, S.typed)) { S.bad[k] = true; wrong++; }
    });
    refresh();
    note(wrong ? wrong + " square" + (wrong > 1 ? "s are" : " is") + " wrong (red)." : "Everything so far is right.", !wrong);
  };
  $("clue-bar").onclick = flip;

  // ---- finished ----
  function finish() {
    var l = S.l, p = S.p, list = solvedList(l.id);
    if (list.indexOf(p.id) < 0) list.push(p.id);
    if (S.daily) { var d = save.daily[l.id] || (save.daily[l.id] = []); if (d.indexOf(S.daily) < 0) d.push(S.daily); }
    delete save.open[S.openKey];
    store(); updateStreak();
    // Anonymous count of finished puzzles (GoatCounter event; no personal data, silently skipped if blocked).
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: "solved-" + l.id + (S.daily ? "-daily" : ""), title: "Puzzle solved", event: true }); } catch (e) {}
    var hinted = Object.keys(S.shown).length;
    $("done-sub").textContent = p.entries.length + " words" + (hinted ? ", " + hinted + (hinted === 1 ? " square" : " squares") + " shown" : ", no hints") + ".";
    var up = nextUp();
    $("next-btn").textContent = up ? "Next: " + up.p.title : "All puzzles";
    var canSay = !!jaVoice();
    var ul = $("learned"); ul.innerHTML = "";
    p.entries.forEach(function (e) {
      var li = document.createElement("li");
      var sub = (e.written !== e.kana ? e.written + " · " : "") + K.wordRomaji(e.kana);
      li.innerHTML = '<span class="w">' + esc(e.kana) + "<small>" + esc(sub) + '</small></span><span class="m">' + esc(e.en) + "</span>";
      if (canSay) { var s = btn("🔊", "say"); s.setAttribute("aria-label", "Listen: " + K.wordRomaji(e.kana)); s.onclick = function () { say(e.written); }; li.appendChild(s); }
      ul.appendChild(li);
    });
    $("done").hidden = false;
    $("next-btn").focus({ preventScroll: true });
    document.querySelector(".done-card").scrollTop = 0;
  }
  // After the warm-up comes the Romaji step.
  function nextUp() {
    var lv = S.l.warmup ? "n5-romaji" : S.l.id, p = nextOpen(lv);
    return p && { lv: lv, p: p };
  }
  $("next-btn").onclick = function () {
    $("done").hidden = true;
    var up = nextUp();
    if (up) openPuzzle(up.lv, up.p.id, null); else renderList(S.l.id);
  };

  // Read a word aloud with the device's own Japanese voice. No voice, no button.
  function jaVoice() {
    try { return window.speechSynthesis.getVoices().filter(function (v) { return /^ja/i.test(v.lang); })[0]; } catch (e) { return null; }
  }
  try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) {} // some browsers load the list only after a first call
  function say(text) {
    var u = new window.SpeechSynthesisUtterance(text), v = jaVoice();
    u.lang = "ja-JP"; if (v) u.voice = v; u.rate = 0.85;
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  }
  $("done-home").onclick = function () { $("done").hidden = true; renderHome(); };
  $("home-btn").onclick = renderHome;
  $("back-btn").onclick = function () { if (S && (S.daily || S.l.warmup)) renderHome(); else if (S) renderList(S.l.id); else renderHome(); };
  document.querySelectorAll("[data-go=home]").forEach(function (b) { b.onclick = renderHome; });

  // ---- helpers ----
  function btn(text, cls) { var b = document.createElement("button"); b.type = "button"; b.textContent = text; if (cls) b.className = cls; return b; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  buildKbd();
  $("start-btn").textContent = "Loading…";
  fetch("puzzles.json").then(function (r) { return r.json(); }).then(function (d) { DATA = d; renderHome(); })
    .catch(function () { $("start-btn").textContent = "Reload the page"; $("start-btn").onclick = function () { location.reload(); }; $("levels").innerHTML = '<li class="level"><p>Puzzles could not load. Reload the page to try again.</p></li>'; });
})();
