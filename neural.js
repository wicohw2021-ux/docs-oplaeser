"use strict";
// Den bløde engelske stemme: hentes én gang, laves og afspilles på telefonen.
const neural = (() => {
  const CACHE = "stemme-kokoro-1", DIR = "stemme/";
  const PARTS = ["model.part0", "model.part1", "model.part2", "model.part3", "model.part4"];
  const MODEL_SIZE = 92361271;
  const SIZES = {"model.part0": 2e7, "model.part1": 2e7, "model.part2": 2e7, "model.part3": 2e7, "model.part4": 12361271,
    "ort-wasm-simd-threaded.wasm": 14848852, "phonemizer.js": 1322380, "af_nicole.bin": 522240, "af_heart.bin": 522240,
    "af_bella.bin": 522240, "bf_emma.bin": 522240, "ort-wasm-simd-threaded.mjs": 24738, "ort.wasm.min.mjs": 53725,
    "vocab.json": 0, "phonemize.js": 0, "worker.js": 0};
  const TOTAL = Object.values(SIZES).reduce((a, b) => a + b, 0);
  const VOICES = [["af_heart", "Heart"], ["af_nicole", "Nicole, hviskende"], ["af_bella", "Bella"], ["bf_emma", "Emma, britisk"]];
  // Lidt langsommere end standard giver en roligere stemme. Nicole er rolig i forvejen.
  const SPEED = {af_nicole: 0.95, af_heart: 0.88, af_bella: 0.86, bf_emma: 0.88};
  const audio = new Audio(); audio.preload = "auto";
  let worker = null, loading = null, ids = 0, ratio = 0;
  const waiting = new Map();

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
        bits.push(value); got += value.length; onProgress(Math.min(1, (done + got) / TOTAL));
      }
      if (size && got !== size) throw new Error(f + " er ufuldstændig");
      await c.put(DIR + f, new Response(new Blob(bits), {headers: {"Content-Type": r.headers.get("Content-Type") || "application/octet-stream"}}));
      done += size;
    }
  }
  function ask(msg){
    return new Promise((ok, bad) => { const id = ++ids; waiting.set(id, {ok, bad}); worker.postMessage({...msg, id}); });
  }
  function drop(why){ for (const w of waiting.values()) w.bad(new Error(why)); waiting.clear(); if (worker) worker.terminate(); worker = null; loading = null; }
  function start(single){
    worker = new Worker(DIR + "worker.js", {type: "module"});
    worker.onmessage = ({data}) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? w.bad(new Error(data.error)) : w.ok(data); };
    worker.onerror = e => { e.preventDefault(); drop("worker"); };
    return ask({type: "load", cache: CACHE, parts: PARTS, modelSize: MODEL_SIZE, single});
  }
  function load(){
    return loading ||= start(false).catch(() => { drop("genstart"); return loading = start(true); }).catch(e => { drop("fejl"); throw e; });
  }
  async function make(text, voice, pad){
    await load();
    const r = await ask({type: "say", text, voice, pad, speed: SPEED[voice] || 0.9});
    if (r.secs > 2) ratio = r.secs / r.took;
    return URL.createObjectURL(new Blob([r.wav], {type: "audio/wav"}));
  }

  /* Kø: de næste bidder laves, mens den aktuelle bliver læst. */
  let clips = new Map(), job = null, busy = false, gen = 0;
  function reset(){ gen++; for (const c of clips.values()) if (c.url) URL.revokeObjectURL(c.url); clips = new Map(); job = null; }
  function want(from, get){ job = {from, get}; pump(); }
  async function pump(){
    if (busy || !job) return;
    let i = job.from, spec = null;
    for (; i < job.from + 6; i++){ const s = job.get(i); if (s && !clips.has(i)){ spec = s; break; } }
    for (const [k, c] of clips) if (k < job.from - 3 || k > job.from + 12){ if (c.url) URL.revokeObjectURL(c.url); clips.delete(k); }
    if (!spec) return;
    busy = true; const g = gen; let clip;
    try { clip = {url: await make(spec.text, spec.voice, spec.pad)}; } catch(e){ clip = {error: e}; }
    busy = false;
    if (g === gen){ clips.set(i, clip); if (clip.error) job = null; if (neural.onclip) neural.onclip(i); }
    else if (clip.url) URL.revokeObjectURL(clip.url);
    pump();
  }
  // iPhone tillader kun lyd, der begynder i et tryk. Samme afspiller må bruges igen bagefter.
  let unlocked = false;
  const SILENT = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQIAAAAAAA==";
  function unlock(){
    if (unlocked) return;
    unlocked = true; audio.onended = audio.onerror = null; audio.src = SILENT;
    audio.play().catch(e => { if (e.name === "NotAllowedError") unlocked = false; });
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch(e){}
  }
  return {VOICES, TOTAL, audio, installed, download, load, make, reset, want, unlock,
    clip: i => clips.get(i), forget: i => clips.delete(i), ratio: () => ratio,
    async remove(){ drop("fjernet"); reset(); await caches.delete(CACHE); }, onclip: null};
})();
