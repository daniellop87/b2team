// Sonido de la pantalla: música y efectos generados al momento (sin ficheros ni canciones de nadie) y la voz del navegador.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// Cada carácter es una semicorchea: x golpe, o golpe suave, . silencio. Los acordes van en notas MIDI.
export const ESTILOS = {
  concurso: { bpm: 106, swing: 0, acordes: [[57, 60, 64, 67], [53, 57, 60, 64], [60, 64, 67, 71], [55, 59, 62, 65]], bajo: 'x..x..x.x..x..x.', k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', toque: 'x..x....x..x....', mel: ['0.2.3.2.1...2...', '3...2.1.0...1.2.'], timbre: 'square' },
  fiesta: { bpm: 122, swing: 0, acordes: [[53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 64], [57, 60, 64, 69]], bajo: '..x...x...x...x.', k: 'x...x...x...x...', s: '....x.......x..o', h: 'o.x.o.x.o.x.o.xo', toque: '..x..x....x..x..', mel: ['3.3.2.3.1.2.....', '0.1.2.3...2.3...'], timbre: 'sawtooth' },
  elegante: { bpm: 92, swing: .16, acordes: [[50, 57, 60, 65], [55, 59, 62, 65], [48, 55, 59, 64], [57, 61, 64, 67]], bajo: 'x.....x.x.....x.', k: 'o.......o.......', s: '...o..o....o....', h: 'o.o.o.o.o.o.o.o.', toque: 'x.....x....x....', mel: ['..3...2...1.....', '....1.2...3...2.'], timbre: 'sine' },
  noche: { bpm: 112, swing: 0, acordes: [[57, 60, 64, 69], [60, 64, 67, 72], [55, 59, 62, 67], [53, 57, 60, 65]], bajo: 'x.x.x.x.x.x.x.x.', k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...xx', toque: 'x...............', mel: ['0...3...2.1.....', '....2.3.2...0...'], timbre: 'sawtooth' },
};
// Durante la pregunta suena lo mismo para todos los estilos: tensión, sin melodía que distraiga.
const TENSION = [[57, 60, 64], [57, 60, 65], [56, 59, 64], [57, 60, 64]];
const CAPAS = {
  espera: { k: .5, s: .28, h: .14, bajo: .34, toque: .11, mel: .1 },
  pausa: { k: .3, s: 0, h: .1, bajo: .26, toque: .1, mel: 0 },
  duda: { k: 0, s: 0, h: .11, bajo: .3, toque: .07, mel: 0 },
  final: { k: .55, s: .32, h: .16, bajo: .36, toque: .12, mel: .15 },
};
const ruidos = new WeakMap();
function ruido(c) {
  if (!ruidos.has(c)) { const b = c.createBuffer(1, c.sampleRate / 2, c.sampleRate), d = b.getChannelData(0); let x = 7; for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = x / 1073741823 - 1; } ruidos.set(c, b); }
  return ruidos.get(c);
}
function nota(c, out, { f, t, len, vol, type = 'triangle', corte, hasta }) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + len * .6);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  let end = o;
  if (corte) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = corte; end = o.connect(l); }
  end.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
}
function golpe(c, out, t, len, vol, tipo, corte) {
  const b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  b.buffer = ruido(c); f.type = tipo; f.frequency.value = corte; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  b.connect(f).connect(g).connect(out); b.start(t); b.stop(t + len + .02);
}
// Programa un compás y devuelve lo que dura. Sirve igual en directo que para renderizarlo sin altavoces en las pruebas.
export function compas(c, out, estilo, escena, n, t0) {
  const e = ESTILOS[estilo] || ESTILOS.concurso, v = CAPAS[escena], duda = escena === 'duda', p = 60 / e.bpm / 4;
  const a = duda ? TENSION[n % 4] : e.acordes[n % 4], raiz = duda ? 45 : 36 + (a[0] % 12), mel = e.mel[(n >> 2) % 2];
  const fuerza = (x) => (x === 'x' ? 1 : x === 'o' ? .45 : 0);
  for (let i = 0; i < 16; i++) {
    const t = t0 + (i + (i % 2 ? e.swing : 0)) * p, on = (pat, vol) => fuerza(pat[i]) * vol;
    let x;
    if ((x = on(e.k, v.k))) nota(c, out, { f: 130, hasta: 44, t, len: .22, vol: x, type: 'sine' });
    if ((x = on(e.s, v.s))) golpe(c, out, t, .15, x, 'bandpass', 1900);
    if ((x = on(duda ? 'x...o...x...o...' : e.h, v.h))) golpe(c, out, t, .045, x, 'highpass', 7500);
    if ((x = on(duda ? 'x...x...x...x.x.' : e.bajo, v.bajo))) nota(c, out, { f: hz(raiz + (!duda && i % 8 === 6 ? 7 : 0)), t, len: p * 2.4, vol: x, type: 'triangle', corte: 700 });
    if (duda) { if (i % 2 === 0) nota(c, out, { f: hz(a[(i / 2 + n) % 3] + 12), t, len: p * 1.6, vol: v.toque, type: 'triangle' }); }
    else if ((x = on(e.toque, v.toque))) for (const m of a) nota(c, out, { f: hz(m), t, len: p * (e.toque.length - i > 8 ? 5 : 3.5), vol: x * .55, type: e.timbre === 'sine' ? 'triangle' : e.timbre, corte: 1500 });
    if (v.mel && n % 8 >= 2 && mel[i] !== '.') nota(c, out, { f: hz(a[mel[i]] + 12), t, len: p * 3, vol: v.mel, type: e.timbre, corte: 2600 });
  }
  return p * 16;
}

