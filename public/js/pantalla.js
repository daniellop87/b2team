import { app, coaster, connect, failPage, glass, h, keepAwake, lastPath, LETTERS, plural, show } from './comun.js';
const code = lastPath().toUpperCase();
app.className = 'tele';
keepAwake();

// ---------- sonido (sintetizado, sin ficheros) ----------
let audio;
const tone = (f, at = 0, len = 0.12, vol = 0.12) => {
  if (!audio) return;
  const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
};
const chime = (...n) => n.forEach((f, i) => tone(f, i * 0.11, 0.35));
const full = h('button', { class: 'btn completa', onclick: () => { audio ??= new AudioContext(); audio.resume(); document.documentElement.requestFullscreen?.().catch(() => {}); chime(523, 659, 784); } }, 'Pantalla completa y sonido');
document.addEventListener('fullscreenchange', () => { full.hidden = Boolean(document.fullscreenElement); });
document.body.append(full);

const live = { count: h('span'), names: h('div', { class: 'nombres' }) };
let key, wallTimer, photoAt = 0;
connect({ role: 'screen', code }, { state: draw, gone: () => { full.remove(); failPage('No hay ningún concurso con ese código'); } });

function draw(s) {
  document.title = `${s.title} · Pantalla`;
  live.count.textContent = s.phase === 'lobby' ? (s.count ? `${plural(s.count, 'persona', 'personas')} en la sala` : 'Sé quien estrena la sala') : `${s.answered} de ${s.count}`;
  if (s.names) live.names.replaceChildren(...s.names.map((n) => h('span', {}, coaster(n, '1.7em'), n)));
  // Se redibuja solo al cambiar de momento; lo demás se actualiza en su sitio para no repetir animaciones.
  const k = JSON.stringify([s.phase, s.item?.id, s.overlay, s.drawn, s.shown, s.line, s.wall, s.ranking, s.texts, s.title]);
  if (k === key) return;
  const before = key && JSON.parse(key); key = k;
  clearInterval(wallTimer);
  const over = s.overlay === 'ranking' ? ranking(s) : s.overlay === 'wall' && s.wall.length ? wall(s.wall) : null;
  show(over || { lobby, open: question, reveal, end }[s.phase](s), s.phase !== 'lobby' && h('footer', {}, h('span', {}, s.title), s.index > 0 && h('span', {}, `Prueba ${s.index} de ${s.total}`), h('span', {}, `Entra en ${location.host} con `, h('b', { class: 'codigo' }, s.code))));
  if (!before || before[0] !== s.phase || before[1] !== s.item?.id) { if (s.phase === 'open') chime(392, 523); if (s.phase === 'reveal') chime(523, 659, 784); if (s.phase === 'end') chime(523, 659, 784, 1047); }
  else if (before[3] !== s.drawn) tone(660);
}

