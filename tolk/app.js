"use strict";
const $ = id => document.getElementById(id);
const store = {get(k, d){ try { return JSON.parse(localStorage.getItem("tolk-" + k)) ?? d; } catch(e){ return d; } }, set(k, v){ try { localStorage.setItem("tolk-" + k, JSON.stringify(v)); } catch(e){} }};
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
function tell(node, text, err){ node.textContent = text; node.hidden = false; node.classList.toggle("err", !!err); }

const WHY = {
  "not-allowed": "Mikrofonen har ikke fået lov. Tillad den for Safari, eller skriv i feltet.",
  "service-not-allowed": "Slå Siri eller Diktering til i Indstillinger, eller skriv i feltet.",
  "language-not-supported": "Telefonen kan ikke genkende det sprog. Skriv i feltet i stedet.",
  "no-speech": "Jeg hørte ikke noget. Tryk, og prøv igen.",
  "network": "Talegenkendelsen kræver net lige nu. Skriv i feltet i stedet.",
  "audio-capture": "Der er ingen mikrofon at lytte med. Skriv i feltet i stedet.",
  "deaf": "Safari lytter ikke længere. Tryk i skrivefeltet, og brug mikrofonen på tastaturet, eller luk Safari helt, og åbn igen.",
  "webapp": "Dansk tale er spærret, når ikonet åbner som webapp. Brug mikrofonen på tastaturet.",
  "unsupported": "Denne browser har ingen talegenkendelse. Skriv i feltet i stedet.",
  "stopped": ""
};
const why = e => e.code in WHY ? WHY[e.code] : "Det gik galt. Prøv igen.";

/* ---------- Skærme og ordbog ---------- */
let have = false;
function go(name){
  speech.stop();
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== name;
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll("[data-home]")) b.onclick = () => go("home");
$("webapp").hidden = !speech.standalone;

/* ---------- Fremmedsprog ---------- */
const LANGS = {
  en: {name: "engelsk", your: "engelske", voice: "Engelsk stemme", speak: "Speak English", to: "becomes Danish", live: "Listening…", wait: "One moment…", known: "Understood as: ", hello: "Hello, it's lovely to talk with you."},
  ru: {name: "russisk", your: "russiske", voice: "Russisk stemme", speak: "Говорите по-русски", to: "перевод на датский", live: "Слушаю…", wait: "Минутку…", known: "Понято как: ", hello: "Здравствуйте, очень приятно с вами поговорить."}
};
let fx = store.get("lang", "en"); if (!LANGS[fx]) fx = "en";
// Omtrentlig udtale med danske bogstaver. Trykket på ordet kan ikke ses af stavningen.
const ROMAN = {а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "jo", ж: "zj", з: "z", и: "i", й: "j", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "tj", ш: "sj", щ: "sjtj", ъ: "", ы: "y", ь: "", э: "e", ю: "ju", я: "ja"};
const roman = s => s.replace(/[а-яё]/gi, (c, i) => {
  const low = c.toLowerCase(), prev = (s[i - 1] || " ").toLowerCase();
  const r = low === "е" && !/[бвгджзйклмнпрстфхцчшщ]/.test(prev) ? "je" : ROMAN[low];
  return c === low ? r : r.charAt(0).toUpperCase() + r.slice(1);
});
const romanOf = (text, lang) => lang === "ru" ? roman(text) : "";
function showLang(){
  const L = LANGS[fx];
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === fx);
  for (const n of document.querySelectorAll("[data-fx]")) n.textContent = L[n.dataset.fx];
  const m = document.querySelector("[data-mic=fx]"); m.lang = fx; m.children[0].textContent = L.speak; m.children[1].textContent = L.to;
  for (const id of ["qEn", "heard", "ans"]) $(id).lang = fx;
  $("tMic").textContent = "Sig det på " + L.name; $("ans").placeholder = "Skriv eller diktér på " + L.name;
  dir = "da"; turns = []; showDir(); fillVoices(); mine = store.get(mineKey(), []); checkEngine();
}
for (const b of document.querySelectorAll("[data-lang]")) b.onclick = () => { if (getting || b.dataset.lang === fx) return; fx = b.dataset.lang; store.set("lang", fx); showLang(); };

