import { MARCA, REACCIONES, TIPOS } from './catalogo.js';
import { app, connect, failPage, h, keepAwake, lastPath, plural, show, vestir } from './comun.js';
import { ajusta, escena, gente, muro } from './escena.js';

const code = lastPath().toUpperCase(), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
app.className = 'marco entera';
keepAwake();

// ---------- sonido (sintetizado, sin ficheros) ----------
let audio;
const tone = (f, at = 0, len = 0.12, vol = 0.12, type = 'triangle') => {
  if (!audio) return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
};
const chime = (...n) => n.forEach((f, i) => tone(f, i * 0.11, 0.35));
const full = h('button', { class: 'completa', onclick: () => { audio ??= new AudioContext(); audio.resume(); document.documentElement.requestFullscreen?.().catch(() => {}); chime(523, 659, 784); full.hidden = true; } }, 'Pantalla completa y sonido');
document.addEventListener('fullscreenchange', () => { full.hidden = Boolean(document.fullscreenElement); });
document.body.append(full);

// ---------- confeti y reacciones ----------
const capa = h('div', { class: 'capa', 'aria-hidden': 'true' });
document.body.append(capa);
function confeti(n = 120) {
  if (quieto) return;
  const c = getComputedStyle(document.documentElement);
  for (let i = 0; i < n; i++) {
    const p = h('i', { class: 'papel' });
    p.style.background = c.getPropertyValue(`--r${i % 4}`);
    capa.append(p);
    const x = Math.random() * 100, d = 2600 + Math.random() * 2600;
    p.animate([{ transform: `translate(${x}vw, -6vh) rotate(0)` }, { transform: `translate(${x + Math.random() * 16 - 8}vw, 106vh) rotate(${600 + Math.random() * 900}deg)` }], { duration: d, delay: Math.random() * 900, easing: 'cubic-bezier(.2,.4,.6,1)', fill: 'backwards' }).onfinish = () => p.remove();
  }
}
function reaccion(v) {
  if (capa.childElementCount > 160) return;
  const e = h('span', { class: 'reaccion' }, REACCIONES[v]);
  capa.append(e);
  const x = 4 + Math.random() * 50, s = quieto ? 0 : Math.random() * 8 - 4;
  e.animate([{ transform: `translate(${x}vw, 100vh) scale(.5)`, opacity: 1 }, { opacity: 1, offset: .7 }, { transform: `translate(${x + s}vw, 30vh) scale(1.2)`, opacity: 0 }], { duration: 2800, easing: 'ease-out' }).onfinish = () => e.remove();
}

// ---------- estado ----------
const vivo = { count: h('span'), people: gente([]), wall: h('div', { class: 'hueco' }) };
document.fonts.ready.then(() => ajusta(app));
addEventListener('resize', () => ajusta(app));
let key, wallTimer, notasTimer, photoAt = 0, antes = {};
connect({ role: 'screen', code }, {
  state: draw, gone: () => { full.remove(); document.documentElement.removeAttribute('style'); app.className = ''; failPage('No hay ningún concurso con ese código'); },
  other: (m) => { if (m.t === 'react') reaccion(m.v); if (m.t === 'buzz') { tone(196, 0, .5, .2, 'square'); tone(147, .02, .5, .2, 'square'); } if (m.t === 'line') { chime(659, 784, 988); confeti(50); } },
});
function draw(s) {
  document.title = `${s.title} · ${MARCA}`;
  vestir(document.documentElement, s.look);
  if (s.phase === 'ready' || (s.phase === 'open' && antes.phase !== 'open')) capa.querySelectorAll('.papel').forEach((x) => x.remove());
  vivo.count.textContent = s.phase === 'lobby' ? (s.count ? plural(s.count, ...(TIPOS[s.kind] || TIPOS.bar).gente) : 'Esperando a la primera persona') : `${s.answered} de ${s.count}`;
  if (s.people) {
    // Solo entran los nuevos: así cada avatar aparece con su salto y los demás no parpadean.
    const ids = JSON.stringify(s.people), viejos = vivo.people.dataset.n | 0;
    if (ids !== vivo.people.dataset.ids) { const g = gente(s.people); [...g.children].forEach((el, i) => el.classList.toggle('nuevo', i < s.count - viejos)); vivo.people.replaceChildren(...g.children); vivo.people.dataset.ids = ids; vivo.people.dataset.n = s.count; if (s.count > viejos) tone(880, 0, .08, .06); }
  }
  // Se redibuja solo al cambiar de momento; lo demás se actualiza en su sitio para no repetir animaciones.
  const k = JSON.stringify([s.phase, s.item?.id, s.overlay, s.drawn, s.shown, s.line, s.wall, s.ranking, s.texts, s.cloud, s.title, s.look, s.buzz, s.phase === 'reveal' && s.near]);
  if (k === key) return;
  key = k;
  clearInterval(wallTimer);
  if (s.wall?.length) {
    const step = () => vivo.wall.replaceChildren(muro(s.wall[photoAt++ % s.wall.length]));
    step(); if (s.wall.length > 1) wallTimer = setInterval(step, 7000);
  }
  show(escena(s, { ...vivo, onTick: (n) => { if (n > 0 && n <= 5) tone(n === 1 ? 880 : 587, 0, 0.09); }, onIntro: (n) => { if (n > 0) tone(440, 0, .1); } }));
  ajusta(app);
  // Si hay más respuestas de las que caben, van pasando por páginas.
  clearInterval(notasTimer);
  const notas = app.querySelector('.notas');
  if (notas && notas.scrollWidth > notas.clientWidth + 8) notasTimer = setInterval(() => {
    const paso = notas.clientWidth + parseFloat(getComputedStyle(notas).columnGap);
    notas.scrollTo({ left: notas.scrollLeft + paso > notas.scrollWidth - 8 ? 0 : notas.scrollLeft + paso, behavior: quieto ? 'auto' : 'smooth' });
  }, 7000);
  if (antes.phase !== s.phase || antes.item !== s.item?.id) {
    if (s.phase === 'ready') chime(392, 523);
    if (s.phase === 'open' && antes.phase) tone(784, 0, .25);
    if (s.phase === 'reveal') { chime(523, 659, 784); if (s.bingo || s.winner) confeti(70); }
    if (s.phase === 'end') { chime(523, 659, 784, 1047); confeti(160); }
  } else if (antes.drawn !== s.drawn) tone(660);
  antes = { phase: s.phase, item: s.item?.id, drawn: s.drawn };
}
