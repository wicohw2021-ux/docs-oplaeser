"use strict";
// Indbygget talegenkendelse til engelsk og russisk. Den optager selv og bruger ikke Safaris talegenkendelse, som går i stå på nyere iPhones.
const ear = (() => {
  let worker = null, loading = null, ids = 0;
  const waiting = new Map();
  const fail = code => Object.assign(new Error(code), {code});
  function ask(m, give){ return new Promise((ok, bad) => { const id = ++ids; waiting.set(id, {ok, bad}); worker.postMessage({...m, id}, give); }); }
  function drop(){ for (const w of waiting.values()) w.bad(fail("error")); waiting.clear(); if (worker) worker.terminate(); worker = null; loading = null; }
  function load(){
    return loading ||= (async () => {
      const [encoder, decoder, tokens] = await Promise.all(["encoder.onnx.gz", "decoder.onnx.gz", "tokens.txt.gz"].map(f => translator.read("../ore/" + f)));
      worker = new Worker("ore/worker.js", {type: "module"});
      worker.onmessage = ({data}) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? w.bad(new Error(data.error)) : w.ok(data); };
      worker.onerror = e => { e.preventDefault(); drop(); };
      await ask({type: "load", encoder, decoder, tokens}, [encoder, decoder, tokens]);
    })().catch(e => { drop(); throw e; });
  }
  async function write(pcm, lang){
    const go = async () => { await load(); return (await ask({type: "hear", pcm, lang})).text; };
    try { return await go(); } catch(e){ drop(); return go(); }
  }
  // Gennemsnit af naboprøver er filter nok til tale.
  function to16k(x, rate){
    const step = rate / 16000, out = new Float32Array(Math.floor(x.length / step));
    for (let i = 0; i < out.length; i++){ const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let s = 0; for (let j = a; j < b; j++) s += x[j]; out[i] = s / (b - a); }
    return out;
  }
  const TAP = URL.createObjectURL(new Blob(["registerProcessor('tap', class extends AudioWorkletProcessor { process(i){ if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } })"], {type: "text/javascript"}));

  // Optager, til der har været stille lidt. Skal kaldes direkte i et tryk.
  function record({signal, onlive, onlevel}){
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const session = navigator.audioSession;
    try { if (session) session.type = "play-and-record"; } catch(e){}
    ctx.resume();
    let stream = null;
    const close = () => { if (stream) for (const t of stream.getTracks()) t.stop(); ctx.close().catch(() => {}); try { if (session) session.type = "auto"; } catch(e){} };
    return (async () => {
      if (!navigator.mediaDevices) throw fail("audio-capture");
      stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}})
        .catch(e => { throw fail(e.name === "NotAllowedError" ? "not-allowed" : "audio-capture"); });
      await ctx.resume();
      await ctx.audioWorklet.addModule(TAP);
      const node = new AudioWorkletNode(ctx, "tap"), mute = ctx.createGain(); mute.gain.value = 0;
      ctx.createMediaStreamSource(stream).connect(node); node.connect(mute).connect(ctx.destination);
      if (signal.state === "cancel") throw fail("stopped");
      onlive();
      return await new Promise((ok, bad) => {
        const rate = ctx.sampleRate, bits = []; let secs = 0, floor = .004, sum = 0, n = 0, voiced = 0, still = 0, from = 0;
        const watch = setInterval(() => { if (Date.now() - last > 3000) end("audio-capture"); }, 500); let last = Date.now();
        const end = why => { clearInterval(watch); node.port.onmessage = null;
          if (why) return bad(fail(why));
          const all = new Float32Array(bits.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of bits){ all.set(b, p); p += b.length; }
          ok(to16k(all.subarray(Math.max(0, Math.floor((from - .5) * rate))), rate)); };
        signal.end = end;
        node.port.onmessage = ({data}) => {
          last = Date.now(); bits.push(data); secs += data.length / rate;
          for (const v of data) sum += v * v; n += data.length;
          if (n < rate * .05) return;
          const loud = Math.sqrt(sum / n), dt = n / rate; sum = n = 0;
          const talk = loud > Math.max(.008, floor * 3);
          if (!talk) floor = floor * .9 + loud * .1;
          onlevel(Math.min(1, loud * 12));
          if (talk){ if (!voiced) from = secs; voiced += dt; still = 0; } else { still += dt; if (voiced && voiced < .15 && still > .4) voiced = 0; }
          signal.voiced = voiced;
          if (voiced >= .15 && still > 1.1 || secs - from > 14 && voiced) end();
          else if (!voiced && secs > 9) end("no-speech");
        };
      });
    })().finally(close);
  }
  return {load, record, write, drop};
})();
