"use strict";
// Mikrofon og oplæsning. iPhones talegenkendelse har kendte fejl (WebKit 225298 og 321436), som der tages højde for her.
const speech = (() => {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const LANG = {da: "da-DK", en: "en-US", ru: "ru-RU"};
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const LIKE = {da: ["sara"], en: ["ava", "samantha", "zoe", "allison", "serena", "kate", "martha", "karen", "moira"], ru: ["milena", "katya"]};
  const opts = {rate: 0.92, da: "", en: "", ru: ""};
  let current = null, used = false, keep = null;

  function voices(lang){
    return (synth ? synth.getVoices() : []).filter(v => v.lang.toLowerCase().replace("_", "-").startsWith(lang));
  }
  function voice(lang){
    const all = voices(lang);
    return all.find(v => v.voiceURI === opts[lang]) || LIKE[lang].map(n => all.find(v => v.name.toLowerCase().includes(n))).find(Boolean) || all[0] || null;
  }
  // iPhone vil kun tale, hvis den første oplæsning begynder i et tryk.
  function unlock(){ if (synth){ const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } }
  function utter(text, lang, {rate = 1, volume = 1} = {}){
    return new Promise(done => {
      if (!synth) return done(false);
      synth.cancel();
      const u = keep = new SpeechSynthesisUtterance(text); // "keep" forhindrer, at Safari smider den væk undervejs
      const v = voice(lang);
      u.lang = v ? v.lang : LANG[lang]; if (v) u.voice = v;
      u.rate = opts.rate * rate; u.volume = volume;
      let timer = 0;
      const end = ok => { clearTimeout(timer); done(ok); };
      u.onend = () => end(true); u.onerror = () => end(false);
      timer = setTimeout(() => end(false), 4000 + text.length * 250);
      synth.speak(u);
    });
  }
  const fail = code => Object.assign(new Error(code), {code});

  // Engelsk og russisk: egen optagelse og genkendelse.
  async function own(lang, onstate){
    if (synth) synth.cancel();
    const signal = {state: "", end: null, voiced: 0};
    const me = current = {lang,
      finish(){ if (signal.end) signal.end(signal.voiced ? "" : "stopped"); else signal.state = "cancel"; },
      cancel(){ signal.state = "cancel"; if (signal.end) signal.end("stopped"); }};
    onstate("wait");
    try {
      const pcm = await ear.record({signal, onlive: () => onstate("live"), onlevel: v => onstate("level", v)});
      if (signal.state === "cancel") throw fail("stopped");
      signal.end = null;
      onstate("think");
      const text = await ear.write(pcm, lang);
      if (signal.state === "cancel") throw fail("stopped");
      if (!/[\p{L}\p{N}]/u.test(text)) throw fail("no-speech");
      return [text];
    } finally { if (current === me) current = null; if (!current) onstate("idle"); }
  }

  // Lytter til én ytring. Giver en liste med bud, det bedste først.
  function listen(lang, {onstate = () => {}, ontext = () => {}} = {}){
    if (current) current.cancel();
    if (lang !== "da" && api.builtin) return own(lang, onstate);
    if (!Rec) return Promise.reject(fail("unsupported"));
    if (standalone && ios) return Promise.reject(fail("webapp"));
    if (synth) synth.cancel();
    return new Promise((ok, bad) => {
      let best = [], over = false, ended = false, quiet = 0, deaf = 0, rec = null;
      const me = current = {lang, finish: () => best.length ? close() : close("stopped"), cancel: () => close("stopped")};
      function close(code){
        if (over) return;
        over = true; clearTimeout(quiet); clearTimeout(deaf);
        if (current === me) current = null;
        onstate("idle");
        if (rec && !ended) try { rec.stop(); } catch(e){} // en afbrudt lytning kan gøre iPhone døv, så kun når det er nødvendigt
        code ? bad(fail(code)) : ok(best);
      }
      function begin(){
        if (over) return;
        rec = new Rec();
        rec.lang = LANG[lang]; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 4;
        rec.onstart = () => { if (!over) onstate("live"); };
        rec.onresult = e => {
          if (over) return;
          clearTimeout(deaf);
          const rs = [...e.results];
          const text = rs.map(r => r[0].transcript.trim()).join(" ").trim();
          if (!text) return;
          best = [text];
          if (rs.length === 1) for (const a of [...rs[0]].slice(1)) if (a.transcript.trim()) best.push(a.transcript.trim());
          ontext(text);
          clearTimeout(quiet); quiet = setTimeout(() => close(), 6000); // hvis telefonen selv glemmer at slutte
        };
        rec.onerror = e => { ended = true; if (!over) best.length ? close() : close(e.error || "error"); };
        rec.onend = () => { ended = true; if (!over) best.length ? close() : close("no-speech"); };
        deaf = setTimeout(() => close("deaf"), 10000);
        try { rec.start(); used = true; } catch(e){ close("error"); }
      }
      onstate("wait");
      // Anden gang hører Safari kun noget, hvis der lige er blevet afspillet rigtig tale, og der går et øjeblik (WebKit 321436).
      if (ios && used) utter("Ja, jeg lytter nu.", "da", {volume: .4}).then(() => setTimeout(begin, 400)); else begin();
    });
  }
  const api = {builtin: false, opts, voices, voice, unlock, listen, standalone: standalone && ios, supported: !!Rec,
    say: (text, lang, rate) => utter(text, lang, {rate}), hush: () => synth && synth.cancel(), active: () => current,
    stop(){ if (current) current.cancel(); if (synth) synth.cancel(); }};
  return api;
})();
