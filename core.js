/* Kotoba Cross core logic: pure functions, shared by the app and the Node tests. */
(function (root) {
  "use strict";

  var LEVELS = [
    { id: "n5-start", jlpt: "N5", warmup: true, set: "n5-start", input: "romaji", clue: "en", name: "Warm-up", ja: "れんしゅう", desc: "" },
    { id: "n5-romaji", jlpt: "N5", step: 1, set: "n5-en", input: "romaji", clue: "en",
      name: "N5 · Romaji", ja: "ローマ字", desc: "Clues in English. Type romaji; it turns into kana." },
    { id: "n5-kana", jlpt: "N5", step: 2, set: "n5-en", input: "kana", clue: "en",
      name: "N5 · Kana", ja: "かな", desc: "The same words. Answer on a kana keyboard." },
    { id: "n5-kanji", jlpt: "N5", step: 3, set: "n5-kanji", input: "kana", clue: "ja",
      name: "N5 · Kanji reading", ja: "漢字よみ", desc: "Clues in kanji. Answer how they are read, in kana." },
    { id: "n4", jlpt: "N4", locked: true, name: "N4", ja: "準備中", desc: "Coming soon" },
    { id: "n3", jlpt: "N3", locked: true, name: "N3", ja: "準備中", desc: "Coming soon" },
    { id: "n2", jlpt: "N2", locked: true, name: "N2", ja: "準備中", desc: "Coming soon" },
    { id: "n1", jlpt: "N1", locked: true, name: "N1", ja: "準備中", desc: "Coming soon" }
  ];

  // ---- kana conversion -------------------------------------------------
  var BASE = {
    a: "あ", i: "い", u: "う", e: "え", o: "お",
    ka: "か", ki: "き", ku: "く", ke: "け", ko: "こ", ga: "が", gi: "ぎ", gu: "ぐ", ge: "げ", go: "ご",
    sa: "さ", si: "し", shi: "し", su: "す", se: "せ", so: "そ", za: "ざ", zi: "じ", ji: "じ", zu: "ず", ze: "ぜ", zo: "ぞ",
    ta: "た", ti: "ち", chi: "ち", tu: "つ", tsu: "つ", te: "て", to: "と", da: "だ", di: "ぢ", du: "づ", de: "で", do: "ど",
    na: "な", ni: "に", nu: "ぬ", ne: "ね", no: "の",
    ha: "は", hi: "ひ", hu: "ふ", fu: "ふ", he: "へ", ho: "ほ", ba: "ば", bi: "び", bu: "ぶ", be: "べ", bo: "ぼ",
    pa: "ぱ", pi: "ぴ", pu: "ぷ", pe: "ぺ", po: "ぽ",
    ma: "ま", mi: "み", mu: "む", me: "め", mo: "も", ya: "や", yu: "ゆ", yo: "よ",
    ra: "ら", ri: "り", ru: "る", re: "れ", ro: "ろ", wa: "わ", wo: "を", nn: "ん", "n'": "ん",
    xa: "ぁ", xi: "ぃ", xu: "ぅ", xe: "ぇ", xo: "ぉ", xya: "ゃ", xyu: "ゅ", xyo: "ょ", xtu: "っ", xtsu: "っ",
    la: "ぁ", li: "ぃ", lu: "ぅ", le: "ぇ", lo: "ぉ", lya: "ゃ", lyu: "ゅ", lyo: "ょ", ltu: "っ",
    sha: "しゃ", shu: "しゅ", sho: "しょ", she: "しぇ", cha: "ちゃ", chu: "ちゅ", cho: "ちょ", che: "ちぇ",
    ja: "じゃ", ju: "じゅ", jo: "じょ", je: "じぇ", jya: "じゃ", jyu: "じゅ", jyo: "じょ",
    tsa: "つぁ", fa: "ふぁ", fi: "ふぃ", fe: "ふぇ", fo: "ふぉ", ti_: "", "-": "ー"
  };
  delete BASE.ti_;
  ["k", "g", "s", "z", "t", "d", "n", "h", "b", "p", "m", "r", "c"].forEach(function (c) {
    var i = c === "c" ? "ち" : BASE[c + "i"];
    if (!i) return;
    BASE[c + "ya"] = i + "ゃ"; BASE[c + "yu"] = i + "ゅ"; BASE[c + "yo"] = i + "ょ";
  });
  var MAXLEN = 4;

  function toKana(input) {
    var s = String(input || "").toLowerCase().replace(/[āâ]/g, "aa").replace(/[īî]/g, "ii")
      .replace(/[ūû]/g, "uu").replace(/[ēê]/g, "ee").replace(/[ōô]/g, "ou").replace(/\s+/g, "");
    var out = "", i = 0;
    while (i < s.length) {
      var ch = s[i], nx = s[i + 1];
      // small tsu: doubled consonant (not n), or "tch"
      if (nx && ch === nx && /[bcdfghjkmpqrstvwxyz]/.test(ch)) { out += "っ"; i++; continue; }
      if (ch === "t" && nx === "c" && s[i + 2] === "h") { out += "っ"; i++; continue; }
      // "nn": one ん; keep the second n when a vowel or y follows (konnichiwa, onna)
      if (ch === "n" && nx === "n") {
        out += "ん"; i += /[aiueoy]/.test(s[i + 2] || "") ? 1 : 2; continue;
      }
      // shimbun, sampo: m before b or p is ん
      if (ch === "m" && nx && /[bp]/.test(nx)) { out += "ん"; i++; continue; }
      // n before a consonant (not y) or at the end
      if (ch === "n" && (nx === undefined || (/[bcdfghjklmnpqrstvwxz]/.test(nx) && nx !== "n"))) {
        out += "ん"; i++; continue;
      }
      var hit = false;
      for (var L = MAXLEN; L >= 1; L--) {
        var part = s.substr(i, L);
        if (Object.prototype.hasOwnProperty.call(BASE, part)) { out += BASE[part]; i += L; hit = true; break; }
      }
      if (!hit) { out += ch; i++; }
    }
    return out;
  }

  function kataToHira(s) {
    return String(s).replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
  }
  function isKana(c) { return /^[ぁ-ゖァ-ヺー]$/.test(c); }

  var VOWEL = {};
  "あかさたなはまやらわがざだばぱぁゃ".split("").forEach(function (c) { VOWEL[c] = "あ"; });
  "いきしちにひみりぎじぢびぴぃ".split("").forEach(function (c) { VOWEL[c] = "い"; });
  "うくすつぬふむゆるぐずづぶぷぅゅ".split("").forEach(function (c) { VOWEL[c] = "う"; });
  "えけせてねへめれげぜでべぺぇ".split("").forEach(function (c) { VOWEL[c] = "え"; });
  "おこそとのほもよろをごぞどぼぽぉょ".split("").forEach(function (c) { VOWEL[c] = "お"; });

  // Does the letter typed in a square match the answer? Katakana and hiragana count as the same;
  // a long mark ー also matches the vowel it stands for.
  function cellMatches(typed, answer, prev) {
    if (!typed) return false;
    var t = kataToHira(typed), a = kataToHira(answer);
    if (t === a) return true;
    if (a === "ー") return t === "ー" || (prev && VOWEL[kataToHira(prev)] === t);
    return false;
  }

  // Hepburn-ish romaji for one kana square, shown as a helper on the Romaji level.
  var ROMA = {};
  Object.keys(BASE).forEach(function (k) {
    var v = BASE[k];
    if (v.length === 1 && !ROMA[v] && !/^[xl]/.test(k) && k !== "n'" && k !== "si" && k !== "ti" && k !== "tu" && k !== "hu" && k !== "zi" && k !== "di" && k !== "du")
      ROMA[v] = k;
  });
  ROMA["ん"] = "n"; ROMA["っ"] = "·"; ROMA["ゃ"] = "ya"; ROMA["ゅ"] = "yu"; ROMA["ょ"] = "yo"; ROMA["ぢ"] = "ji"; ROMA["づ"] = "zu"; ROMA["を"] = "o";
  function romaOf(kana) { return ROMA[kataToHira(kana)] || ""; }

  // Whole-word romaji, used to show the answer after solving (e.g. ゆうびんきょく -> yuubinkyoku).
  function wordRomaji(kana) {
    if (/^こん(にち|ばん)は$/.test(kana)) return kana === "こんにちは" ? "konnichiwa" : "konbanwa"; // は said "wa"
    var k = kataToHira(kana), out = "";
    for (var i = 0; i < k.length; i++) {
      var c = k[i], n = k[i + 1];
      if (c === "っ") { var r = n ? romaOf(n) : ""; out += r ? (r.indexOf("ch") === 0 ? "t" : r[0]) : ""; continue; }
      if (n && /[ゃゅょ]/.test(n) && VOWEL[c] === "い") {
        var base = romaOf(c), y = romaOf(n);
        out += (/^(sh|ch|j)/.test(base) ? base.replace(/i$/, "") + y.slice(1) : base.replace(/i$/, "") + y);
        i++; continue;
      }
      if (c === "ん" && n && /[あいうえおやゆよ]/.test(n)) { out += "n'"; continue; }
      out += romaOf(c);
    }
    return out;
  }

  // Romaji typed for a whole word -> kana for its squares. Particles and long vowels are forgiven:
  // "konnichiwa" fits こんにちは, "o" fits を, "oo"/"ou" both fit a long お.
  var WA = /^(こんにち|こんばん|では|それで)は?$/; // words whose は is said "wa"
  var SWAP = { "お": "を", "ず": "づ", "じ": "ぢ" };
  // "kinyoubi" reads as きにょうび letter by letter, but it is how most people write きんようび (kin'youbi).
  function bare(s) {
    return String(s || "").toLowerCase().replace(/[āâ]/g, "aa").replace(/[īî]/g, "ii").replace(/[ūû]/g, "uu")
      .replace(/[ēê]/g, "ee").replace(/[ōô]/g, "ou").replace(/['’\s-]/g, "");
  }
  // The same word with every double letter and long o/u made single: obento = obentou, konichiwa = konnichiwa.
  function squeeze(s) { return bare(s).replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u"); }
  function squeezeAll(s) { return squeeze(s).replace(/([a-z])\1+/g, "$1").replace(/tch/g, "ch"); }
  // "obento", "ryori", "suiyobi": long o/u left short, as most people write them. Not when it spells another word (koko / koukou).
  function shortLong(input, answer, isWord) {
    var a = kataToHira(answer), k = toKana(input);
    return k.length < a.length && squeeze(input) === squeeze(wordRomaji(a)) && !(isWord && isWord(k));
  }
  // Why a typed word has the wrong number of kana, in words a beginner can read.
  function lengthHelp(input, answer) {
    var k = toKana(input), t = '"' + input.trim() + '"', n = answer.length;
    if (/[a-z]/i.test(k)) return t + " can't be written in kana. Type the Japanese word, like neko for cat.";
    if (squeezeAll(input) === squeezeAll(wordRomaji(answer))) return "Very close. Check double letters (nn, kk, tt) and long vowels (ou, uu, aa, ii, ee) in " + t + ".";
    return t + " makes " + k.length + " kana. This word has " + n + ".";
  }
  function fitRomaji(input, answer) {
    var k = toKana(input), a = kataToHira(answer);
    if (k === a) return k;
    if (/ん[あいうえおやゆよ]/.test(a) && bare(input) === bare(wordRomaji(a))) return a;
    if (k.length === a.length) {
      var out = "";
      for (var i = 0; i < k.length; i++) {
        if (k[i] === a[i] || SWAP[k[i]] === a[i] || (k[i] === "わ" && a[i] === "は" && WA.test(a)) || (k[i] === "え" && a === "へ") || ((k[i] === "お" || k[i] === "う") && (a[i] === "お" || a[i] === "う") && i > 0 && VOWEL[a[i - 1]] === "お")) out += a[i];
        else out += k[i];
      }
      return out;
    }
    return k;
  }

  // ---- puzzles ---------------------------------------------------------
  function buildGrid(p) {
    var cells = {}, i, e;
    for (i = 0; i < p.entries.length; i++) {
      e = p.entries[i];
      for (var j = 0; j < e.kana.length; j++) {
        var r = e.dir === "A" ? e.row : e.row + j, c = e.dir === "A" ? e.col + j : e.col;
        var key = r + "," + c;
        if (!cells[key]) cells[key] = { r: r, c: c, ans: e.kana[j], words: {} };
        if (cells[key].ans !== e.kana[j]) throw new Error("clash at " + key);
        cells[key].words[e.dir] = i;
        if (j === 0) cells[key].num = e.n;
      }
    }
    return cells;
  }

  function wordCells(entry) {
    var out = [];
    for (var j = 0; j < entry.kana.length; j++)
      out.push(entry.dir === "A" ? entry.row + "," + (entry.col + j) : (entry.row + j) + "," + entry.col);
    return out;
  }

  // Is the letter in one square right? Looks at the letter before it in both directions (for ー).
  function cellOk(cells, k, typed) {
    var cell = cells[k], left = cells[cell.r + "," + (cell.c - 1)], up = cells[(cell.r - 1) + "," + cell.c];
    return cellMatches(typed[k], cell.ans, left && left.ans) || cellMatches(typed[k], cell.ans, up && up.ans);
  }
  function isSolved(p, cells, typed) {
    return Object.keys(cells).every(function (k) { return cellOk(cells, k, typed); });
  }

  // Friendlier order than the file order: everyday words first, dates and counters last in each round.
  var THEMES = ["Food & shopping", "Family & people", "Home & things", "School", "Nature", "Town", "Clothes", "Questions", "Adjectives", "Verbs", "Mix", "Time", "Numbers"];
  function playOrder(set) {
    function key(p) {
      var m = /^(.*?)\s*(\d+)?$/.exec(p.title || ""), t = THEMES.indexOf(m[1]);
      return (+m[2] || 0) * 100 + (t < 0 ? 50 : t);
    }
    return set.slice().sort(function (x, y) { return key(x) - key(y) || x.id - y.id; });
  }

  // Same puzzle for everyone on a given day (JST date string YYYY-MM-DD), different per level.
  function dailyIndex(dateStr, levelId, n) {
    var s = dateStr + "|" + levelId, h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h % n;
  }
  function jstDate(now) {
    var d = new Date((now || Date.now()) + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
  function prevDate(dateStr) {
    var d = new Date(dateStr + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  // Days in a row ending today (or yesterday, if today is not done yet).
  function streak(doneDates, today) {
    var set = {}; (doneDates || []).forEach(function (d) { set[d] = 1; });
    var d = set[today] ? today : prevDate(today), n = 0;
    while (set[d]) { n++; d = prevDate(d); }
    return n;
  }

  var api = { LEVELS: LEVELS, toKana: toKana, kataToHira: kataToHira, isKana: isKana, cellMatches: cellMatches,
    romaOf: romaOf, fitRomaji: fitRomaji, shortLong: shortLong, lengthHelp: lengthHelp, wordRomaji: wordRomaji, buildGrid: buildGrid, wordCells: wordCells, isSolved: isSolved, cellOk: cellOk, playOrder: playOrder,
    dailyIndex: dailyIndex, jstDate: jstDate, streak: streak };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KC = api;
})(this);
