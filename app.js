/* Kotoba Cross app: screens, input and saved progress. Logic that can be tested lives in core.js. */
(function () {
  "use strict";
  var K = window.KC;
  var KEY = "kotoba-cross-v1";
  var $ = function (id) { return document.getElementById(id); };

  // ---- saved progress (this device only) ----
  var save = { solved: {}, daily: {}, open: {} };
  try { var raw = localStorage.getItem(KEY); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) {}
  function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function solvedList(lv) { return save.solved[lv] || (save.solved[lv] = []); }
  function allDailyDates() {
    var out = [];
    Object.keys(save.daily).forEach(function (k) { out = out.concat(save.daily[k]); });
    return out;
  }

  var DATA = null, S = null; // S = state of the open puzzle
  var levelById = {};
  K.LEVELS.forEach(function (l) { levelById[l.id] = l; });

  function show(view) {
    ["home", "list", "play"].forEach(function (v) { $("view-" + v).hidden = v !== view; });
    window.scrollTo(0, 0);
  }

  function updateStreak() {
    var n = K.streak(allDailyDates(), K.jstDate());
    $("streak").textContent = n ? n + "-day streak" : "Daily puzzle: not yet";
  }

  // ---- home ----
  function renderHome() {
    updateStreak();
    var ol = $("levels"); ol.innerHTML = "";
    var today = K.jstDate();
    K.LEVELS.forEach(function (l) {
      var li = document.createElement("li");
      li.className = "level" + (l.locked ? " locked" : "");
      var badge = '<div class="badge">' + l.jlpt + (l.step ? "<small>step " + l.step + "</small>" : "") + "</div>";
      var head = "<h3>" + esc(l.name) + "<span>" + esc(l.ja) + "</span></h3><p>" + esc(l.desc) + "</p>";
      li.innerHTML = badge + head;
      if (!l.locked) {
        var set = DATA.sets[l.set], doneToday = (save.daily[l.id] || []).indexOf(today) >= 0;
        var acts = document.createElement("div"); acts.className = "acts";
        var d = btn(doneToday ? "Today's puzzle ✓" : "Today's puzzle", "pill solid" + (doneToday ? " done-today" : ""));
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
    $("list-title").textContent = l.name;
    var box = $("nums"); box.innerHTML = "";
    set.forEach(function (p) {
      var b = btn(String(p.id), solved.indexOf(p.id) >= 0 ? "solved" : (save.open[lv + ":" + p.id] ? "started" : ""));
      b.title = p.title;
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
    $("play-title").textContent = (dailyDate ? "Today · " : "No. " + p.id + " · ") + l.name;
    $("romaji-form").hidden = l.input !== "romaji";
    $("kbd").hidden = l.input !== "kana";
    $("romaji-msg").textContent = ""; $("romaji-in").value = ""; $("romaji-out").textContent = "";
    $("clues-box").open = false;
    var first = p.entries[0];
    S.dir = first.dir; S.sel = first.row + "," + first.col;
    buildGridDom(); renderClueList(); refresh();
    show("play");
  }

  function buildGridDom() {
    var g = $("grid"); g.innerHTML = "";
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

  function curEntry() {
    var cell = S.cells[S.sel];
    var i = cell.words[S.dir];
    if (i === undefined) { S.dir = S.dir === "A" ? "D" : "A"; i = cell.words[S.dir]; }
    return S.p.entries[i];
  }

  function tapCell(k) {
    if (S.sel === k && Object.keys(S.cells[k].words).length === 2) S.dir = S.dir === "A" ? "D" : "A";
    S.sel = k; S.buf = ""; S.last = null; refresh();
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
        b.onclick = function () { S.dir = e.dir; S.sel = e.row + "," + e.col; refresh(); $("clue-bar").scrollIntoView({ block: "nearest" }); };
        li.appendChild(b); ol.appendChild(li);
      });
    });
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
        S.sel = wc.filter(function (k) { return !S.typed[k]; })[0] || wc[0];
        return;
      }
    }
  }

  function typeKana(ch) {
    var wc = K.wordCells(curEntry()), i = wc.indexOf(S.sel);
    setCell(S.sel, ch);
    if (i < wc.length - 1) S.sel = wc[i + 1];
    else if (wordDone(curEntry())) nextOpenWord();
    after();
  }

  function backspace() {
    if (S.typed[S.sel] && !S.shown[S.sel]) { delete S.typed[S.sel]; }
    else { step(-1); if (!S.shown[S.sel]) delete S.typed[S.sel]; }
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
    if (!k || !S.typed[k] || S.shown[k]) return;
    var c = S.typed[k], n = c;
    if (kind === "dak") {
      if (DAK[c]) n = DAK[c];             // か -> が
      else if (HAN[c]) n = HAN[c];        // ば -> ぱ
      else if (UNHAN[c]) n = UNDAK[UNHAN[c]] || UNHAN[c]; // ぱ -> は
      else if (UNDAK[c]) n = UNDAK[c];    // が -> か
    }
    if (kind === "small") n = SMALL[c] || UNSMALL[c] || c;
    setCell(k, n); after();
  }

  function after() {
    persist(); refresh();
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
      kb.appendChild(b);
    }
    [["⌫", backspace, "Delete"], ["゛ ゜", function () { modify("dak"); }, "Add dakuten"], ["小", function () { modify("small"); }, "Make small"],
     ["ー", function () { typeKana("ー"); }, "Long mark"], ["⇄", function () { flip(); }, "Switch across or down"]].forEach(function (f) {
      var b = btn(f[0], "fn"); b.onclick = f[1]; b.setAttribute("aria-label", f[2]); kb.appendChild(b);
    });
  }

  function flip() {
    if (Object.keys(S.cells[S.sel].words).length === 2) { S.dir = S.dir === "A" ? "D" : "A"; refresh(); }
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
    if (S.l.input === "romaji") { if (/^[a-z'-]$/i.test(k)) { $("romaji-in").focus(); } return; }
    if (k.length === 1 && K.isKana(k)) { ev.preventDefault(); typeKana(K.kataToHira(k)); return; }
    if (/^[a-z'-]$/i.test(k)) {
      ev.preventDefault();
      S.buf += k.toLowerCase();
      if (/n$/.test(S.buf) && !/nn$/.test(S.buf)) return; // wait: na, ni, nya ... or ん
      var kana = K.toKana(S.buf);
      if (/[a-z]/.test(kana)) { if (S.buf.length > 4) S.buf = ""; return; }
      S.buf = "";
      kana.split("").forEach(typeKana);
    }
  });

  // ---- romaji answer ----
  $("romaji-in").addEventListener("input", function () {
    var e = curEntry(), v = this.value.trim();
    $("romaji-out").textContent = v ? K.fitRomaji(v, e.kana) : "";
    $("romaji-msg").textContent = "";
  });
  $("romaji-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var e = curEntry(), v = $("romaji-in").value.trim();
    if (!v) return;
    var kana = K.fitRomaji(v, e.kana);
    if (/[a-z]/i.test(kana)) { $("romaji-msg").textContent = "Some letters don't make kana yet: " + kana; return; }
    if (kana.length !== e.kana.length) {
      $("romaji-msg").textContent = kana + " is " + kana.length + " kana, but this word needs " + e.kana.length + ". Long vowels count: とう = tou.";
      return;
    }
    K.wordCells(e).forEach(function (k, j) { setCell(k, kana[j]); });
    $("romaji-in").value = ""; $("romaji-out").textContent = "";
    if (wordDone(e)) { $("romaji-msg").textContent = ""; nextOpenWord(); }
    else $("romaji-msg").textContent = "Not quite. Try again, or tap Check.";
    after();
  });

  // ---- hints ----
  $("hint-letter").onclick = function () {
    var wc = K.wordCells(curEntry());
    var k = !K.cellMatches(S.typed[S.sel], S.cells[S.sel].ans) ? S.sel :
      wc.filter(function (x) { return !K.cellMatches(S.typed[x], S.cells[x].ans); })[0];
    if (!k) return;
    S.typed[k] = S.cells[k].ans; S.shown[k] = true; delete S.bad[k]; after();
  };
  $("hint-word").onclick = function () {
    var e = curEntry();
    K.wordCells(e).forEach(function (k, j) {
      if (!K.cellMatches(S.typed[k], e.kana[j], j ? e.kana[j - 1] : null)) { S.typed[k] = e.kana[j]; S.shown[k] = true; delete S.bad[k]; }
    });
    after();
  };
  $("check").onclick = function () {
    var wrong = 0;
    Object.keys(S.cells).forEach(function (k) {
      if (S.typed[k] && !K.cellMatches(S.typed[k], S.cells[k].ans)) { S.bad[k] = true; wrong++; }
    });
    refresh();
    if (S.l.input === "romaji") $("romaji-msg").textContent = wrong ? wrong + " square" + (wrong > 1 ? "s are" : " is") + " wrong (red)." : "Everything so far is right.";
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
    $("done-sub").textContent = p.entries.length + " words" + (hinted ? ", " + hinted + " letters shown" : ", no hints") + ".";
    var ul = $("learned"); ul.innerHTML = "";
    p.entries.forEach(function (e) {
      var li = document.createElement("li");
      var sub = (e.written !== e.kana ? e.written + " · " : "") + K.wordRomaji(e.kana);
      li.innerHTML = '<span class="w">' + esc(e.kana) + "<small>" + esc(sub) + '</small></span><span class="m">' + esc(e.en) + "</span>";
      ul.appendChild(li);
    });
    $("done").hidden = false;
    $("next-btn").focus();
  }
  $("next-btn").onclick = function () {
    $("done").hidden = true;
    var l = S.l, set = DATA.sets[l.set], solved = solvedList(l.id);
    var next = set.filter(function (x) { return solved.indexOf(x.id) < 0; })[0];
    if (next) openPuzzle(l.id, next.id, null); else renderList(l.id);
  };
  $("done-home").onclick = function () { $("done").hidden = true; renderHome(); };
  $("home-btn").onclick = renderHome;
  $("back-btn").onclick = function () { if (S && S.daily) renderHome(); else if (S) renderList(S.l.id); else renderHome(); };
  document.querySelectorAll("[data-go=home]").forEach(function (b) { b.onclick = renderHome; });

  // ---- helpers ----
  function btn(text, cls) { var b = document.createElement("button"); b.type = "button"; b.textContent = text; if (cls) b.className = cls; return b; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  buildKbd();
  $("levels").innerHTML = '<li class="level"><p>Loading puzzles…</p></li>';
  fetch("puzzles.json").then(function (r) { return r.json(); }).then(function (d) { DATA = d; renderHome(); })
    .catch(function () { $("levels").innerHTML = '<li class="level"><p>Puzzles could not load. Reload the page to try again.</p></li>'; });
})();
