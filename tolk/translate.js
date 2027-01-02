"use strict";
// Oversætter på selve telefonen. Ordbogen hentes én gang og gemmes i CACHE.
const translator = (() => {
  const CACHE = "tolk-motor-1", DIR = "motor/";
  // Størrelser i byte. 0 betyder, at filen kun tjekkes for at være hentet.
  const SIZES = {
    core: {"translator-worker.js": 0, "bergamot-translator-worker.js": 0, "bergamot-translator-worker.wasm": 5174294},
    ear: {"../ore/worker.js": 0, "../ore/encoder.onnx.gz": 18766312, "../ore/decoder.onnx.gz": 31334354, "../ore/tokens.txt.gz": 370469,
      "../../stemme/ort.wasm.min.mjs": 0, "../../stemme/ort-wasm-simd-threaded.mjs": 0, "../../stemme/ort-wasm-simd-threaded.wasm": 14848852},
    daen: {"model.daen.intgemm.alphas.bin.gz": 12524272, "vocab.daen.spm.gz": 398591},
    enda: {"model.enda.intgemm.alphas.bin.gz": 12716925, "vocab.enda.spm.gz": 398147},
    ruen: {"model.ruen.intgemm.alphas.bin.gz": 22805722, "vocab.ruen.spm.gz": 441622},
    enru: {"model.enru.intgemm.alphas.bin.gz": 30698731, "vocab.enru.spm.gz": 419005}};
  // Alt andet end engelsk går via engelsk.
  const NEED = {en: ["core", "ear", "daen", "enda"], ru: ["core", "ear", "daen", "enda", "ruen", "enru"]};
  const list = lang => NEED[lang].flatMap(k => Object.entries(SIZES[k]));
  let worker = null, ids = 0, loading = null, held = "", line = Promise.resolve();
  const waiting = new Map();

  // Antal byte, der mangler, før sproget kan bruges. 0 betyder klar.
  async function missing(lang){
    if (!("caches" in window) || !await caches.has(CACHE)) return list(lang).reduce((a, [, n]) => a + n, 0);
    const c = await caches.open(CACHE), hits = await Promise.all(list(lang).map(([f]) => c.match(DIR + f)));
    return list(lang).reduce((a, [, n], i) => a + (hits[i] ? 0 : n || 1), 0);
  }
  async function download(lang, onProgress){
    const c = await caches.open(CACHE), TOTAL = list(lang).reduce((a, [, n]) => a + n, 0);
    let done = 0;
    for (const [f, size] of list(lang)){
      if (await c.match(DIR + f)){ done += size; onProgress(done / TOTAL); continue; } // fortsætter efter en afbrydelse
      const r = await fetch(DIR + f, {cache: "no-store"});
      if (!r.ok) throw new Error(f);
      const rd = r.body.getReader(), bits = []; let got = 0;
      for (;;){
        const {done: end, value} = await rd.read(); if (end) break;
        bits.push(value); got += value.length; onProgress(Math.min(1, (done + (size ? got : 0)) / TOTAL));
      }
      // Nogle servere pakker .gz-filer ud undervejs, og så passer størrelsen ikke.
      const unpacked = f.endsWith(".gz") && !(bits[0][0] === 0x1f && bits[0][1] === 0x8b);
      if (size && got !== size && !(unpacked && got > size)) throw new Error(f + " er ufuldstændig");
      const type = /\.m?js$/.test(f) ? "text/javascript" : f.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
      await c.put(DIR + f, new Response(new Blob(bits), {headers: {"Content-Type": type}}));
      done += size;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  function drop(why){ for (const w of waiting.values()) w.bad(new Error(why)); waiting.clear(); held = ""; if (worker) worker.terminate(); worker = null; loading = null; }
  function call(name, ...args){
    return new Promise((ok, bad) => { const id = ++ids; waiting.set(id, {ok, bad}); worker.postMessage({id, name, args}); });
  }
  function start(){
    return loading ||= (async () => {
      worker = new Worker(DIR + "translator-worker.js");
      worker.onmessage = ({data}) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? w.bad(new Error(data.error.message)) : w.ok(data.result); };
      worker.onerror = e => { e.preventDefault(); drop("motoren stoppede"); };
      await call("initialize", {});
    })().catch(e => { drop("start"); throw e; });
  }
  async function read(f){
    const r = await (await caches.open(CACHE)).match(DIR + f);
    if (!r) throw new Error("mangler " + f);
    const buf = await r.arrayBuffer(), head = new Uint8Array(buf, 0, 2);
    if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }
  // Modellernes ordliste (shortlist) er med vilje udeladt: med den mangler der ofte endelser, især på russisk.
  // Hver model lægger beslag på omkring 400 MB, når den er i brug. Derfor er der kun én i hukommelsen ad gangen.
  async function load(key){
    await start();
    if (held === key) return;
    const part = k => ({from: k.slice(0, 2), to: k.slice(2)});
    const [model, vocab] = await Promise.all(Object.keys(SIZES[key]).map(read));
    if (held) await call("freeTranslationModel", part(held));
    held = "";
    await call("loadTranslationModel", part(key), {model, shortlist: new ArrayBuffer(0), vocabs: [vocab]});
    held = key;
  }
  async function hop(text, from, to){
    const go = async () => {
      await load(from + to);
      const out = await call("translate", {models: [{from, to}], texts: text.split(/\n+/).filter(l => l.trim()).map(l => ({text: l}))});
      return out.map(o => o.target.text.replace(/^- /, "")).join("\n");
    };
    try { return await go(); } catch(e){ drop("genstart"); return go(); } // ét nyt forsøg med en frisk motor
  }
  const queue = job => { const r = line.then(job); line = r.catch(() => {}); return r; };

  /* Motoren oversætter "halv fire" til "half past four" og kroner til dollars. Det rettes her, før den ser teksten. */
  const DA = ["et", "to", "tre", "fire", "fem", "seks", "syv", "otte", "ni", "ti", "elleve", "tolv"];
  const EN = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  const RU = ["первого", "второго", "третьего", "четвертого", "пятого", "шестого", "седьмого", "восьмого", "девятого", "десятого", "одиннадцатого", "двенадцатого"];
  const RUN = ["час", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять", "одиннадцать", "двенадцать"];
  const hour = (w, list) => { const i = list.indexOf(w.toLowerCase()); return i >= 0 ? i + 1 : +w >= 1 && +w <= 24 ? +w : 0; };
  const before = h => h === 1 ? 12 : h - 1;
  const W = list => `(${[...list].sort((a, b) => b.length - a.length).join("|")}|\\d{1,2})`;
  const E = "(?![\\p{L}\\d])", S = "(?<![\\p{L}\\d])";
  function clock(s, from){
    const rep = (re, list, f) => { s = s.replace(new RegExp(S + re + E, "giu"), (m, w) => { const h = hour(w, list); return h ? f(h) : m; }); };
    if (from === "da"){
      s = s.replace(/(?<!\p{L})kl\.?\s+(?=\d)/giu, "klokken "); // punktummet i "kl." deler ellers sætningen
      rep("halv " + W(DA), DA, h => before(h) + ":30");
      rep("kvart i " + W(DA), DA, h => before(h) + ":45");
      rep("kvart over " + W(DA), DA, h => h + ":15");
      s = s.replace(/((?:klokken|kl\.?) \d{1,2})\.(\d{2})(?!\d)/gi, "$1:$2");
      s = s.replace(/(?<!(?:danske|svenske|norske|islandske|tjekkiske) )(?<![\p{L}])(?:kroner|kr\.(?!\p{L})|kr(?![\p{L}.]))/giu, (m, at, all) => "danske kroner" + (m.endsWith(".") && at + m.length === all.length ? "." : ""));
    } else if (from === "ru"){
      s = s.replace(/четвёртого/gi, "четвертого");
      rep("половин[аеу] " + W(RU), RU, h => before(h) + ":30");
      rep("четверть " + W(RU), RU, h => before(h) + ":15");
      rep("без четверти " + W(RUN), RUN, h => before(h) + ":45");
    } else {
      rep("half past " + W(EN), EN, h => h + ":30");
      rep("(?:a )?quarter to " + W(EN), EN, h => before(h) + ":45");
      rep("(?:a )?quarter past " + W(EN), EN, h => h + ":15");
    }
    return s;
  }
  const plain = s => s.toLowerCase().replace(/ё/g, "е").replace(/[’']/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  // Tale kommer uden tegn. Et spørgsmålstegn og et komma på rette sted gør oversættelsen tydeligt bedre.
  const HEY = {da: /^(undskyld|hej|goddag|ja|nej|okay)\s+(?=\S)/i, en: /^(sorry|excuse me|hi|hello|yes|no|okay)\s+(?=\S)/i, ru: /^(извините|простите|здравствуйте|привет|да|нет)\s+(?=\S)/i};
  const ASK = {
    da: /^(hvor|hvad|hvem|hvornår|hvordan|hvorfor|hvilken|hvilket|hvilke|(kan|må|har|er|vil|skal|ved|tager|taler|kunne|ville|skulle|var|havde|kommer|bor|tror|synes|findes|koster|går|kører) (du|jeg|i|vi|man|det|den|der|han|hun|de|jeres|din|dit))(?!\p{L})/iu,
    en: /^(where|what|who|when|how|why|which|(can|could|may|do|does|did|is|are|was|were|would|will|have|has|should|shall) (you|i|we|it|there|he|she|they|this|that|the|your|my))\b/i,
    ru: /^(где|что|кто|когда|как|какой|какая|какое|какие|почему|зачем|сколько|куда|откуда|чей|можно|во сколько|у вас есть|есть ли|\p{L}+ ли|(вы|ты) (хотите|хочешь|можете|можешь|знаете|знаешь|говорите|говоришь|готовы|женаты|замужем|понимаете|понимаешь))(?!\p{L})/iu};
  function punctuate(text, lang){
    let s = text.trim();
    if (!s) return s;
    if (!/[.!?…,]/.test(s) && !Object.keys(IDIOMS).some(k => k.startsWith(lang) && IDIOMS[k][plain(s)])){
      const lead = s.match(HEY[lang]), rest = lead ? s.slice(lead[0].length) : s;
      const ask = ASK[lang].test(rest);
      if (lead && ask) s = lead[1] + ", " + rest;
      s += ask ? "?" : ".";
    }
    return s[0].toUpperCase() + s.slice(1);
  }
  async function translate(text, from, to){
    text = punctuate(text, from);
    if (!text) return "";
    const idiom = IDIOMS[from + "-" + to][plain(text)];
    if (idiom) return idiom;
    const src = clock(text, from), end = /[.!?…]$/.test(src) ? src : src + ".";
    const early = /formiddag|morgen|nat|утра|ночи|дня|вечера|[ap]\.?m\b/i.test(text);
    // Motoren finder selv på "a.m.", når klokkeslættet ikke siger det.
    const noon = s => early ? s : s.replace(/(\d)\s*[ap]\.m\.(\s*$)?/gi, (m, d, last) => last === undefined ? d : d + ".");
    return queue(async () => {
      if (from === "en") return hop(end, "en", to);
      let s = noon(await hop(end, from, "en"));
      if (to !== "en") return hop(s, "en", to);
      if (/danske kroner/.test(src) && !/danske kroner/i.test(text)) s = s.replace(/Danish kroner/g, "kroner");
      return s;
    });
  }
  return {read, punctuate, missing, download, translate, clock, warm: () => queue(() => load("daen"))};
})();
