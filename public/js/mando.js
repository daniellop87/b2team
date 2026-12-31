import { bingoDe, MARCA, PRUEBAS } from './catalogo.js';
import { app, conFoco, confirmar, connect, failPage, h, keepAwake, lastPath, LETTERS, num, plural, rombo, show } from './comun.js';
import { avatar, icono } from './marca.js';

const id = lastPath();
app.className = 'mando';
keepAwake();
const cab = h('header'), info = h('div', { class: 'info' }), saltar = h('div'), people = h('section', { class: 'publico' }), bar = h('footer', { class: 'barra' });
let barKey, listKey, cabKey, s;
const send = connect({ role: 'host', id }, { state: (x) => { s = x; pinta(); }, gone: () => failPage('No encontramos ese evento en tu cuenta', '/panel', 'Ver tus eventos') });
// Mientras se está pulsando un botón de la lista no se redibuja: si no, el clic caería en un botón que ya no existe.
let pulsando = false;
function pinta() { if (!pulsando) conFoco(app, draw, '.barra .fuerte'); }
for (const el of [info, people]) el.addEventListener('pointerdown', () => { pulsando = true; });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (pulsando) { pulsando = false; setTimeout(pinta); } });
const cmd = (a, extra) => () => send({ t: 'cmd', a, seq: s.seq, ...extra });
const b = (label, a, extra, cls = '') => h('button', { class: `btn ${cls}`, onclick: cmd(a, extra) }, label);
const sure = (label, a, title, text, ok, cls = '') => h('button', { class: `btn ${cls}`, onclick: async () => { if (await confirmar(title, text, ok)) cmd(a)(); } }, label);
const MAIN = 'fuerte grande';
const auto = h('input', { type: 'checkbox', role: 'switch', onchange: () => cmd('auto', { v: auto.checked })() });
const autoBox = h('label', { class: 'auto' }, h('span', {}, h('strong', {}, 'Modo automático'), h('small', {}, 'Las pruebas pasan solas. El bingo, el pulsador y los retos te esperan.')), auto);

const interruptor = (k) => h('input', { type: 'checkbox', role: 'switch', onchange: (e) => cmd('sound', { v: { [k]: e.target.checked } })() });
const musica = interruptor('music'), voz = interruptor('voice'), volumen = h('input', { type: 'range', min: 0, max: 10, step: 1, 'aria-label': 'Volumen', onchange: () => cmd('sound', { v: { volume: Number(volumen.value) } })() });
const avisoSonido = h('p', { class: 'ojo', role: 'status', hidden: true });
const sonidoBox = h('section', { class: 'sonido' }, h('label', { class: 'auto' }, h('span', {}, h('strong', {}, 'Música')), musica), h('label', { class: 'auto' }, h('span', {}, h('strong', {}, 'Presentador'), h('small', {}, 'Lee las preguntas y los resultados')), voz), h('label', { class: 'auto' }, h('strong', {}, 'Volumen'), volumen));
function pintaSonido() {
  musica.checked = s.sound.music; voz.checked = s.sound.voice; if (document.activeElement !== volumen) volumen.value = s.sound.volume;
  const t = !s.tele.n ? 'La pantalla grande no está abierta.' : !s.tele.on && (s.sound.music || s.sound.voice) ? 'La pantalla no tiene sonido todavía: pulsa en ella «Pantalla completa y sonido».' : s.tele.on && s.sound.voice && !s.tele.voice ? 'Ese equipo no tiene voces en español, así que no habrá presentador. En Windows, prueba a abrir la pantalla con Edge.' : '';
  avisoSonido.textContent = t; avisoSonido.hidden = !t || s.phase === 'end';
}

// Mando de presentaciones y teclado: avanzar con la flecha derecha o Av Pág.
addEventListener('keydown', (e) => {
  if (!['ArrowRight', 'PageDown'].includes(e.code) || e.repeat || s?.phase === 'end') return;
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  e.preventDefault();
  bar.querySelector('button.fuerte.grande')?.click();
});