const limpia = (t) => String(t).replace(/\p{Extended_Pictographic}|\ufe0f|[«»"*_#]/gu, ' ').replace(/\s+/g, ' ').trim();
export const trocea = (t, max = 140) => t.replace(/([.!?…])\s+(?=[¡¿A-ZÁÉÍÓÚÑ])/g, '$1\n').split('\n').flatMap((f) => {
  const r = [''];
  for (const w of f.split(' ')) { if (r.at(-1) && r.at(-1).length + w.length >= max) r.push(''); r[r.length - 1] += (r.at(-1) ? ' ' : '') + w; }
  return r;
}).filter(Boolean);
export const vozDe = (voces) => {
  const es = voces.filter((v) => /^es([-_]|$)/i.test(v.lang));
  const nota = (v) => (/es[-_]ES/i.test(v.lang) ? 4 : 0) + (/natural|neural|premium|enhanced|mejorada/i.test(v.name) ? 6 : 0) + (/google/i.test(v.name) ? 3 : 0);
  return es.sort((a, b) => nota(b) - nota(a))[0] || null;
};

export function crearSonido({ onChange } = {}) {
  let c, maestro, musica, bus = null, escena = null, estilo = 'concurso', n = 0, sig = 0, reloj, conf = { music: true, voice: true, volume: 7 }, habla = 0, tope;
  const synth = globalThis.speechSynthesis;
  const nivel = () => { if (c) maestro.gain.setTargetAtTime((conf.volume / 10) ** 1.5 * 1.1, c.currentTime, .05); };
  const agacha = (si) => { if (c) musica.gain.setTargetAtTime(si ? .22 : .8, c.currentTime, si ? .06 : .35); };
  const programa = () => { while (bus && sig < c.currentTime + .5) sig += compas(c, bus, estilo, escena, n++, sig); };
  function cambia(esc, est) {
    esc = conf.music && c ? esc : null;
    if (esc === escena && est === estilo) return;
    if (bus) { const viejo = bus; viejo.gain.setTargetAtTime(0, c.currentTime, .12); setTimeout(() => viejo.disconnect(), 1500); }
    clearInterval(reloj); bus = null; escena = esc; estilo = est; n = 0;
    if (!esc) return;
    bus = c.createGain(); bus.connect(musica); sig = c.currentTime + .15;
    programa(); reloj = setInterval(programa, 120);
  }
  let quiere = [null, 'concurso'];
  const s = {
    get listo() { return c?.state === 'running'; },
    get hayVoz() { return Boolean(synth && vozDe(synth.getVoices())); },
    // Los navegadores solo dejan sonar después de que alguien toque la página.
    async start() {
      if (!c) {
        c = new AudioContext(); maestro = c.createGain(); musica = c.createGain();
        const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = .004;
        musica.gain.value = .8; maestro.gain.value = 0; musica.connect(maestro); maestro.connect(lim).connect(c.destination); nivel();
        c.onstatechange = () => onChange?.();
      }
      await c.resume(); cambia(...quiere); onChange?.();
    },
    conf(x) { conf = { ...conf, ...x }; nivel(); cambia(...quiere); if (!conf.voice) s.calla(); },
    musica(esc, est) { quiere = [esc, est]; cambia(esc, est); },
    tono(f, at = 0, len = .12, vol = .16, type = 'triangle') { if (s.listo) nota(c, maestro, { f, t: c.currentTime + at, len, vol, type }); },
    acorde(...ns) { ns.forEach((f, i) => s.tono(f, i * .11, .4)); },
    redoble() { if (s.listo) for (let i = 0; i < 22; i++) golpe(c, maestro, c.currentTime + i * .055, .07, .06 + i * .008, 'bandpass', 900 + i * 40); },
    calla() { habla++; synth?.cancel(); clearTimeout(tope); agacha(false); },
    di(texto) {
      const t = limpia(texto), v = synth && vozDe(synth.getVoices());
      if (!conf.voice || !v || !t || (c && !s.listo) || !c) return false;
      s.calla();
      const yo = habla, fin = () => { if (yo === habla) { clearTimeout(tope); agacha(false); } };
      agacha(true); tope = setTimeout(fin, 3000 + t.length * 110);
      // Por trozos: algunas voces de Chrome se cortan si la frase pasa de unos 15 segundos.
      const trozos = trocea(t);
      trozos.forEach((x, i) => {
        const u = new SpeechSynthesisUtterance(x);
        u.voice = v; u.lang = v.lang; u.rate = 1.04; u.volume = Math.min(1, conf.volume / 8);
        if (i === trozos.length - 1) u.onend = fin;
        u.onerror = fin; synth.speak(u);
      });
      return true;
    },
  };
  synth?.addEventListener?.('voiceschanged', () => onChange?.());
  return s;
}
