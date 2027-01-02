// Genkender engelsk og russisk tale på selve telefonen med Whisper.
import * as ort from "../../stemme/ort.wasm.min.mjs";
const SOT = 50258, EOT = 50257, TRANSCRIBE = 50359, NOTIME = 50363, LANG = {en: 50259, ru: 50263, da: 50285};
const QUIET = [1,2,7,8,9,10,14,25,26,27,28,29,31,58,59,60,61,62,63,90,91,92,93,359,503,522,542,873,893,902,918,922,931,1350,1853,1982,2460,2627,3246,3253,3268,3536,3846,3961,4183,4667,6585,6647,7273,9061,9383,10428,10929,11938,12033,12331,12562,13793,14157,14635,15265,15618,16553,16604,18362,18956,20075,21675,22520,26130,26161,26435,28279,29464,31650,32302,32470,36865,42863,47425,49870,50254];
const PAD = 300; // billeder (10 ms) med stilhed efter talen
let enc, dec, words;

/* Log-mel som i Whisper: 400 punkter, spring på 160, 80 bånd. */
const N = 400, HOP = 160, BINS = 201, MELS = 80;
const win = Float32Array.from({length: N}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
const cos = Float32Array.from({length: N}, (_, i) => Math.cos(2 * Math.PI * i / N)), sin = Float32Array.from({length: N}, (_, i) => Math.sin(2 * Math.PI * i / N));
const bank = (() => {
  const toMel = f => f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) * 27 / Math.log(6.4), toHz = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * Math.log(6.4) / 27);
  const top = toMel(8000), p = Array.from({length: MELS + 2}, (_, i) => toHz(top * i / (MELS + 1)));
  return Array.from({length: MELS}, (_, m) => Float32Array.from({length: BINS}, (_, k) => {
    const f = k * 40; return Math.max(0, Math.min((f - p[m]) / (p[m + 1] - p[m]), (p[m + 2] - f) / (p[m + 2] - p[m + 1]))) * 2 / (p[m + 2] - p[m]);
  }));
})();
function mel(pcm){
  const real = Math.floor(pcm.length / HOP), T = Math.min(3000, real + PAD), out = new Float32Array(MELS * T).fill(1e-10);
  const at = i => i < 0 ? pcm[-i] || 0 : pcm[i] || 0, x = new Float32Array(N), pow = new Float32Array(BINS);
  for (let t = 0; t < Math.min(T, real + 2); t++){
    for (let i = 0; i < N; i++) x[i] = at(t * HOP - N / 2 + i) * win[i];
    for (let k = 0; k < BINS; k++){
      let re = 0, im = 0, j = 0;
      for (let i = 0; i < N; i++){ re += x[i] * cos[j]; im -= x[i] * sin[j]; j += k; if (j >= N) j -= N; }
      pow[k] = re * re + im * im;
    }
    for (let m = 0; m < MELS; m++){ let s = 0; const b = bank[m]; for (let k = 0; k < BINS; k++) s += b[k] * pow[k]; out[m * T + t] = Math.max(s, 1e-10); }
  }
  let max = -Infinity;
  for (let i = 0; i < out.length; i++){ out[i] = Math.log10(out[i]); if (out[i] > max) max = out[i]; }
  for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], max - 8) + 4) / 4;
  return new ort.Tensor("float32", out, [1, MELS, T]);
}
async function load(m){
  const url = f => new URL("../../stemme/" + f, import.meta.url).href;
  ort.env.wasm.wasmPaths = {mjs: url("ort-wasm-simd-threaded.mjs"), wasm: url("ort-wasm-simd-threaded.wasm")};
  ort.env.wasm.numThreads = self.crossOriginIsolated && !m.single ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const o = {executionProviders: ["wasm"]};
  enc = await ort.InferenceSession.create(new Uint8Array(m.encoder), o);
  dec = await ort.InferenceSession.create(new Uint8Array(m.decoder), o);
  words = [];
  for (const l of new TextDecoder().decode(m.tokens).split("\n")){ const [b, i] = l.split(" "); if (i) try { words[+i] = Uint8Array.from(atob(b), c => c.charCodeAt(0)); } catch(e){ words[+i] = new Uint8Array(0); } }
}
// Whisper kan gå i ring. Så beholdes kun den første omgang.
function unloop(ids){
  for (let n = 3; n * 2 <= ids.length; n++) for (let a = 0; a + n * 2 <= ids.length; a++){
    let same = true; for (let i = 0; i < n && same; i++) same = ids[a + i] === ids[a + n + i];
    if (same) return ids.slice(0, a + n);
  }
  return ids;
}
async function hear(m){
  const c = await enc.run({mel: mel(m.pcm)});
  const shape = [6, 1, 448, 512], size = 6 * 448 * 512;
  let k = new ort.Tensor("float32", new Float32Array(size), shape), v = new ort.Tensor("float32", new Float32Array(size), shape);
  let next = [SOT, LANG[m.lang], TRANSCRIBE, NOTIME], at = 0; const ids = [];
  const limit = Math.min(120, 8 + Math.ceil(m.pcm.length / 16000 * 9));
  while (ids.length < limit){
    const r = await dec.run({tokens: new ort.Tensor("int64", BigInt64Array.from(next, BigInt), [1, next.length]), in_n_layer_self_k_cache: k, in_n_layer_self_v_cache: v,
      n_layer_cross_k: c.n_layer_cross_k, n_layer_cross_v: c.n_layer_cross_v, offset: new ort.Tensor("int64", BigInt64Array.of(BigInt(at)), [1])});
    k = r.out_n_layer_self_k_cache; v = r.out_n_layer_self_v_cache; at += next.length;
    const V = 51865, all = r.logits.data, l = all.subarray(all.length - V);
    for (const q of QUIET) l[q] = -Infinity;
    if (!ids.length) l[220] = l[EOT] = -Infinity;
    let best = 0; for (let i = 1; i <= EOT; i++) if (l[i] > l[best]) best = i;
    if (best === EOT) break;
    ids.push(best); next = [best];
  }
  const bytes = unloop(ids).flatMap(i => [...words[i]]);
  return new TextDecoder().decode(Uint8Array.from(bytes)).trim();
}
self.onmessage = async ({data: m}) => {
  try {
    const t = performance.now();
    if (m.type === "load"){ await load(m); postMessage({id: m.id, threads: ort.env.wasm.numThreads}); }
    else { const text = await hear(m); postMessage({id: m.id, text, took: performance.now() - t}); }
  } catch(e){ postMessage({id: m.id, error: String(e && e.message || e)}); }
};