function controls() {
  const it = s.item, bingo = it?.type === 'bingo', next = s.next ? `Siguiente: ${PRUEBAS[s.next.type].name.toLowerCase()}` : 'Ver el resultado final', side = [];
  let main;
  if (s.phase === 'lobby') main = s.total ? b('Empezar', 'start', {}, MAIN) : h('a', { class: `btn ${MAIN}`, href: `/evento/${id}` }, 'Añadir pruebas');
  else if (s.phase === 'end') main = sure('Jugar otra vez', 'reset', '¿Empezar de cero?', 'Se borran los participantes y sus puntos. Si quieres guardar los resultados, descárgalos antes.', 'Empezar de cero', MAIN);
  else if (s.phase === 'ready') main = h('button', { class: `btn ${MAIN}`, disabled: true }, 'Empieza en un momento…');
  else if (s.phase === 'reveal') main = b(next, 'next', {}, MAIN);
  else if (bingo) {
    const cosa = bingoDe(it), solo = it.modo && it.modo !== 'musica';
    main = s.solas && s.drawn < s.songTotal ? b(`Parar las ${cosa.plural}`, 'solas', { v: false }, MAIN) : s.drawn < s.songTotal ? b(s.drawn ? cosa.otra : cosa.primera, 'draw', {}, MAIN) : b('Cerrar el bingo', 'reveal', {}, MAIN);
    if (solo && !s.solas && s.drawn < s.songTotal) side.push(b('Que salgan solas', 'solas', { v: true }));
    if (!solo && s.drawn && !s.shown) side.push(b('Enseñar el título', 'song'));
    side.push(sure('Cerrar sin bingo', 'reveal', '¿Cerrar el bingo?', 'Todavía no lo ha cantado nadie.', 'Cerrar'));
  } else if (s.reto) {
    const r = s.reto, n = r.equipos.length, otro = r.equipos[(r.turno + 1) % n], fin = b('Ver el resultado', 'reveal', {}, r.estado === 'fin' && (r.together || r.turno === n - 1) ? MAIN : '');
    if (r.estado === 'antes') { main = b(r.together || !r.equipos[0] ? 'Empezar el tiempo' : `Tiempo para ${r.equipos[r.turno]}`, 'crono', {}, MAIN); side.push(fin); }
    else if (r.estado === 'corre') {
      main = r.together ? b('Parar el tiempo', 'para', {}, MAIN) : h('div', { class: 'juicio' }, b('Pasar', 'pasa', {}, 'grande no'), b('¡Conseguido!', 'punto', {}, MAIN));
      if (!r.together) side.push(b('Parar el tiempo', 'para'));
    } else if (r.together) { main = fin; side.push(b('Otra ronda', 'crono')); }
    else if (r.turno < n - 1) { main = b(`Turno de ${otro}`, 'turno', {}, MAIN); side.push(fin); }
    else { main = fin; side.push(b('Otra vuelta', 'turno')); }
  } else if (it.type === 'pulsador') main = s.buzz.length ? h('div', { class: 'juicio' }, b('No vale', 'wrong', {}, 'grande no'), b('¡Correcto!', 'right', {}, MAIN)) : b('Enseñar la respuesta', 'reveal', {}, MAIN);
  else if (it.type === 'slide') main = b(next, 'next', {}, MAIN);
  else main = b('Cerrar respuestas', 'reveal', {}, MAIN);
  const libre = s.phase === 'reveal' || (s.phase === 'open' && !s.deadline && !['pulsador', 'reto'].includes(it.type));
  if (libre) side.push(b(s.overlay === 'ranking' ? 'Quitar clasificación' : 'Clasificación', 'overlay', { v: 'ranking' }));
  if (s.wallCount && (libre || s.phase === 'end')) side.push(b(s.overlay === 'wall' ? 'Quitar fotos' : 'Fotos', 'overlay', { v: 'wall' }));
  if (s.phase === 'end') side.push(h('a', { class: 'btn', href: `/api/eventos/${id}/resultados.csv` }, 'Descargar resultados'));
  if (['ready', 'open', 'reveal'].includes(s.phase)) side.push(sure('Terminar', 'end', '¿Terminar ahora?', 'En la pantalla saldrá el resultado final.', 'Terminar'));
  return [side.length > 0 && h('div', { class: 'fila' }, side), main];
}

