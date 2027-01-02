"use strict";
// Oversætter på selve telefonen. Ordbogen hentes én gang og gemmes i CACHE.
const translator = (() => {
  const CACHE = "tolk-motor-1", DIR = "motor/";
  const PAIRS = {"da-en": "daen", "en-da": "enda"};
  const files = k => ({model: `model.${k}.intgemm.alphas.bin.gz`, shortlist: `lex.50.50.${k}.s2t.bin.gz`, vocab: `vocab.${k}.spm.gz`});
  // Størrelser i byte. 0 betyder, at filen kun tjekkes for at være hentet.
  const SIZES = {"translator-worker.js": 0, "bergamot-translator-worker.js": 0, "bergamot-translator-worker.wasm": 5174294,
    "model.daen.intgemm.alphas.bin.gz": 12524272, "lex.50.50.daen.s2t.bin.gz": 2111684, "vocab.daen.spm.gz": 398591,
    "model.enda.intgemm.alphas.bin.gz": 12716925, "lex.50.50.enda.s2t.bin.gz": 1551645, "vocab.enda.spm.gz": 398147};
  const TOTAL = Object.values(SIZES).reduce((a, b) => a + b, 0);
  let worker = null, ids = 0, loading = null;
  const waiting = new Map(), ready = new Map();

  async function installed(){
    if (!("caches" in window) || !await caches.has(CACHE)) return false;
    const c = await caches.open(CACHE);
    return (await Promise.all(Object.keys(SIZES).map(f => c.match(DIR + f)))).every(Boolean);
  }
  async function download(onProgress){
    const c = await caches.open(CACHE);
    let done = 0;
    for (const [f, size] of Object.entries(SIZES)){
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
      const type = f.endsWith(".js") ? "text/javascript" : f.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
      await c.put(DIR + f, new Response(new Blob(bits), {headers: {"Content-Type": type}}));
      done += size;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  function drop(why){ for (const w of waiting.values()) w.bad(new Error(why)); waiting.clear(); ready.clear(); if (worker) worker.terminate(); worker = null; loading = null; }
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
  async function pair(from, to){
    await start();
    const key = from + "-" + to;
    if (!ready.has(key)) ready.set(key, (async () => {
      const f = files(PAIRS[key]);
      const [model, shortlist, vocab] = await Promise.all([read(f.model), read(f.shortlist), read(f.vocab)]);
      await call("loadTranslationModel", {from, to}, {model, shortlist, vocabs: [vocab]});
    })().catch(e => { ready.delete(key); throw e; }));
    return ready.get(key);
  }

  /* Motoren oversætter "halv fire" til "half past four" og kroner til dollars. Det rettes her, før den ser teksten. */
  const DA = ["et", "to", "tre", "fire", "fem", "seks", "syv", "otte", "ni", "ti", "elleve", "tolv"];
  const EN = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  const hour = (w, list) => { const i = list.indexOf(w.toLowerCase()); return i >= 0 ? i + 1 : +w >= 1 && +w <= 24 ? +w : 0; };
  const before = h => h === 1 ? 12 : h - 1;
  const W = list => `(${[...list].sort((a, b) => b.length - a.length).join("|")}|\\d{1,2})`;
  const E = "(?![\\p{L}\\d])", S = "(?<![\\p{L}\\d])";
  function clock(s, from){
    const rep = (re, list, f) => { s = s.replace(new RegExp(S + re + E, "giu"), (m, w) => { const h = hour(w, list); return h ? f(h) : m; }); };
    if (from === "da"){
      rep("halv " + W(DA), DA, h => before(h) + ":30");
      rep("kvart i " + W(DA), DA, h => before(h) + ":45");
      rep("kvart over " + W(DA), DA, h => h + ":15");
      s = s.replace(/((?:klokken|kl\.?) \d{1,2})\.(\d{2})(?!\d)/gi, "$1:$2");
      s = s.replace(/(?<!(?:danske|svenske|norske|islandske|tjekkiske) )(?<![\p{L}])(?:kroner|kr\.(?!\p{L})|kr(?![\p{L}.]))/giu, (m, at, all) => "danske kroner" + (m.endsWith(".") && at + m.length === all.length ? "." : ""));
    } else {
      rep("half past " + W(EN), EN, h => h + ":30");
      rep("(?:a )?quarter to " + W(EN), EN, h => before(h) + ":45");
      rep("(?:a )?quarter past " + W(EN), EN, h => h + ":15");
    }
    return s;
  }
  const plain = s => s.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  // Tale kommer uden tegn. Et spørgsmålstegn og et komma på rette sted gør oversættelsen tydeligt bedre.
  const HEY = {da: /^(undskyld|hej|goddag|ja|nej|okay)\s+(?=\S)/i, en: /^(sorry|excuse me|hi|hello|yes|no|okay)\s+(?=\S)/i};
  const ASK = {
    da: /^(hvor|hvad|hvem|hvornår|hvordan|hvorfor|hvilken|hvilket|hvilke|(kan|må|har|er|vil|skal|ved|tager|taler|kunne|ville|skulle|var|havde|kommer|bor|tror|synes|findes|koster|går|kører) (du|jeg|i|vi|man|det|den|der|han|hun|de|jeres|din|dit))(?!\p{L})/iu,
    en: /^(where|what|who|when|how|why|which|(can|could|may|do|does|did|is|are|was|were|would|will|have|has|should|shall) (you|i|we|it|there|he|she|they|this|that|the|your|my))\b/i};
  function punctuate(text, lang){
    let s = text.trim();
    if (!s) return s;
    if (!/[.!?…,]/.test(s) && !IDIOMS[lang][plain(s)]){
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
    const idiom = IDIOMS[from][plain(text)];
    if (idiom) return idiom;
    await pair(from, to);
    let src = clock(text, from);
    if (!/[.!?…]$/.test(src)) src += ".";
    const lines = src.split(/\n+/).filter(l => l.trim());
    const out = await call("translate", {models: [{from, to}], texts: lines.map(l => ({text: l}))});
    let s = out.map(o => o.target.text).join("\n");
    // Motoren finder selv på "a.m.", når klokkeslættet ikke siger det.
    if (to === "en" && !/formiddag|morgen|nat/i.test(text)) s = s.replace(/(\d)\s*[ap]\.m\.(\s*$)?/gi, (m, d, end) => end === undefined ? d : d + ".");
    if (to === "en" && /danske kroner/.test(src) && !/danske kroner/i.test(text)) s = s.replace(/Danish kroner/g, "kroner");
    return s;
  }
  return {TOTAL, punctuate, installed, download, translate, clock, warm: () => Promise.all([pair("da", "en"), pair("en", "da")])};
})();