let getting = null;
async function checkEngine(){
  const lang = fx, left = await translator.missing(lang).catch(() => 1);
  if (lang !== fx) return;
  have = speech.builtin = !left; $("get").hidden = have; $("getMsg").hidden = $("bar").hidden = true;
  $("getHead").textContent = `Hent ${LANGS[fx].name} først.`; $("mb").textContent = Math.max(1, Math.round(left / 1e6));
  if (have) translator.warm().catch(() => {});
}
function fetchEngine(){
  return getting ||= (async () => {
    $("getBtn").disabled = true; $("bar").hidden = false; tell($("getMsg"), "Henter. Hold appen åben.");
    try {
      await translator.download(fx, p => { $("bar").value = p; });
      await translator.warm();
      have = speech.builtin = true; $("get").hidden = true;
    } catch(e){ tell($("getMsg"), "Det lykkedes ikke. Tjek nettet, og tryk igen, så fortsætter den.", true); }
    $("getBtn").disabled = false; getting = null;
  })();
}
$("getBtn").onclick = fetchEngine;

/* ---------- Dialog ---------- */
let turns = [], dir = "da";
function showDir(){ $("typeDir").textContent = dir === "da" ? "DA → " + fx.toUpperCase() : fx.toUpperCase() + " → DA"; $("typed").lang = dir; }
$("typeDir").onclick = () => { dir = dir === "da" ? fx : "da"; showDir(); };
$("goDialog").onclick = () => {
  speech.unlock();
  if (!have){ $("get").scrollIntoView({block: "center"}); if (!getting) tell($("getMsg"), "Dialog har brug for oversætteren. Hent den her først."); return; }
  ear.load().catch(() => {}); go("dialog"); drawLog();
};
$("clear").onclick = () => { speech.stop(); turns = []; drawLog(); tell($("dMsg"), ""); };

function drawLog(){
  const log = $("log"); log.replaceChildren();
  if (!turns.length){ log.append(el("p", {className: "empty muted", textContent: "Tryk på dit sprog, og tal. Oversættelsen bliver læst højt for den anden."})); return; }
  for (const t of turns){
    const big = el("p", {className: "dst", lang: t.to, textContent: t.dst});
    const save = el("button", {textContent: isMine(t) ? "Gemt til Solo" : "Gem til Solo", disabled: isMine(t)});
    save.onclick = () => { addMine(t.from === "da" ? t.src : t.dst, t.from === "da" ? t.dst : t.src); save.textContent = "Gemt til Solo"; save.disabled = true; };
    log.append(el("article", {className: "turn " + (t.from === "da" ? "da" : "en")},
      el("p", {className: "src", lang: t.from, textContent: t.src}), big,
      ...(t.to === "ru" ? [el("p", {className: "rom", textContent: roman(t.dst)})] : []),
      ...(t.back ? [el("p", {className: "chk", lang: t.from, textContent: (t.from === "da" ? "Forstås som: " : LANGS[t.from].known) + t.back})] : []),
      el("div", {className: "acts"},
        el("button", {textContent: "Hør igen", onclick: () => speech.say(t.dst, t.to)}),
        el("button", {textContent: "Vis stort", onclick: () => { $("big").textContent = t.dst; $("big").lang = t.to; $("big").className = t.from === "da" ? "da" : "en"; $("big").hidden = false; $("big").focus(); }}),
        el("button", {textContent: "Ret", onclick: () => { dir = t.from; showDir(); $("typed").value = t.src; $("typed").focus(); }}), save)));
  }
  log.scrollTop = log.scrollHeight;
}
$("big").onclick = () => { $("big").hidden = true; };
async function turn(text, from){
  const to = from === "da" ? fx : "da", src = translator.punctuate(text, from);
  tell($("dMsg"), "Oversætter…");
  try {
    const dst = await translator.translate(src, from, to);
    const t = {from, to, src, dst, back: ""}; turns.push(t);
    drawLog(); tell($("dMsg"), "");
    speech.say(dst, to);
    const back = await translator.translate(dst, to, from).catch(() => "");
    if (back && !same(back, src) && turns.includes(t)){ t.back = back; drawLog(); }
  } catch(e){ tell($("dMsg"), "Oversættelsen gik galt. Prøv igen.", true); }
}
const same = (a, b) => words(a, "da").join(" ") === words(b, "da").join(" ");
for (const b of document.querySelectorAll("[data-mic]")) b.onclick = async () => {
  const lang = b.dataset.mic === "da" ? "da" : fx, on = speech.active();
  if (on) return on.finish();
  const L = lang === "da" ? {speak: "Tal dansk", live: "Lytter…", wait: "Øjeblik…"} : LANGS[lang];
  try {
    const [text] = await speech.listen(lang, {
      onstate: (s, v) => {
        if (s === "level") return b.style.setProperty("--level", v);
        b.classList.toggle("live", s === "live"); b.style.removeProperty("--level");
        b.firstElementChild.textContent = s === "live" ? L.live : s === "wait" || s === "think" ? L.wait : L.speak; },
      ontext: t => tell($("dMsg"), t)
    });
    await turn(text, lang);
  } catch(e){ dir = lang; showDir(); if (why(e)) tell($("dMsg"), why(e), true); if (e.code === "webapp" || e.code === "unsupported") $("typed").focus(); }
};
$("typeForm").onsubmit = e => { e.preventDefault(); const t = $("typed").value; if (!t.trim()) return; speech.unlock(); $("typed").value = ""; $("typed").blur(); turn(t, dir); };

