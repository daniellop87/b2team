import { MARCA, musicaDe, REACCIONES, TIPOS } from './catalogo.js';
import { app, connect, failPage, h, keepAwake, lastPath, plural, show, vestir } from './comun.js';
import { ajusta, escena, gente, muro } from './escena.js';
import { anuncia, bola, cabeza, despide, INVITA, resultado, reto, turno } from './locutor.js';
import { crearSonido } from './sonido.js';

const code = lastPath().toUpperCase(), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
app.className = 'marco entera';
keepAwake();

// ---------- sonido ----------
let envia;
const sonido = crearSonido({ onChange: () => avisa() });
// El mando avisa a quien organiza si la tele está muda o no tiene voz en español.
const avisa = () => { try { envia?.({ t: 'sound', on: sonido.listo, voice: sonido.hayVoz }); } catch { /* se manda al reconectar */ } };
const tone = sonido.tono, chime = sonido.acorde;
const full = h('button', { class: 'completa', onclick: () => { document.documentElement.requestFullscreen?.().catch(() => {}); full.hidden = true; sonido.start().then(() => { chime(523, 659, 784); if (antes.phase === 'lobby') sonido.di('¡Bienvenidos!'); }); } }, 'Pantalla completa y sonido');
document.addEventListener('fullscreenchange', () => { full.hidden = Boolean(document.fullscreenElement); });
document.body.append(full);
let invitaciones = 0;
setInterval(() => { if (antes.phase === 'lobby') sonido.di(INVITA[invitaciones++ % INVITA.length]); }, 90000);
// En el bingo la música la pone el local; con alguien respondiendo, silencio para que se le oiga.
const escenaDe = (s) => (s.phase === 'end' ? 'final' : s.phase === 'lobby' ? 'espera' : s.item?.type === 'bingo' || (s.phase === 'open' && s.buzz?.length) ? null : s.overlay || s.phase === 'reveal' || (s.reto && s.reto.estado !== 'corre') || s.item?.type === 'slide' ? 'pausa' : 'duda');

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
  alAbrir: (f) => { envia = f; avisa(); },
  state: draw, gone: () => { full.remove(); document.documentElement.removeAttribute('style'); app.className = ''; failPage('No hay ningún concurso con ese código'); },
  other: (m) => { if (m.t === 'react') reaccion(m.v); if (m.t === 'buzz') { tone(196, 0, .5, .2, 'square'); tone(147, .02, .5, .2, 'square'); } if (m.t === 'line') { chime(659, 784, 988); confeti(50); sonido.di('¡Han cantado línea!'); } },
});
function draw(s) {
  document.title = `${s.title} · ${MARCA}`;
  vestir(document.documentElement, s.look);
  if (s.phase === 'ready' || (s.phase === 'open' && antes.phase !== 'open')) capa.querySelectorAll('.papel').forEach((x) => x.remove());
  vivo.count.textContent = s.phase === 'lobby' ? (s.count ? plural(s.count, ...(TIPOS[s.kind] || TIPOS.bar).gente) : 'Esperando a la primera persona') : `${s.answered} de ${s.count}`;
  sonido.conf(s.sound);
  sonido.musica(escenaDe(s), musicaDe(s.sound, s.look));
  if (s.people) {
    // Solo entran los nuevos: así cada avatar aparece con su salto y los demás no parpadean.
    const ids = JSON.stringify(s.people), viejos = vivo.people.dataset.n | 0;
    if (ids !== vivo.people.dataset.ids) { const g = gente(s.people); [...g.children].forEach((el, i) => el.classList.toggle('nuevo', i < s.count - viejos)); vivo.people.replaceChildren(...g.children); vivo.people.dataset.ids = ids; vivo.people.dataset.n = s.count; if (s.count > viejos) tone(880, 0, .08, .06); }
  }
  // Se redibuja solo al cambiar de momento; lo demás se actualiza en su sitio para no repetir animaciones.
  const k = JSON.stringify([s.phase, s.item?.id, s.overlay, s.drawn, s.shown, s.line, s.bingo, s.wall, s.ranking, s.texts, s.cloud, s.title, s.look, s.buzz, s.reto, s.tarjeta, s.phase === 'reveal' && s.near]);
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
    if (s.phase === 'ready') { chime(392, 523); sonido.di(anuncia(s)); }
    if (s.phase === 'open' && antes.phase) { tone(784, 0, .25); if (s.item.type === 'slide') sonido.di(s.item.text); if (s.reto) sonido.di(reto(s)); }
    if (s.phase === 'reveal') { chime(523, 659, 784); sonido.di(resultado(s)); if (s.bingo || s.winner || (s.reto && s.reto.puntos.some(Boolean))) confeti(70); }
    if (s.phase === 'end') { sonido.redoble(); setTimeout(() => { chime(523, 659, 784, 1047); confeti(160); }, 1200); setTimeout(() => sonido.di(despide(s)), 1500); }
    if (s.phase === 'lobby') sonido.calla();
  } else if (s.phase === 'reveal' && s.bingo && s.bingo !== antes.bingo) sonido.di(resultado(s)); // lo han cantado dos a la vez
  else if (s.phase === 'open' && s.reto && antes.reto && antes.reto.estado !== s.reto.estado) {
    if (s.reto.estado === 'fin') { tone(196, 0, .6, .2, 'square'); tone(147, .05, .7, .2, 'square'); } else if (s.reto.estado === 'corre') chime(523, 784);
    sonido.di(turno(s));
  } else if (s.phase === 'open' && s.reto?.estado === 'corre' && s.reto.hechas > (antes.reto?.hechas ?? 0)) chime(784, 1047);
  else if (antes.drawn !== s.drawn) { tone(660); sonido.di(bola(s)); }
  else if (s.phase === 'open' && s.buzz?.length && s.buzz[0].name !== antes.buzz) sonido.di(`Responde ${s.buzz[0].name}.`);
  if (s.overlay === 'ranking' && antes.overlay !== 'ranking' && s.phase !== 'end') sonido.di(cabeza(s));
  antes = { phase: s.phase, item: s.item?.id, drawn: s.drawn, bingo: s.bingo, buzz: s.buzz?.[0]?.name, overlay: s.overlay, reto: s.reto };
}