function lobby(s) {
  return h('section', { class: 'lobby' }, h('div', { class: 'izq' }, h('h1', { class: s.title.length > 28 ? 'largo' : '' }, s.title), h('p', { class: 'cuantos' }, live.count), s.wall.length > 0 && wall(s.wall), live.names),
    h('div', { class: 'der' }, h('div', { class: 'qr' }, h('img', { src: `/qr/jugar/${s.code}`, alt: 'Código QR para entrar a jugar' })), h('p', {}, 'Escanea con el móvil'), h('p', { class: 'o' }, `o entra en ${location.host} con el código`), h('p', { class: 'codigo' }, s.code)));
}
function wall(items) {
  const box = h('div', { class: 'muro' });
  const step = () => { const w = items[photoAt++ % items.length]; box.replaceChildren(h('figure', { class: w.image ? '' : 'solotexto' }, w.image && h('img', { src: `/media/${w.image}`, alt: '' }), h('figcaption', {}, w.text && h('span', {}, w.text), h('small', {}, w.author)))); };
  step(); if (items.length > 1) wallTimer = setInterval(step, 7000);
  return box;
}
const size = (t) => (t.length > 130 ? 'xl' : t.length > 60 ? 'largo' : '');
function head(s) {
  const it = s.item;
  return h('div', { class: `pregunta ${it.image ? 'confoto' : ''}` }, h('h1', { class: size(it.text) }, it.text), it.image && h('img', { src: `/media/${it.image}`, alt: '' }),
    s.deadline && h('div', { class: 'reloj' }, glass(s.deadline, it.time, '9vw', (n) => { if (n > 0 && n <= 5) tone(n === 1 ? 880 : 587, 0, 0.09); }), h('p', {}, live.count, h('small', {}, 'han contestado'))));
}
function options(s) {
  const max = Math.max(1, ...(s.counts || [0])), total = s.counts?.reduce((a, b) => a + b, 0) || 1;
  return h('div', { class: `opciones ${s.phase}` }, s.item.options.map((o, i) => h('div', { class: `t${i} ${s.correct === undefined ? '' : s.correct === i ? 'buena' : 'mala'}` }, h('b', {}, s.correct === i ? '✓' : LETTERS[i]), h('span', { class: o.length > 34 ? 'largo' : '' }, o),
    s.counts && h('strong', {}, s.correct === undefined ? `${Math.round(s.counts[i] / total * 100)} %` : s.counts[i]), s.counts && s.correct === undefined && h('i', { vars: { '--p': s.counts[i] / max } }))));
}
function question(s) {
  const it = s.item;
  if (it.type === 'bingo') return bingo(s);
  if (it.type === 'slide') return h('section', { class: `diapo ${it.image ? '' : 'solotexto'}` }, it.image && h('img', { src: `/media/${it.image}`, alt: '' }), it.text && h('h1', { class: size(it.text) }, it.text));
  return h('section', { class: 'juego' }, head(s), it.options ? options(s) : h('p', { class: 'escribe' }, 'Escribe tu respuesta en el móvil'));
}
function reveal(s) {
  if (s.item.type === 'bingo') return h('section', { class: 'cartela' }, h('h1', {}, s.bingo ? '¡Bingo!' : 'Fin del bingo'), s.bingo && h('p', {}, s.bingo));
  if (s.item.type === 'text') return h('section', { class: 'juego' }, h('h1', { class: 'menor' }, s.item.text), s.texts.length ? h('ul', { class: `notas ${s.texts.length > 12 ? 'muchas' : ''}` }, s.texts.slice(0, 30).map((t, i) => h('li', { class: `t${i % 4}` }, t.text, h('small', {}, t.name)))) : h('p', { class: 'escribe' }, 'Nadie se ha atrevido'));
  return h('section', { class: 'juego' }, head(s), options(s));
}
function bingo(s) {
  const last = s.shown ? s.songs.at(-1) : null, past = (s.shown ? s.songs.slice(0, -1) : s.songs).slice(-10).reverse();
  return h('section', { class: 'bingo' }, h('div', { class: 'bola' }, h('b', {}, s.drawn || '♪')),
    h('div', {}, h('h1', {}, last || (s.drawn ? '¿Qué canción es?' : s.item.text || 'Bingo musical')), h('p', {}, s.line ? `Línea de ${s.line}. ¡Falta el bingo!` : 'La primera fila completa canta línea'), past.length > 0 && h('ul', {}, past.map((x) => h('li', {}, x)))));
}
const rows = (list, cls) => h('ol', { class: `tabla ${cls || ''}` }, list.map((p, i) => h('li', { vars: { '--i': i } }, h('em', {}, p.place), h('span', {}, p.name, (p.team || p.members) && h('small', {}, p.team || plural(p.members, 'persona', 'personas'))), h('b', {}, p.score.toLocaleString('es-ES')))));
const ranking = (s) => h('section', { class: 'rank' }, h('h1', {}, 'Clasificación'), h('div', {}, s.teamRanking && rows(s.teamRanking.slice(0, 8), 'eq'), rows(s.ranking)));
function end(s) {
  const top = s.teamRanking?.[0] || s.ranking[0];
  if (!top) return h('section', { class: 'cartela' }, h('h1', {}, '¡Hasta la próxima!'));
  const lista = s.teamRanking || s.ranking, tie = lista.filter((x) => x.score === top.score);
  return h('section', { class: 'final' }, h('div', { class: 'ganador' }, h('p', {}, tie.length > 1 ? 'Empate' : 'Gana'), h('h1', {}, tie.slice(0, 3).map((x) => x.name).join(' y ')), h('p', {}, `${top.score.toLocaleString('es-ES')} puntos`)), rows(lista.slice(0, 8)));
}