/* ---------- Solo ---------- */
let level = store.get("level", "repeat"), scores = store.get("scores", {}), mine = [];
const mineKey = () => fx === "en" ? "mine" : "mine-" + fx;
const PASS = 0.85, MINE = "Dine egne sætninger";
const isMine = t => mine.some(([d]) => d === (t.from === "da" ? t.src : t.dst));
function addMine(da, en){ if (!mine.some(m => m[0] === da)){ mine.push([da, en]); store.set(mineKey(), mine); } }
const skey = p => (fx === "en" ? "" : fx + "|") + level + "|" + p[0];
const done = list => list.filter(p => (scores[skey(p)] || 0) >= PASS).length;

$("goSolo").onclick = () => { speech.unlock(); if (have) ear.load().catch(() => {}); go("solo"); drawSolo(); };
for (const b of document.querySelectorAll("[data-level]")) b.onclick = () => { level = b.dataset.level; store.set("level", level); drawSolo(); };
function drawSolo(){
  for (const b of document.querySelectorAll("[data-level]")) b.setAttribute("aria-pressed", b.dataset.level === level);
  $("levelHelp").textContent = level === "repeat" ? `Du ser og hører sætningen på ${LANGS[fx].name} og siger den efter.` : `Du ser kun sætningen på dansk og siger den på ${LANGS[fx].name}.`;
  $("themes").replaceChildren(...Object.entries({...THEMES[fx], ...(mine.length ? {[MINE]: mine} : {})}).map(([name, list]) =>
    el("button", {onclick: () => startTrain(name, list)}, name, el("span", {textContent: `${done(list)} af ${list.length}`}))));
  $("mine").replaceChildren(...mine.map((m, i) => el("li", {}, el("div", {}, m[0], el("br"), el("span", {className: "muted", lang: fx, textContent: m[1]})),
    el("button", {textContent: "Slet", ariaLabel: "Slet " + m[0], onclick: () => { mine.splice(i, 1); store.set(mineKey(), mine); drawSolo(); }}))));
}
$("ownForm").onsubmit = async e => {
  e.preventDefault();
  const da = translator.punctuate($("own").value, "da"); if (!da) return;
  if (!have) return tell($("ownMsg"), "Hent oversætteren på forsiden først.", true);
  try { addMine(da, await translator.translate(da, "da", fx)); $("own").value = ""; $("ownMsg").hidden = true; drawSolo(); }
  catch(err){ tell($("ownMsg"), "Oversættelsen gik galt. Prøv igen.", true); }
};

let set = [], at = 0, shown = false;
function startTrain(name, list){
  // De sætninger, der ikke sidder endnu, kommer først.
  const s = p => scores[skey(p)] || 0;
  set = [...list].sort((a, b) => (s(a) >= PASS) - (s(b) >= PASS)); at = 0;
  $("tTitle").textContent = name; go("train"); ask();
}
$("endTrain").onclick = () => { go("solo"); drawSolo(); };
function ask(){
  const p = set[at]; speech.stop();
  shown = level === "repeat";
  $("tPos").textContent = `${at + 1} af ${set.length}`;
  $("qDa").textContent = p[0]; $("result").hidden = true; tell($("tMsg"), ""); reveal();
  $("ansForm").hidden = speech.builtin || speech.supported && !speech.standalone; $("ans").value = "";
  $("next").textContent = at + 1 < set.length ? "Næste sætning" : "Afslut";
  if (shown) speech.say(p[1], fx);
}
function reveal(){ $("qEn").textContent = shown ? set[at][1] : ""; $("qEn").hidden = !shown; $("qRoman").textContent = shown ? romanOf(set[at][1], fx) : ""; $("show").hidden = shown; $("hear").hidden = $("slow").hidden = !shown; }
$("show").onclick = () => { shown = true; reveal(); speech.say(set[at][1], fx); };
$("hear").onclick = () => speech.say(set[at][1], fx);
$("slow").onclick = () => speech.say(set[at][1], fx, 0.65);
$("next").onclick = () => { if (at + 1 < set.length){ at++; ask(); } else { go("solo"); drawSolo(); } };