const respuesta = (label, text) => h('p', { class: 'respuesta' }, label, h('strong', {}, text));
function detail() {
  const it = s.item;
  if (s.phase === 'lobby') return [
    h('div', { class: 'entrada' }, h('img', { src: `/qr/jugar/${s.code}`, alt: 'Código QR para jugar' }), h('div', {}, h('p', {}, 'Código para jugar'), h('p', { class: 'codigo' }, s.code), h('a', { href: `/pantalla/${s.code}`, target: '_blank' }, 'Abrir la pantalla grande'))),
    h('p', {}, 'En la tele o el proyector, abre ', h('b', {}, `${location.host}/pantalla/${s.code}`)),
    s.skipped > 0 && h('p', { class: 'ojo' }, `${plural(s.skipped, 'prueba está sin terminar y no saldrá', 'pruebas están sin terminar y no saldrán')}. `, h('a', { href: `/evento/${id}` }, 'Revisar'))];
  if (s.phase === 'end') return [h('h2', {}, s.players[0] ? `Gana ${s.teamRanking?.[0]?.name || s.players[0].name}` : 'Concurso terminado')];
  if (it.type === 'bingo') {
    const now = s.songs.at(-1), cosa = bingoDe(it);
    if (it.modo && it.modo !== 'musica') return [now ? h('div', { class: 'respuesta cancion' }, h('span', {}, `${cosa.uno} ${s.drawn} de ${s.songTotal}`), h('strong', {}, now)) : h('p', {}, `Saca la primera cuando la sala esté lista, o toca «Que salgan solas».`), h('p', {}, `Línea: ${s.line || 'nadie todavía'}. Bingo: ${s.bingo || 'nadie todavía'}.`)];
    return [now ? h('div', { class: 'respuesta cancion' }, h('span', {}, `Canción ${s.drawn} de ${s.songTotal}. Ponla ahora:`), h('strong', {}, now), h('a', { class: 'btn chico', target: '_blank', rel: 'noreferrer', href: `https://www.youtube.com/results?search_query=${encodeURIComponent(now)}` }, 'Buscar en YouTube')) : h('p', {}, 'Saca la primera canción cuando la sala esté lista. Solo tú ves el título.'),
      h('p', {}, `Línea: ${s.line || 'nadie todavía'}. Bingo: ${s.bingo || 'nadie todavía'}.`)];
  }
  if (s.reto) {
    const r = s.reto, corre = r.estado === 'corre';
    return [h('h2', {}, it.text), corre && s.tarjeta && h('div', { class: 'carta' }, h('span', {}, 'La tarjeta'), h('strong', {}, s.tarjeta)),
      s.phase === 'open' && r.estado === 'antes' && r.rules && respuesta('Léelo en voz alta', r.rules), s.phase === 'open' && r.estado === 'antes' && s.script && h('p', { class: 'ojo' }, s.script),
      s.phase === 'open' && h('p', {}, corre ? (r.together ? 'Cuando pares, suma el punto a quien gane.' : 'Toca «¡Conseguido!» por cada acierto. «Pasar» cambia de tarjeta.') : r.estado === 'fin' ? 'Si te has equivocado, corrige los aciertos aquí debajo.' : ''),
      r.equipos[0] ? h('ul', { class: 'cuenta' }, r.equipos.map((e, i) => h('li', { class: !r.together && i === r.turno && s.phase === 'open' ? 'ahora' : '' }, h('span', {}, e),
        s.phase === 'open' && h('button', { class: 'btn chico', 'aria-label': `Quitar un acierto a ${e}`, onclick: cmd('marca', { id: e, v: -1 }) }, '−'), h('b', {}, r.puntos[i]), s.phase === 'open' && h('button', { class: 'btn chico', 'aria-label': `Sumar un acierto a ${e}`, onclick: cmd('marca', { id: e, v: 1 }) }, '+'))))
        : h('p', { class: 'ojo' }, 'No hay equipos: se juega igual, pero no se reparten puntos. Los equipos se ponen en Ajustes.')];
  }
  return [h('h2', {}, it.text),
    s.phase !== 'ready' && ['quiz', 'poll', 'union'].includes(it.type) && h('ul', { class: 'opts' }, it.options.map((o, i) => h('li', {}, h('b', { class: `r${i}` }, LETTERS[i]), h('span', {}, o), s.correct === i && h('em', {}, 'Correcta'), s.counts && h('strong', {}, s.counts[i])))),
    it.type === 'numero' && respuesta('La cifra', `${num(s.answer)} ${it.unit || ''}`),
    it.type === 'orden' && respuesta('El orden bueno', h('span', {}, s.solution.map((o, i) => h('span', { class: 'linea' }, `${i + 1}. ${o}`)))),
    it.type === 'pulsador' && s.answer && respuesta('La respuesta', s.answer),
    it.type === 'pulsador' && s.phase === 'open' && (s.buzz.length
      ? h('div', { class: 'turno' }, avatar(s.buzz[0].avatar), h('div', {}, 'Responde', h('strong', {}, s.buzz[0].name), s.buzz.length > 1 && `Después: ${s.buzz.slice(1).map((x) => x.name).join(', ')}`))
      : h('p', {}, 'Esperando a que alguien pulse.')),
    !['slide', 'pulsador'].includes(it.type) && s.phase !== 'ready' && h('p', {}, `Han contestado ${s.answered} de ${s.count}`),
    s.texts?.length > 0 && h('ul', { class: 'textos' }, s.texts.map((t) => h('li', {}, h('span', {}, t.text, h('small', {}, t.name)), h('button', { class: 'btn chico', onclick: cmd('hide', { id: t.id }) }, 'Ocultar'))))];
}

