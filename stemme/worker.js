// Laver engelsk tale på selve telefonen med Kokoro.
import * as ort from "./ort.wasm.min.mjs";
import { phonemize } from "./phonemize.js";
const RATE = 24000;
let session, vocab, cacheName;
const voices = {};
const here = f => new URL(f, import.meta.url).href;
async function file(name){
  const r = await (await caches.open(cacheName)).match(here(name)) || await fetch(here(name));
  if (!r.ok) throw new Error("mangler " + name);
  return r;
}
async function load(m){
  cacheName = m.cache;
  vocab = await (await file("vocab.json")).json();
  let model = new Uint8Array(m.modelSize), at = 0;
  for (const p of m.parts){ const b = new Uint8Array(await (await file(p)).arrayBuffer()); model.set(b, at); at += b.length; }
  if (at !== m.modelSize) throw new Error("ufuldstændig model");
  ort.env.wasm.wasmPaths = {mjs: here("ort-wasm-simd-threaded.mjs"), wasm: here("ort-wasm-simd-threaded.wasm")};
  ort.env.wasm.numThreads = self.crossOriginIsolated && !m.single ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  session = await ort.InferenceSession.create(model, {executionProviders: ["wasm"]});
}
async function say(m){
  const v = voices[m.voice] ||= new Float32Array(await (await file(m.voice + ".bin")).arrayBuffer());
  const ph = await phonemize(m.text, m.voice[0]);
  const ids = [...ph].map(c => vocab[c]).filter(x => x !== undefined).slice(0, 509);
  if (!ids.length) return wav(new Float32Array(RATE / 5), 0);
  const n = ids.length * 256;
  const out = await session.run({
    tokens: new ort.Tensor("int64", BigInt64Array.from([0, ...ids, 0], BigInt), [1, ids.length + 2]),
    style: new ort.Tensor("float32", v.slice(n, n + 256), [1, 256]),
    speed: new ort.Tensor("float32", new Float32Array([m.speed]), [1])
  });
  return wav(out.audio.data, m.pad);
}
function wav(pcm, pad){
  const n = pcm.length + Math.round(pad * RATE / 1000), b = new ArrayBuffer(44 + n * 2), d = new DataView(b);
  const s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); d.setUint32(16, 16, true);
  d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true);
  d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, "data"); d.setUint32(40, n * 2, true);
  for (let i = 0; i < pcm.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return {b, secs: pcm.length / RATE};
}
self.onmessage = async ({data: m}) => {
  try {
    const t = performance.now();
    if (m.type === "load"){ await load(m); postMessage({id: m.id, threads: ort.env.wasm.numThreads}); return; }
    const {b, secs} = await say(m);
    postMessage({id: m.id, wav: b, secs, took: (performance.now() - t) / 1000}, [b]);
  } catch(e){ postMessage({id: m.id, error: String(e && e.message || e)}); }
};
