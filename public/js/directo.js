import { app, connect, failPage, glass, h, keepAwake, lastPath, LETTERS, plural, show } from './comun.js';
const id = lastPath();
app.className = 'mando';
keepAwake();
const NAMES = { quiz: 'Pregunta', poll: 'Votación', text: 'Respuesta libre', slide: 'Foto o mensaje', bingo: 'Bingo musical' };
const info = h('div', { class: 'info' }), people = h('section', { class: 'gente' }), bar = h('footer', { class: 'barra' });
let barKey, s;
const send = connect({ role: 'host', id }, { state: (x) => { s = x; draw(); }, gone: () => failPage('No encontramos ese evento en tu cuenta', '/panel', 'Ver tus eventos') });
const cmd = (a, extra) => () => send({ t: 'cmd', a, seq: s.seq, ...extra });
const b = (label, a, extra, main) => h('button', { class: `btn ${main ? 'fuerte grande' : ''}`, onclick: cmd(a, extra) }, label);
const sure = (label, q, a) => h('button', { class: 'btn', onclick: () => { if (confirm(q)) cmd(a)(); } }, label);

function controls() {
  const it = s.item, bingo = it?.type === 'bingo', next = s.next ? `Siguiente: ${NAMES[s.next.type].toLowerCase()}` : 'Ver el resultado final';
  const side = [];
  let main;
  if (s.phase === 'lobby') main = s.total ? b('Empezar', 'start', {}, true) : h('a', { class: 'btn fuerte grande', href: `/evento/${id}` }, 'Añadir pruebas');
  else if (s.phase === 'end') main = h('button', { class: 'btn fuerte grande', onclick: () => { if (confirm('Se borran los participantes y los puntos para empezar de cero. Si quieres guardar los resultados, descárgalos antes.')) cmd('reset')(); } }, 'Jugar otra vez');
  else if (s.phase === 'reveal') main = b(next, 'next', {}, true);
  else if (bingo) {
    main = s.drawn < s.songTotal ? b(s.drawn ? 'Siguiente canción' : 'Primera canción', 'draw', {}, true) : b('Cerrar el bingo', 'reveal', {}, true);
    if (s.drawn && !s.shown) side.push(b('Enseñar el título', 'song'));
    side.push(sure('Cerrar sin bingo', '¿Cerrar el bingo aunque nadie lo haya cantado?', 'reveal'));
  } else if (it.type === 'slide') main = b(next, 'next', {}, true);
  else main = b('Cerrar respuestas', 'reveal', {}, true);
  if (s.phase === 'reveal' || (s.phase === 'open' && !s.deadline)) side.push(b(s.overlay === 'ranking' ? 'Quitar clasificación' : 'Clasificación', 'overlay', { v: 'ranking' }));
  if (s.wallCount && s.phase !== 'lobby' && !(s.phase === 'open' && s.deadline)) side.push(b(s.overlay === 'wall' ? 'Quitar fotos' : 'Fotos', 'overlay', { v: 'wall' }));
  if (s.phase === 'end') side.push(h('a', { class: 'btn', href: `/api/eventos/${id}/resultados.csv` }, 'Descargar resultados'));
  if (s.phase === 'open' || s.phase === 'reveal') side.push(sure('Terminar', '¿Terminar el concurso ahora y enseñar el resultado final?', 'end'));
  return [side.length > 0 && h('div', { class: 'fila' }, side), main];
}
function detail() {
  const it = s.item;
  if (s.phase === 'lobby') return [h('p', { class: 'suave' }, 'Abre esta dirección en la tele o el proyector:'), h('p', { class: 'dir' }, h('a', { href: `/pantalla/${s.code}`, target: '_blank' }, `${location.host}/pantalla/${s.code}`)),
    h('p', {}, 'Los jugadores entran con el código ', h('b', { class: 'codigo' }, s.code)),
    s.skipped > 0 && h('p', { class: 'ojo' }, `${plural(s.skipped, 'prueba está sin terminar y no saldrá', 'pruebas están sin terminar y no saldrán')}. `, h('a', { href: `/evento/${id}` }, 'Revisar'))];
  if (s.phase === 'end') return [h('h2', {}, s.players[0] ? `Gana ${s.teamRanking?.[0]?.name || s.players[0].name}` : 'Concurso terminado')];
  if (it.type === 'bingo') {
    const now = s.songs.at(-1);
    return [now ? h('div', { class: 'cancion' }, h('small', {}, `Canción ${s.drawn} de ${s.songTotal}. Ponla ahora:`), h('strong', {}, now), h('a', { class: 'btn', target: '_blank', rel: 'noreferrer', href: `https://www.youtube.com/results?search_query=${encodeURIComponent(now)}` }, 'Buscar en YouTube')) : h('p', {}, 'Saca la primera canción cuando la sala esté lista. Solo tú ves el título.'),
      h('p', {}, `Línea: ${s.line || 'nadie todavía'}. Bingo: ${s.bingo || 'nadie todavía'}.`)];
  }
  return [h('h2', {}, it.text),
    it.options && h('ul', { class: 'opts' }, it.options.map((o, i) => h('li', { class: s.correct === i ? 'ok' : '' }, h('b', { class: `t${i}` }, LETTERS[i]), h('span', {}, o), s.correct === i && h('em', {}, 'Correcta'), s.counts && h('strong', {}, s.counts[i])))),
    it.type !== 'slide' && h('p', {}, `Han contestado ${s.answered} de ${s.count}`),
    s.texts?.length > 0 && h('ul', { class: 'textos' }, s.texts.map((t) => h('li', {}, h('span', {}, t.text, h('small', {}, t.name)), h('button', { class: 'btn chico', onclick: cmd('hide', { id: t.id }) }, 'Ocultar'))))];
}
let timerFor, timer;
function draw() {
  document.title = `${s.title} · Mando`;
  if (!bar.isConnected) show(info, people, bar);
  if (timerFor !== s.deadline) { timerFor = s.deadline; timer = s.deadline && glass(s.deadline, s.item.time, '48px'); }
  info.replaceChildren(...[h('header', {}, h('div', {}, h('a', { href: `/evento/${id}` }, s.title), s.item && h('small', {}, `Prueba ${s.index} de ${s.total}. ${NAMES[s.item.type]}`)), timer || null), detail()].flat(2).filter(Boolean));
  if (s.deadline && timer) { const t = glass(s.deadline, s.item.time, '48px'); timer.replaceWith(t); timer = t; }
  people.replaceChildren(h('h3', {}, plural(s.count, 'participante', 'participantes')), h('ul', {}, s.players.map((p) => h('li', { class: p.on ? '' : 'fuera' }, h('span', {}, `${p.place}. ${p.name}`, h('small', {}, [p.team, !p.on && 'desconectado', s.phase === 'open' && p.done && 'ha contestado'].filter(Boolean).join(', '))), h('b', {}, p.score.toLocaleString('es-ES')),
    h('button', { class: 'btn chico', 'aria-label': `Expulsar a ${p.name}`, onclick: () => { if (confirm(`¿Expulsar a ${p.name}? Pierde sus puntos.`)) cmd('kick', { id: p.id })(); } }, 'Expulsar')))));
  // La barra solo se rehace si cambia de verdad: así un voto que entra no se come tu toque.
  const k = [s.phase, s.seq, s.overlay, s.total, s.wallCount].join();
  if (k !== barKey) { barKey = k; bar.replaceChildren(...controls().filter(Boolean)); }
}