const SHORT = [[/\bwon't\b/g, "will not"], [/\bcan't\b/g, "cannot"], [/\bcan not\b/g, "cannot"], [/n't\b/g, " not"], [/'m\b/g, " am"], [/'re\b/g, " are"], [/'ve\b/g, " have"], [/'ll\b/g, " will"], [/'d\b/g, " would"],
  [/\b(it|what|where|when|how|that|there|he|she|who)'s\b/g, "$1 is"]];
const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
function words(s, lang){
  s = s.toLowerCase().replace(/’/g, "'").replace(/ё/g, "е");
  if (lang === "en") for (const [a, b] of SHORT) s = s.replace(a, b);
  return s.replace(/'/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).map(w => lang === "en" && NUM[w] ? NUM[w] : w);
}
// Finder de ord, der går igen i samme rækkefølge.
function match(want, got){
  const n = want.length, m = got.length, L = Array.from({length: n + 1}, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = want[i] === got[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Set(); let i = 0, j = 0;
  while (i < n && j < m) if (want[i] === got[j]){ hit.add(i); i++; j++; } else L[i + 1][j] >= L[i][j + 1] ? i++ : j++;
  return {hit, score: n + m ? 2 * hit.size / (n + m) : 0};
}
function judge(heard, answers){
  let top = null;
  for (const h of heard) for (const a of answers){
    const want = words(a, fx), r = match(want, words(h, fx));
    if (!top || r.score > top.score) top = {...r, want, heard: h, answer: a};
  }
  return top;
}
async function grade(heard){
  const p = set[at], r = judge(heard, level === "repeat" ? [p[1]] : p.slice(1)), ok = r.score >= PASS;
  scores[skey(p)] = Math.max(scores[skey(p)] || 0, r.score); store.set("scores", scores);
  shown = true; reveal(); tell($("tMsg"), "");
  $("verdict").textContent = r.score === 1 ? "Helt rigtigt!" : ok ? "Flot, næsten perfekt." : r.score >= .5 ? "Godt på vej. Prøv igen." : "Ikke helt. Hør den, og prøv igen.";
  $("heard").replaceChildren(...r.want.flatMap((w, i) => [el("span", {className: r.hit.has(i) ? "w-ok" : "w-no", textContent: w}), " "]));
  $("meant").textContent = r.score === 1 ? "" : `Jeg hørte: "${r.heard}"`;
  $("result").hidden = false;
  if (!ok && level === "recall" && have){
    const back = await translator.translate(r.heard, fx, "da").catch(() => "");
    if (back && set[at] === p && !$("result").hidden) $("meant").textContent += `. Det betyder cirka: "${back}"`;
  }
}
$("tMic").onclick = async () => {
  const on = speech.active(); if (on) return on.finish();
  const b = $("tMic"), p = set[at];
  try {
    const heard = await speech.listen(fx, {
      onstate: (s, v) => {
        if (s === "level") return b.style.setProperty("--level", v);
        b.classList.toggle("live", s === "live"); b.style.removeProperty("--level");
        b.textContent = s === "live" ? "Lytter… sig det nu" : s === "wait" ? "Øjeblik…" : s === "think" ? "Forstår…" : "Sig det på " + LANGS[fx].name; },
      ontext: t => tell($("tMsg"), t)
    });
    if (set[at] === p && !$("train").hidden) grade(heard);
  } catch(e){ if (why(e)){ tell($("tMsg"), why(e), true); if (e.code !== "no-speech") $("ansForm").hidden = false; } }
};
$("ansForm").onsubmit = e => { e.preventDefault(); const t = $("ans").value.trim(); if (t){ $("ans").blur(); grade([t]); } };

/* ---------- Stemmer ---------- */
Object.assign(speech.opts, store.get("voice", {}));
function fillVoices(){
  for (const [id, lang] of [["vFx", fx], ["vDa", "da"]]){
    const list = speech.voices(lang), cur = speech.voice(lang);
    $(id).replaceChildren(...(list.length ? list.map(v => el("option", {value: v.voiceURI, textContent: `${v.name} (${v.lang})`, selected: v === cur})) : [el("option", {value: "", textContent: "Telefonens standard"})]));
  }
  $("rate").value = String(speech.opts.rate);
}
showLang();
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = fillVoices;
const saveVoice = () => store.set("voice", speech.opts);
$("vFx").onchange = e => { speech.opts[fx] = e.target.value; saveVoice(); };
$("vDa").onchange = e => { speech.opts.da = e.target.value; saveVoice(); };
$("rate").onchange = e => { speech.opts.rate = +e.target.value; saveVoice(); };
$("test").onclick = async () => { await speech.say("Hej, skal vi øve os?", "da"); speech.say(LANGS[fx].hello, fx); };
document.addEventListener("visibilitychange", () => { if (document.hidden) speech.stop(); });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