async function saltarA(e, item) {
  const box = e.currentTarget.closest('details');
  if (s.phase === 'open' && !(await confirmar('¿Dejar esta prueba a medias?', 'Nadie recibirá sus puntos.', 'Saltar'))) return;
  box.open = false;
  cmd('go', { id: item.id })();
}
function draw() {
  document.title = `${s.title} · Mando · ${MARCA}`;
  if (!bar.isConnected) show(cab, avisoSonido, info, autoBox, sonidoBox, saltar, people, bar);
  auto.checked = s.auto; pintaSonido();
  const ck = [s.title, s.item?.id, s.deadline, s.phase].join();
  if (ck !== cabKey) {
    cabKey = ck;
    cab.replaceChildren(h('div', {}, h('a', { href: `/evento/${id}` }, s.title), s.item && h('small', {}, `Prueba ${s.index} de ${s.total}. ${PRUEBAS[s.item.type].name}`)),
      ...(s.deadline ? [rombo({ deadline: s.deadline, total: s.phase === 'ready' ? s.intro / 1000 : s.item.time })] : []));
  }
  info.replaceChildren(...detail().filter(Boolean));
  const lk = JSON.stringify([s.list, s.item?.id, s.phase === 'end', s.phase === 'lobby']);
  if (lk !== listKey) {
    listKey = lk;
    const abierto = saltar.querySelector('details')?.open;
    saltar.replaceChildren(...(s.list.length && s.phase !== 'end' ? [h('details', { open: abierto }, h('summary', {}, s.phase === 'lobby' ? 'Empezar por otra prueba' : 'Saltar a otra prueba'),
      h('ol', { class: 'lista' }, s.list.map((i) => h('li', {}, h('button', { 'aria-current': i.id === s.item?.id ? 'true' : null, onclick: (e) => saltarA(e, i) }, icono(i.type), h('span', {}, i.text || PRUEBAS[i.type].name))))))] : []));
  }
  people.replaceChildren(h('h3', {}, plural(s.count, 'participante', 'participantes')), h('ul', {}, s.players.map((p) => h('li', { class: p.on ? '' : 'fuera' }, avatar(p.avatar),
    h('span', {}, `${p.place}. ${p.name}`, h('small', {}, [p.team, !p.on && 'desconectado', s.phase === 'open' && p.done && 'ha contestado'].filter(Boolean).join(', '))), h('b', {}, num(p.score)),
    h('button', { class: 'btn chico', 'aria-label': `Expulsar a ${p.name}`, onclick: async () => { if (await confirmar(`¿Expulsar a ${p.name}?`, 'Pierde sus puntos, aunque puede volver a entrar.', 'Expulsar')) cmd('kick', { id: p.id })(); } }, 'Expulsar')))));
  // La barra solo se rehace si cambia de verdad: así un voto que entra no se come tu toque.
  const k = [s.phase, s.seq, s.overlay, s.total, s.wallCount, s.buzz?.length].join();
  if (k !== barKey) { barKey = k; bar.replaceChildren(...controls().filter(Boolean)); }
}
