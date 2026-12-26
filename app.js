"use strict";
const $ = id => document.getElementById(id);
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(k, v); } catch(e){} },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};
const SAMPLE = "Velkommen til Docs Oplæser.\n\nTryk på Åbn fil og find din tekst i iCloud Drive, Google Drev eller OneDrive. Du kan også indsætte en tekst.\n\nTryk på et afsnit for at begynde oplæsningen der.";

let paras = [], chunks = [], pos = 0, playing = false, runId = 0, wakeLock = null;
let docLang = "da", current = null; // current = dokumentet fra biblioteket

/* ---------- tekst ---------- */
function clean(raw){
  return raw.replace(/\r\n?/g, "\n").replace(/[\u00ad\u200b\ufeff]/g, "").split(/\n+/).map(l => {
    const h = /^\s*#{1,6}\s+/.test(l);
    const t = l.replace(/^\s*#{1,6}\s+/,"").replace(/^\s*([-*+•]|\d+[.)])\s+/,"")
      .replace(/!\[[^\]]*\]\([^)]*\)/g,"").replace(/\[([^\]]+)\]\([^)]*\)/g,"$1")
      .replace(/\*\*|__|`/g,"").replace(/(^|\s)[*_](\S)/g,"$1$2").replace(/(\S)[*_](?=\s|$|[.,!?])/g,"$1")
      .replace(/^\s*>\s?/,"").replace(/\|/g," ").replace(/\s+/g," ").trim();
    return {text: t, h};
  }).filter(p => p.text && !/^[-=_*\s]+$/.test(p.text));
}
// Korte bidder: iPhone kan gå i stå midt i lange oplæsninger.
function splitLong(s, max){
  const out = [];
  while (s.length > max){
    let cut = Math.max(s.lastIndexOf(", ", max), s.lastIndexOf("; ", max));
    if (cut < max / 3) cut = s.lastIndexOf(" ", max);
    if (cut < 1) cut = max - 1;
    out.push(s.slice(0, cut + 1).trim());
    s = s.slice(cut + 1).trim();
  }
  if (s) out.push(s);
  return out;
}
function splitSentences(t){
  const parts = t.match(/[\s\S]+?(?:[.!?…]+["”»)]*(?=\s|$)|$)\s*/g) || [t];
  const out = []; let buf = "";
  for (const s of parts){
    if (buf && (buf + s).length > 200){ out.push(buf.trim()); buf = s; } else buf += s;
  }
  if (buf.trim()) out.push(buf.trim());
  return out.flatMap(s => splitLong(s, 240));
}
const DA = new Set("og det er at en et til på med ikke jeg du vi der som af har kan den de skal vil om eller hvad hvordan også men jo".split(" "));
const EN = new Set("the and is to of in that it with on you are this be as have not we can will or what how from but also".split(" "));
function langScore(text){
  let d = 0, e = 0;
  for (const w of (text.toLowerCase().match(/[a-zæøå]+/g) || []).slice(0, 3000)){
    if (DA.has(w)) d++;
    if (EN.has(w)) e++;
    if (/[æøå]/.test(w)) d += 2;
  }
  return {d, e};
}
function detectLang(text){ const {d, e} = langScore(text); return e > d * 1.2 ? "en" : "da"; }
// Et afsnit skifter kun sprog, når det er tydeligt.
function paraLang(text){
  const {d, e} = langScore(text);
  if (e >= 3 && e > d * 2) return "en";
  if (d >= 3 && d > e * 2) return "da";
  return docLang;
}

function showDoc(raw, title, meta, startAt){
  halt(); neural.reset();
  docLang = detectLang(raw);
  paras = clean(raw);
  chunks = [];
  const box = $("text"); box.replaceChildren();
  paras.forEach((p, i) => {
    p.lang = paraLang(p.text);
    const el = document.createElement("p");
    el.className = "para" + (p.h ? " h" : "");
    el.lang = p.lang; el.tabIndex = 0;
    const first = chunks.length;
    splitSentences(p.text).forEach((s, n) => {
      const sp = document.createElement("span");
      sp.textContent = s;
      if (n) el.append(" ");
      el.append(sp);
      chunks.push({p: i, s, el: sp});
    });
    el.addEventListener("click", () => startFrom(first));
    el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " "){ e.preventDefault(); startFrom(first); } });
    p.el = el; p.first = first;
    box.append(el);
  });
  if (!paras.length){
    const e = document.createElement("p"); e.className = "msg"; e.textContent = "Der er ingen tekst at læse op."; box.append(e);
  }
  pos = Math.min(Math.max(startAt || 0, 0), Math.max(chunks.length - 1, 0));
  $("docTitle").textContent = title; $("docMeta").textContent = meta; $("nowTitle").textContent = title;
  fillVoices();
  updateUI();
  warmSoft();
  if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({title, artist: "Docs Oplæser"});
  if (pos > 0) chunks[pos].el.scrollIntoView({block: "center"});
}

/* ---------- stemmer ---------- */
const synth = window.speechSynthesis;
const LANG_NAME = {da: "dansk", en: "engelsk"};
const FEMALE = /\b(sara|helle|christel|tanja|zoe|samantha|karen|moira|tessa|serena|victoria|allison|ava|susan|zira|aria|jenny|libby|sonia|natasha|emma|michelle|kate|fiona|veena|female)\b/i;
// Apples sjove og robotagtige stemmer skal ikke vælges ved et uheld.
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const is = (v, lang) => v.lang.toLowerCase().replace("_", "-").startsWith(lang);
function voicesFor(lang){
  const seen = new Set();
  return (synth ? synth.getVoices() : []).filter(v => {
    const k = v.name + v.lang;
    if (!is(v, lang) || NOVELTY.test(v.name) || seen.has(k)) return false;
    seen.add(k); return true;
  });
}
function pickVoice(lang){
  const vs = voicesFor(lang);
  const saved = store.get("voice-" + lang);
  const hit = vs.find(v => v.voiceURI === saved);
  if (hit) return hit;
  const score = v => (FEMALE.test(v.name) ? 4 : 0)
    + (/premium/i.test(v.name + v.voiceURI) ? 3 : /natural|neural|enhanced|forbedret|online/i.test(v.name + v.voiceURI) ? 2 : 0)
    + (lang === "en" && /en[-_](us|gb)/i.test(v.lang) ? 1 : 0);
  return vs.sort((a, b) => score(b) - score(a))[0] || null;
}
function fillVoices(){
  for (const lang of ["da", "en"]){
    const sel = $("voice-" + lang), vs = voicesFor(lang), want = pickVoice(lang);
    sel.replaceChildren(...vs.map(v => new Option(`${v.name} (${v.lang})`, v.voiceURI)));
    if (!vs.length) sel.append(new Option("Telefonens standard", ""));
    if (want) sel.value = want.voiceURI;
    if (lang === "en" && softReady){
      const g = document.createElement("optgroup"); g.label = "Bløde stemmer";
      g.append(...neural.VOICES.map(([id, name]) => new Option(name, "k:" + id)));
      sel.prepend(g);
      if (softVoice()) sel.value = "k:" + softVoice();
    }
    sel.disabled = sel.options.length < 2;
  }
  $("lang").options[0].textContent = "Automatisk (" + LANG_NAME[docLang] + ")";
  const miss = !!synth && synth.getVoices().length > 0 && !voicesFor("da").length;
  $("noDanish").hidden = !miss;
}

/* ---------- oplæsning ---------- */
// Den bløde engelske stemme (neural.js)
let softReady = false;
function softVoice(){
  if (!softReady) return "";
  const v = store.get("voice-en") || "";
  return v.startsWith("k:") ? v.slice(2) : "";
}
function softSpec(i){
  const voice = softVoice();
  if (!voice || !chunks[i] || langAt(i) !== "en") return null;
  const last = !chunks[i + 1] || chunks[i + 1].p !== chunks[i].p;
  return {text: chunks[i].s, voice, pad: last ? parseInt($("gap").value, 10) : 0};
}
let softWait = null; // den bid, der ventes på
function speakSoft(i, my){
  neural.want(i, softSpec);
  const clip = neural.clip(i);
  if (!clip){ softWait = {i, my}; $("play").textContent = "❚❚ Gør stemmen klar …"; return; }
  softWait = null;
  if (clip.error){ neural.forget(i); fail("Den bløde stemme kunne ikke starte. Luk appen helt og prøv igen, eller vælg en anden stemme under Stemme og tempo."); return; }
  const a = neural.audio;
  a.onended = () => { if (playing && my === runId) speakAt(i + 1); };
  a.onerror = () => { if (my === runId) fail("Lyden stoppede. Tryk på Fortsæt."); };
  a.src = clip.url;
  a.playbackRate = a.defaultPlaybackRate = parseFloat($("rate").value);
  a.play().then(updateUI, e => { if (my === runId && e.name !== "AbortError") fail("Tryk på Fortsæt for at starte lyden."); });
  const x = neural.ratio();
  if (x) $("softSpeed").textContent = `Hastighed på denne telefon: ${x.toFixed(1).replace(".", ",")}×` + (x < 1.1 ? ". Der kan komme pauser undervejs." : ".");
}
// Gør de første bidder klar på forhånd, så oplæsningen kan begynde med det samme.
function warmSoft(){ if (softSpec(pos)) neural.want(pos, i => i < pos + 2 || playing ? softSpec(i) : null); }
neural.onclip = i => { if (softWait && softWait.i === i && playing && softWait.my === runId) speakSoft(i, runId); };
let utter = null, watchdog = 0; // utter holdes i live, ellers kan onend udeblive
function langAt(i){ const v = $("lang").value; return v === "auto" ? paras[chunks[i].p].lang : v; }
function makeUtterance(text, lang){
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(lang);
  if (v) u.voice = v;
  u.lang = v ? v.lang.replace("_", "-") : (lang === "en" ? "en-GB" : "da-DK");
  u.rate = parseFloat($("rate").value);
  return u;
}
function speakAt(i, retry){
  const my = ++runId;
  clearTimeout(watchdog);
  const busy = synth.speaking || synth.pending;
  if (busy) synth.cancel();
  if (i >= chunks.length){ playing = false; pos = 0; releaseWake(); savePos(); updateUI(); return; }
  pos = i; savePos(); updateUI();
  neural.audio.pause(); softWait = null;
  if (softSpec(i)){ speakSoft(i, my); return; }
  const u = utter = makeUtterance(chunks[i].s, langAt(i));
  let started = false;
  u.onstart = () => { started = true; };
  u.onend = () => { if (playing && my === runId) next(i, my); };
  u.onerror = e => {
    if (my !== runId || e.error === "interrupted" || e.error === "canceled") return;
    fail(e.error === "not-allowed" ? "Tryk på Læs op igen for at starte stemmen." : "Stemmen stoppede. Tryk på Fortsæt, eller vælg en anden stemme under Stemme og tempo.");
  };
  synth.resume();
  // Første gang skal det ske direkte i trykket, ellers afviser iPhone lyden.
  // Lige efter en afbrydelse skal Safari have et øjeblik.
  if (busy) setTimeout(() => { if (my === runId) synth.speak(u); }, 80); else synth.speak(u);
  watchdog = setTimeout(() => {
    if (my !== runId || started || !playing || document.hidden) return;
    if (!retry) speakAt(i, true);
    else fail("Stemmen svarer ikke. Prøv en anden stemme under Stemme og tempo, eller luk appen helt og åbn den igen.");
  }, 4000);
}
function next(i, my){
  const newPara = chunks[i + 1] && chunks[i + 1].p !== chunks[i].p;
  const gap = newPara ? parseInt($("gap").value, 10) : 0;
  if (gap) setTimeout(() => { if (playing && my === runId) speakAt(i + 1); }, gap);
  else speakAt(i + 1);
}
function fail(text){ halt(); updateUI(); setPlayMsg(text); }
function setPlayMsg(t){ $("playMsg").textContent = t; $("playMsg").hidden = !t; }
function halt(){ playing = false; runId++; clearTimeout(watchdog); if (synth) synth.cancel(); neural.audio.pause(); softWait = null; releaseWake(); }
function startFrom(i){ if (!chunks.length || !synth) return; setPlayMsg(""); if (softVoice()) neural.unlock(); playing = true; grabWake(); speakAt(i); }
function pause(){ halt(); updateUI(); }
function toStart(){ halt(); pos = 0; savePos(); updateUI(); }
function stepPara(d){
  if (!chunks.length) return;
  const cur = chunks[pos].p;
  const target = d < 0 && pos > paras[cur].first ? cur : Math.max(0, Math.min(paras.length - 1, cur + d));
  if (playing) speakAt(paras[target].first);
  else { pos = paras[target].first; savePos(); updateUI(); chunks[pos].el.scrollIntoView({block: "center"}); }
}
async function grabWake(){
  try { if (navigator.wakeLock && (!wakeLock || wakeLock.released)) wakeLock = await navigator.wakeLock.request("screen"); } catch(e){}
  if (!playing) releaseWake();
}
function releaseWake(){ try { if (wakeLock) wakeLock.release().catch(() => {}); } catch(e){} wakeLock = null; }
// iPhone afbryder stemmen, når skærmen låses. Fortsæt samme sted bagefter.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !playing) return;
  grabWake();
  setTimeout(() => {
    if (!playing || synth.speaking || softWait) return;
    if (softSpec(pos) && !neural.audio.paused) return;
    speakAt(pos);
  }, 500);
});

let nowEl = null;
function updateUI(){
  $("play").textContent = playing ? "❚❚ Pause" : (pos > 0 ? "▶︎ Fortsæt" : "▶︎ Læs op");
  const has = chunks.length > 0 && !!synth;
  ["play", "stop", "prev", "next"].forEach(id => { $(id).disabled = !has; });
  $("prog").textContent = chunks.length ? Math.round(pos / chunks.length * 100) + " %" : "";
  if (nowEl) nowEl.classList.remove("now");
  nowEl = null;
  if (chunks[pos] && (playing || pos > 0)){
    nowEl = chunks[pos].el; nowEl.classList.add("now");
    if (playing){
      const r = nowEl.getBoundingClientRect(), bottom = innerHeight - $("player").offsetHeight;
      if (r.top < 60 || r.bottom > bottom - 20)
        nowEl.scrollIntoView({block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
    }
  }
}

/* ---------- bibliotek på telefonen (IndexedDB) ---------- */
const dbReady = new Promise((ok, bad) => {
  try {
    const r = indexedDB.open("oplaeser", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("docs", {keyPath: "id"});
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  } catch(e){ bad(e); }
});
dbReady.catch(() => {});
async function db(mode, fn){
  const d = await dbReady;
  return new Promise((ok, bad) => {
    const t = d.transaction("docs", mode), r = fn(t.objectStore("docs"));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => bad(t.error);
  });
}
const allDocs = async () => (await db("readonly", s => s.getAll())).sort((a, b) => b.at - a.at);
function savePos(){ if (current) store.set("pos-" + current, pos); }
async function openText(text, title, meta){
  const id = title + "|" + text.length;
  const start = parseInt(store.get("pos-" + id) || "0", 10);
  current = id; store.set("last", id);
  showDoc(text, title, meta, start);
  try {
    await db("readwrite", s => s.put({id, title, meta, text, at: Date.now()}));
    for (const old of (await allDocs()).slice(20)) await removeDoc(old.id);
  } catch(e){}
  listDocs();
}
async function removeDoc(id){ await db("readwrite", s => s.delete(id)); store.del("pos-" + id); }
async function listDocs(){
  let docs = []; try { docs = await allDocs(); } catch(e){}
  $("library").hidden = !docs.length;
  $("docs").replaceChildren(...docs.map(d => {
    const li = document.createElement("li");
    const open = document.createElement("button"); open.type = "button"; open.className = "doc"; open.textContent = d.title;
    open.onclick = () => { openText(d.text, d.title, d.meta); $("library").open = false; toReader(); };
    const del = document.createElement("button"); del.type = "button"; del.className = "del"; del.textContent = "Fjern";
    del.setAttribute("aria-label", "Fjern " + d.title + " fra listen");
    del.onclick = async () => {
      try { await removeDoc(d.id); } catch(e){}
      if (current === d.id){ current = null; store.del("last"); showDoc(SAMPLE, "Prøv oplæsningen", "Eksempeltekst", 0); }
      listDocs();
    };
    li.append(open, del); return li;
  }));
}
function toReader(){ if (!pos) $("reader").scrollIntoView({block: "start"}); }

/* ---------- filer ---------- */
class FileProblem extends Error {}
function setMsg(t, err){ const m = $("inMsg"); m.textContent = t; m.className = "msg" + (err ? " err" : ""); }
function loadScript(src){
  return new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = bad; document.head.append(s); });
}
// Ældre Windows-filer er ikke UTF-8. Uden dette bliver æ, ø og å ulæselige.
function decode(buf){
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder("utf-16le").decode(buf);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder("utf-16be").decode(buf);
  try { return new TextDecoder("utf-8", {fatal: true}).decode(buf); }
  catch(e){ return new TextDecoder("windows-1252").decode(buf); }
}
function htmlText(html){
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,noscript,template").forEach(n => n.remove());
  const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(/\s+/g, " ");
  doc.querySelectorAll("br").forEach(n => n.replaceWith("\n"));
  doc.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,tr,blockquote,section,article").forEach(n => { n.prepend("\n"); n.append("\n"); });
  return doc.body.textContent;
}
function rtfText(s){
  s = s.replace(/\{\\\*[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, "")
    .replace(/\{\\(fonttbl|colortbl|stylesheet|info|pict)(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, "");
  const cp = new TextDecoder("windows-1252");
  return s.replace(/[\r\n]+/g, "")
    .replace(/\\u(-?\d+) ?(\\'[0-9a-f]{2}|\?)?/gi, (_, n) => String.fromCharCode((+n + 65536) % 65536))
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => cp.decode(new Uint8Array([parseInt(h, 16)])))
    .replace(/\\(par|line|sect|page)(?![a-z])-?\d* ?/g, "\n").replace(/\\tab(?![a-z]) ?/g, " ")
    .replace(/\\[a-z]+-?\d* ?/gi, "").replace(/\\([{}\\])/g, "$1").replace(/\\[~_-]/g, " ").replace(/[{}]/g, "");
}
async function pdfText(buf){
  const pdfjs = await import("./pdf.min.js");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.js", location.href).href;
  const task = pdfjs.getDocument({data: buf, isEvalSupported: false});
  let pdf;
  try { pdf = await task.promise; }
  catch(e){ if (e && e.name === "PasswordException") throw new FileProblem("PDF-filen er låst med adgangskode. Gem en kopi uden adgangskode, og prøv igen."); throw e; }
  let out = "", total = 0;
  for (let n = 1; n <= pdf.numPages; n++){
    if (n % 10 === 0) setMsg(`Læser side ${n} af ${pdf.numPages} …`);
    const items = (await (await pdf.getPage(n)).getTextContent()).items;
    const lines = []; let line = "", y = null, h = 0;
    const push = () => { if (line.trim()) lines.push({t: line.trim(), y, h}); line = ""; y = null; h = 0; };
    for (const it of items){
      if (it.str === undefined) continue;
      if (it.str.trim()){ if (y === null) y = it.transform[5]; h = Math.max(h, it.height || 0); }
      line += it.str;
      if (it.hasEOL) push();
    }
    push();
    // Sidetal alene på første eller sidste linje springes over.
    const isNo = l => l && /^(side\s*)?\d{1,4}(\s*(\/|af|of)\s*\d{1,4})?$/i.test(l.t);
    if (isNo(lines[lines.length - 1])) lines.pop();
    if (isNo(lines[0])) lines.shift();
    const widest = Math.max(0, ...lines.map(l => l.t.length));
    lines.forEach((l, i) => {
      total += l.t.length;
      const prev = lines[i - 1];
      let brk;
      if (prev){
        const gap = Math.abs(prev.y - l.y), size = Math.max(l.h, prev.h) || 12;
        brk = gap > size * 1.75 || Math.abs(l.h - prev.h) > 2 || (/[.!?:”"]$/.test(prev.t) && prev.t.length < widest * .75);
      } else brk = /[.!?:”"]\s*$/.test(out) || !out;
      if (brk) out += "\n" + l.t;
      else if (/[a-zæøå]-$/.test(out) && /^[a-zæøå]/.test(l.t)) out = out.slice(0, -1) + l.t;
      else out += " " + l.t;
    });
  }
  task.destroy();
  if (total < 10) throw new FileProblem("PDF-filen ser ud til at være scannede billeder uden tekst, så den kan ikke læses op.");
  return out;
}
async function readFile(f){
  let buf;
  try { buf = await f.arrayBuffer(); }
  catch(e){ throw new FileProblem("Filen kunne ikke hentes fra skyen. Åbn den først i Arkiver, så den bliver hentet, og prøv igen."); }
  if (!buf.byteLength) throw new FileProblem("Filen er tom, eller den er ikke hentet fra skyen endnu. Åbn den først i Arkiver, og prøv igen.");
  const name = f.name.toLowerCase();
  const head = String.fromCharCode(...new Uint8Array(buf, 0, Math.min(1024, buf.byteLength)));
  // Se på indholdet frem for navnet: skytjenester kan levere filer uden endelse.
  if (/\.(gdoc|gsheet|gslides)$/.test(name)) throw new FileProblem("Det er et Google Docs-dokument, som kun er et link. Gem det som Word eller PDF i Google Docs-appen, og åbn den fil her.");
  if (head.includes("%PDF-")) return pdfText(buf);
  if (head.startsWith("PK")){
    if (/\.(pages|numbers|key)$/.test(name)) throw new FileProblem("Pages-filer kan ikke læses direkte. Eksportér til Word eller PDF i Pages, og åbn den fil her.");
    if (!window.mammoth) await loadScript("mammoth.browser.min.js");
    try { return (await window.mammoth.extractRawText({arrayBuffer: buf})).value; }
    catch(e){ throw new FileProblem("Den filtype kan ikke læses op. Brug Word (.docx), PDF, tekst, RTF eller HTML."); }
  }
  if (head.startsWith("\xD0\xCF\x11\xE0")) throw new FileProblem("Det er det gamle Word-format (.doc). Gem filen som .docx eller PDF, og prøv igen.");
  if (head.startsWith("{\\rtf")) return rtfText(decode(buf));
  const text = decode(buf);
  if (/\u0000/.test(text.slice(0, 2000))) throw new FileProblem("Den filtype kan ikke læses op. Brug Word (.docx), PDF, tekst, RTF eller HTML.");
  if (/\.html?$/.test(name) || /^\s*(<!doctype html|<html)/i.test(text)) return htmlText(text);
  return text;
}
$("file").onchange = async e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  pause();
  setMsg("Åbner " + f.name + " …");
  try {
    const text = await readFile(f);
    if (!clean(text).length) throw new FileProblem("Der er ingen tekst i filen.");
    await openText(text, f.name.replace(/\.[^.]+$/, ""), f.name);
    setMsg("Åbnede " + f.name + ".");
    toReader();
  } catch(err){
    setMsg(err instanceof FileProblem ? err.message : "Filen kunne ikke åbnes. Prøv at gemme den som Word (.docx) eller PDF, eller kopiér teksten ind i feltet.", true);
  }
  e.target.value = "";
};

/* ---------- knapper ---------- */
$("useText").onclick = () => {
  const t = $("input").value.trim();
  if (!t){ setMsg("Indsæt først en tekst i feltet.", true); return; }
  const first = t.split("\n").find(l => l.trim());
  openText(t, first.replace(/^#+\s*/, "").slice(0, 60), "Indsat tekst");
  $("input").value = ""; $("paste").open = false; setMsg("");
  toReader();
};
$("play").onclick = () => playing ? pause() : startFrom(pos);
$("stop").onclick = toStart;
$("prev").onclick = () => stepPara(-1);
$("next").onclick = () => stepPara(1);
const showRate = () => { $("rateVal").textContent = parseFloat($("rate").value).toFixed(2).replace(".", ",") + "×"; };
$("rate").oninput = showRate;
$("rate").onchange = () => {
  store.set("rate3", $("rate").value);
  if (!playing) return;
  if (softSpec(pos)) neural.audio.playbackRate = parseFloat($("rate").value); else speakAt(pos);
};
$("gap").onchange = () => { store.set("gap", $("gap").value); neural.reset(); if (playing) speakAt(pos); };
$("lang").onchange = () => { neural.reset(); if (playing) speakAt(pos); };
for (const lang of ["da", "en"]){
  $("voice-" + lang).onchange = e => { store.set("voice-" + lang, e.target.value); neural.reset(); if (playing) speakAt(pos); };
  $("try-" + lang).onclick = () => {
    if (!synth) return;
    pause(); setPlayMsg("");
    if (lang === "en" && softVoice()){ trySoft(); return; }
    utter = makeUtterance(lang === "da" ? "Hej, sådan her lyder jeg på dansk." : "Hello, this is how I sound in English.", lang);
    synth.speak(utter);
  };
}

async function trySoft(){
  const b = $("try-en"), a = neural.audio;
  neural.unlock(); b.disabled = true; b.textContent = "Vent …";
  try {
    const url = await neural.make("Good evening, my dear. Lean back, close your eyes, and let me read to you.", softVoice(), 0);
    if (!playing){ a.onended = () => URL.revokeObjectURL(url); a.onerror = null; a.src = url; a.playbackRate = parseFloat($("rate").value); await a.play(); }
  } catch(e){ setPlayMsg("Den bløde stemme kunne ikke starte. Luk appen helt, og prøv igen."); }
  b.disabled = false; b.textContent = "Prøv";
}
async function showSoft(){
  try { softReady = await neural.installed(); } catch(e){ softReady = false; }
  $("softGet").hidden = softReady; $("softDel").hidden = !softReady;
  fillVoices(); warmSoft();
}
$("softGet").onclick = async () => {
  const b = $("softGet"), m = $("softSpeed"); b.disabled = true;
  try {
    await neural.download(p => { m.textContent = `Henter stemmen: ${Math.floor(p * 100)} %. Lad appen være åben.`; });
    if (!store.get("voice-en")?.startsWith("k:")) store.set("voice-en", "k:" + neural.VOICES[0][0]);
    m.textContent = "Stemmen er klar og virker nu også uden net.";
    // Genindlæsning giver adgang til flere processorkerner, så stemmen bliver hurtigere.
    if (!window.crossOriginIsolated && navigator.serviceWorker?.controller && !playing){ store.set("softNew", "1"); location.reload(); return; }
  } catch(e){ m.textContent = "Stemmen blev ikke hentet færdig. Tjek nettet, og tryk igen. Den fortsætter, hvor den slap."; }
  b.disabled = false; neural.reset(); await showSoft();
};
$("softDel").onclick = async () => {
  pause(); await neural.remove(); store.del("voice-en"); $("softSpeed").textContent = ""; await showSoft();
};
if (navigator.mediaSession){
  const on = (k, f) => { try { navigator.mediaSession.setActionHandler(k, f); } catch(e){} };
  on("play", () => { if (!playing) startFrom(pos); }); on("pause", pause);
  on("nexttrack", () => stepPara(1)); on("previoustrack", () => stepPara(-1));
}

/* ---------- start ---------- */
$("softGet").textContent = `Hent blød engelsk stemme (${Math.round(neural.TOTAL / 1e6)} MB)`;
showSoft();
if (store.get("softNew")){ store.del("softNew"); $("settings").open = true; $("softSpeed").textContent = "Stemmen er klar og virker nu også uden net."; }
if (store.get("rate3")) $("rate").value = store.get("rate3");
if (store.get("gap")) $("gap").value = store.get("gap");
showRate();
showDoc(SAMPLE, "Prøv oplæsningen", "Eksempeltekst", 0);
if (!synth) setPlayMsg("Denne browser kan ikke læse op. Åbn siden i Safari.");
else {
  if (synth.addEventListener) synth.addEventListener("voiceschanged", fillVoices); else synth.onvoiceschanged = fillVoices;
  [300, 1500, 4000].forEach(ms => setTimeout(() => { if (document.activeElement?.tagName !== "SELECT") fillVoices(); }, ms)); // iPhone melder ikke altid, når stemmerne er klar
}
(async () => {
  await listDocs();
  const last = store.get("last");
  if (!last || current) return;
  try {
    const d = await db("readonly", s => s.get(last));
    if (d && !current && !playing){ current = d.id; showDoc(d.text, d.title, d.meta, parseInt(store.get("pos-" + d.id) || "0", 10)); }
  } catch(e){}
})();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
$("install").hidden = !!installed;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
