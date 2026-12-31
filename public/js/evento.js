import { bingoDe, BINGOS, CONOCERSE, contraste, HEX, IDEAS, MARCA, MAX_EQUIPOS, MAX_NOMBRE_EQUIPO, MAX_PETICIONES, MUSICAS, musicaDe, number, PRUEBAS, TEMAS, TIPOS } from './catalogo.js';
import { act, api, app, conFoco, confirmar, euros, failPage, h, lastPath, LETTERS, num, plural, show, shrink, toast, vestir } from './comun.js';
import { ajusta, marco } from './escena.js';
import { icono, logo } from './marca.js';
import { crearSonido } from './sonido.js';

const id = lastPath(), url = `/api/eventos/${id}`;
const NEW = {
  quiz: { options: ['', '', '', ''], correct: -1, time: 20 }, poll: { options: ['', '', ''], time: 20 }, union: { options: ['', '', ''], time: 20 }, numero: { answer: null, unit: '', time: 30 },
  orden: { options: ['', '', '', ''], time: 40 }, pulsador: { answer: '' }, nube: { time: 40 }, text: { time: 60 }, slide: {}, bingo: { text: 'Bingo', modo: 'numeros', songs: [] },
  reto: { rules: '', script: '', cards: [], visible: false, together: false, points: 200, time: 60 },
};
const LIMITE = { quiz: [2, 4], poll: [2, 4], union: [2, 4], orden: [3, 5] };
app.className = 'ancho';
let ev, pricing, packs, tab = 'pruebas', openItem = null, dirty = false, saving = null, saveTimer, resuelta = false, autoTocado = false, sonidoTocado = false, avisado = false;
const ventana = Math.random().toString(36).slice(2, 14);
const status = h('span', { class: 'suave', role: 'status' }, 'Todo guardado');
const body = h('div', { class: 'pila' }), tabs = h('nav', { class: 'pestanas', 'aria-label': 'Secciones' }), vista = h('div', { class: 'vista' });
const locked = () => !['lobby', 'end'].includes(ev.phase);

function touch(item) {
  if (item) delete item.sample;
  dirty = true; status.textContent = 'Guardando…'; pintaVista();
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 700);
}
async function save() {
  clearTimeout(saveTimer);
  if (saving) await saving;
  if (!dirty) return;
  dirty = false;
  saving = (async () => {
    const sent = [...ev.items], tocado = [autoTocado, sonidoTocado];
    autoTocado = sonidoTocado = false;
    try {
      // El modo automático y el sonido también se cambian desde el mando: solo se mandan si se han tocado aquí.
      const { issues, rev } = await api(url, { title: ev.title, config: { ...ev.config, auto: tocado[0] ? ev.config.auto : undefined, sound: tocado[1] ? ev.config.sound : undefined }, items: sent, tab: ventana, rev: ev.rev }, 'PUT');
      ev.rev = rev; avisado = false;
      sent.forEach((it, i) => { it.issue = issues[i]; const el = document.getElementById(`falta-${key(it)}`); if (el) { el.textContent = it.issue || ''; el.hidden = !it.issue; } });
      if (!dirty) status.textContent = 'Todo guardado';
    } catch (e) {
      dirty = true; status.textContent = 'Sin guardar'; autoTocado ||= tocado[0]; sonidoTocado ||= tocado[1];
      if (!avisado) toast(e.message);
      if (!e.status || e.status >= 500) { avisado = true; status.textContent = 'Sin guardar. Reintentando…'; clearTimeout(saveTimer); saveTimer = setTimeout(save, 5000); }
    }
  })();
  await saving; saving = null;
}
addEventListener('online', () => save());
addEventListener('beforeunload', (e) => { if (dirty || saving) { save(); e.preventDefault(); } });
const keys = new WeakMap(); let seq = 0;
const key = (it) => { if (!keys.has(it)) keys.set(it, ++seq); return keys.get(it); };

// ---------- vista previa: la misma escena que saldrá en la tele ----------
function pintaVista() {
  const base = { kind: ev.kind, look: ev.config.look, title: ev.title, code: ev.code, host: location.host, teams: [], people: [], count: 0, wall: ev.contribs.filter((c) => c.status === 'approved' && c.kind !== 'question').map((c) => ({ author: c.author, text: c.text, image: c.image })) };
  const it = tab === 'pruebas' && openItem;
  let s = { ...base, phase: 'lobby' };
  if (it) {
    const n = { quiz: [3, 14, 2, 5], poll: [9, 6, 4, 2], union: [9, 6, 4, 2] }[it.type], opts = it.options?.map((o, i) => o || `Opción ${LETTERS[i]}`);
    s = { ...base, phase: resuelta && it.type !== 'slide' ? 'reveal' : 'open', index: ev.items.indexOf(it) + 1, total: ev.items.length, count: 24, answered: 15, frozen: Math.round((it.time || 0) * .7), buzz: [], drawn: resuelta ? 1 : 3, songs: it.modo === 'numeros' ? ['7', '63', '22'] : (it.songs || []).filter((x) => x.trim()).slice(0, 3), shown: bingoDe(it) !== BINGOS.musica, bingo: 'Lucía', tarjeta: it.visible ? it.cards?.[0] : undefined,
      reto: it.type === 'reto' ? { rules: it.rules, together: it.together, valor: it.points, equipos: ev.config.teams.length ? ev.config.teams : [''], puntos: (ev.config.teams.length ? ev.config.teams : ['']).map((_, i) => [3, 2, 1][i] || 0), turno: 0, estado: it.visible ? 'corre' : 'antes', hechas: 3 } : undefined,
      item: { ...it, options: opts, text: it.text || (it.type === 'slide' && it.image ? '' : 'Tu pregunta saldrá aquí') }, counts: n && opts.map((_, i) => n[i]), correct: it.type === 'quiz' && it.correct >= 0 ? it.correct : undefined, answer: it.type === 'numero' ? it.answer ?? 0 : it.answer,
      union: (ev.config.teams.length ? ev.config.teams : ['']).slice(0, 4).map((name, i) => ({ name, juntos: 5 - i, de: 5, points: 1000 - i * 250 })),
      near: [{ name: 'Lucía', avatar: [2, 1, 4], value: it.answer ?? 0, points: 1000 }], solution: opts, perfect: 4, winner: { name: 'Lucía', avatar: [2, 1, 4] }, texts: [{ name: 'Lucía', text: 'Aquí saldrán las respuestas' }], cloud: [{ w: 'aquí', n: 3 }, { w: 'saldrán', n: 2 }, { w: 'palabras', n: 4 }] };
  }
  conFoco(vista, () => vista.replaceChildren(h('div', { inert: true }, marco(s)), ...(it && it.type !== 'slide' ? [h('div', { class: 'conmuta', role: 'group', 'aria-label': 'Qué ver' }, [['Mientras juegan', false], ['Resultado', true]].map(([l, v]) => h('button', { type: 'button', 'aria-pressed': String(resuelta === v), onclick: () => { resuelta = v; pintaVista(); } }, l)))] : [h('p', { class: 'suave' }, it ? 'Así saldrá en la pantalla grande' : 'Pantalla de entrada')])));
  ajusta(vista);
}

// ---------- pruebas ----------
function photoField(it, k = 'image', label = 'foto', opts) {
  const box = h('div', { class: 'subida' });
  const draw = () => box.replaceChildren(...[
    it[k] && h('img', { src: `/media/${it[k]}`, alt: '' }),
    h('label', { class: 'btn chico' }, it[k] ? `Cambiar ${label}` : `Añadir ${label}`, h('input', { type: 'file', class: 'oculto', accept: 'image/jpeg,image/png,image/webp', onchange: act(async (e) => {
      const f = e.target.files[0]; if (!f) return;
      it[k] = (await api(`${url}/foto`, { photo: await shrink(f, opts) })).image; touch(it); draw(); opts?.done?.();
    }) })),
    it[k] && h('button', { class: 'enlace', type: 'button', onclick: () => { it[k] = null; touch(it); draw(); opts?.done?.(); } }, 'Quitar')].filter(Boolean));
  draw(); return box;
}
const casilla = (it, k, label, desc) => h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: it[k] === true, onchange: (e) => { it[k] = e.target.checked; touch(it); } }), h('span', {}, label, desc && h('small', {}, desc)));
function editor(it) {
  const set = (k, conv = (x) => x) => (e) => { it[k] = conv(e.target.value); touch(it); };
  const [min, max] = LIMITE[it.type] || [], opts = it.options && h('div', { class: 'pila corta' });
  const drawOpts = () => conFoco(opts, () => opts.replaceChildren(...it.options.map((o, i) => h('div', { class: 'opcion' },
    it.type === 'quiz' ? h('label', { class: `letra r${i} ${it.correct === i ? 'marcada' : ''}`, title: 'Marcar como correcta' }, h('input', { type: 'radio', name: `ok-${key(it)}`, checked: it.correct === i, 'aria-label': `${LETTERS[i]} es la correcta`, onchange: () => { it.correct = i; touch(it); drawOpts(); } }), it.correct === i ? '✓' : LETTERS[i])
      : h('span', { class: `letra r${i % 4}` }, it.type === 'orden' ? i + 1 : LETTERS[i]),
    h('input', { value: o, maxlength: 80, 'aria-label': `Opción ${LETTERS[i]}`, placeholder: it.type === 'orden' ? `Va en el puesto ${i + 1}` : `Opción ${LETTERS[i]}`, oninput: (e) => { it.options[i] = e.target.value; touch(it); } }),
    it.options.length > min && h('button', { type: 'button', class: 'btn chico', 'aria-label': `Quitar opción ${LETTERS[i]}`, onclick: () => {
      it.options.splice(i, 1); if (it.correct === i) it.correct = -1; else if (it.correct > i) it.correct--; touch(it); drawOpts(); } }, 'Quitar'))),
  ...(it.options.length < max ? [h('button', { type: 'button', class: 'enlace', onclick: () => { it.options.push(''); touch(it); drawOpts(); } }, 'Añadir opción')] : [])), '.enlace');
  if (opts) vestir(opts, ev.config.look), drawOpts();
  const ayuda = { quiz: 'Toca la letra de la respuesta correcta.', poll: 'Sin respuesta correcta: se ve qué vota la sala.', union: 'Ninguna es la correcta: puntúa el equipo que más coincide. Funciona mejor con equipos, que se ponen en Ajustes.', orden: 'Escríbelas en el orden bueno. En los móviles saldrán mezcladas.' }[it.type];
  const cifra = it.type === 'numero' && h('input', { value: it.answer === null || it.answer === undefined ? '' : num(it.answer), inputmode: 'decimal', maxlength: 20, placeholder: '1.250', oninput: (e) => { it.answer = number(e.target.value); touch(it); } });
  return h('div', { class: 'pila cuerpo' },
    h('label', { class: 'campo' }, it.type === 'slide' ? 'Texto' : it.type === 'bingo' ? 'Título' : it.type === 'reto' ? 'Nombre del reto' : 'Pregunta', h('textarea', { rows: 2, maxlength: 240, value: it.text || '', oninput: set('text') })),
    opts && h('div', { class: 'pila corta' }, h('p', { class: 'suave' }, ayuda), opts),
    it.type === 'numero' && h('div', { class: 'par' }, h('label', { class: 'campo' }, 'Cifra correcta', cifra), h('label', { class: 'campo' }, 'Unidad (si hace falta)', h('input', { value: it.unit || '', maxlength: 16, placeholder: 'años, km, €…', oninput: set('unit') }))),
    it.type === 'pulsador' && h('label', { class: 'campo' }, 'Respuesta', h('small', {}, 'Solo la ves tú en el mando, hasta que se resuelve.'), h('input', { value: it.answer || '', maxlength: 120, oninput: set('answer') })),
    it.type === 'bingo' && h('label', { class: 'campo' }, 'Tipo de bingo', h('select', { onchange: (e) => { const antes = BINGOS[it.modo || 'musica'].title; it.modo = e.target.value; if (it.modo !== 'numeros' && it.songs[0] === '1') it.songs = []; if (!it.text || it.text === antes) it.text = BINGOS[it.modo].title; touch(it); draw(); } }, Object.entries(BINGOS).map(([v, b]) => h('option', { value: v, selected: (it.modo || 'musica') === v }, b.name)))),
    it.type === 'bingo' && it.modo === 'numeros' && h('p', { class: 'suave' }, 'Del 1 al 90. La pantalla saca las bolas y cada móvil recibe su cartón. No hay nada más que preparar.'),
    it.type === 'bingo' && it.modo !== 'numeros' && h('label', { class: 'campo' }, it.modo === 'palabras' ? 'Palabras o frases' : 'Canciones', h('small', {}, it.modo === 'palabras' ? 'Una por línea, 16 como mínimo: productos, nombres del equipo, frases que se oyen en la oficina…' : 'Una por línea, 16 como mínimo. La música la pones tú desde tu equipo.'),
      h('textarea', { rows: 10, value: (it.songs || []).join('\n'), oninput: set('songs', (v) => v.split('\n')) })),
    it.type === 'reto' && [
      h('label', { class: 'campo' }, 'Reglas', h('small', {}, 'Salen en la pantalla grande y en los móviles.'), h('textarea', { rows: 3, maxlength: 240, value: it.rules, oninput: set('rules') })),
      h('label', { class: 'campo' }, 'Notas para quien presenta', h('small', {}, 'Qué hace falta y qué hacer. Solo salen en el mando.'), h('textarea', { rows: 2, maxlength: 300, value: it.script, oninput: set('script') })),
      h('label', { class: 'campo' }, 'Tarjetas (si hacen falta)', h('small', {}, 'Una por línea: películas, palabras, objetos… Salen de una en una, en orden distinto cada vez.'), h('textarea', { rows: 5, value: it.cards.join('\n'), oninput: set('cards', (v) => v.split('\n')) })),
      h('div', { class: 'fila' }, casilla(it, 'visible', 'Enseñar las tarjetas a todos', 'Si no, solo las ves tú en el mando'), casilla(it, 'together', 'Todos a la vez', 'Si no, juegan por turnos')),
      !ev.config.teams.length && h('p', { class: 'nota' }, 'Para repartir puntos hacen falta equipos. Ponlos en Ajustes.')],
    !['bingo', 'reto'].includes(it.type) && photoField(it),
    h('div', { class: 'fila' }, it.time && h('label', { class: 'campo tiempo' }, it.type === 'reto' ? 'Tiempo por turno' : 'Tiempo', h('select', { onchange: set('time', Number) }, [...new Set([...(it.type === 'reto' ? [30, 45, 60, 90, 120, 180, 300] : [10, 15, 20, 30, 40, 60, 90, 120]), it.time])].sort((a, b) => a - b).map((t) => h('option', { value: t, selected: t === it.time }, `${t} s`)))),
      it.type === 'reto' && h('label', { class: 'campo tiempo' }, 'Por acierto', h('select', { onchange: set('points', Number) }, [...new Set([100, 200, 300, 500, 1000, it.points])].sort((a, b) => a - b).map((t) => h('option', { value: t, selected: t === it.points }, `${num(t)} puntos`)))),
      ['quiz', 'numero', 'orden', 'pulsador', 'union'].includes(it.type) && casilla(it, 'double', 'Vale doble', 'El doble de puntos'), it.type === 'quiz' && casilla(it, 'unveil', 'Descubrir la foto', 'Empieza borrosa y se aclara')));
}
let arrastra = null;
function drawItems() {
  const move = (i, d) => { const [x] = ev.items.splice(i, 1); ev.items.splice(i + d, 0, x); touch(); draw(); };
  const pend = ev.items.filter((i) => i.issue).length;
  return [
    locked() && h('p', { class: 'nota' }, 'El concurso está en directo. Cuando termine podrás volver a editarlo.'),
    pend > 0 && !locked() && h('p', { class: 'nota' }, `${plural(pend, 'prueba está por terminar', 'pruebas están por terminar')}. Las que se queden así no saldrán en directo.`),
    h('ol', { class: 'items', inert: locked() }, ev.items.map((it, i) => h('li', { class: openItem === it ? 'abierto' : '',
      ondragover: (e) => { if (arrastra !== null) { e.preventDefault(); e.currentTarget.classList.add('encima'); } }, ondragleave: (e) => e.currentTarget.classList.remove('encima'),
      ondrop: (e) => { e.preventDefault(); if (arrastra !== null && arrastra !== i) { const [x] = ev.items.splice(arrastra, 1); ev.items.splice(i, 0, x); touch(); } arrastra = null; draw(); } },
    h('div', { class: 'item', draggable: 'true', ondragstart: (e) => { arrastra = i; e.dataTransfer.effectAllowed = 'move'; }, ondragend: () => { arrastra = null; } },
      h('button', { type: 'button', class: 'abrir', 'data-foco': `abrir-${key(it)}`, 'aria-expanded': String(openItem === it), onclick: () => { openItem = openItem === it ? null : it; resuelta = false; draw(); } },
        icono(it.type), h('span', {}, h('small', {}, `${i + 1}. ${PRUEBAS[it.type].name}${it.double ? ', vale doble' : ''}`), h('strong', {}, it.text || 'Sin texto'), h('span', { class: 'falta', id: `falta-${key(it)}`, hidden: !it.issue }, it.issue || ''))),
      h('div', { class: 'mover' },
        h('button', { type: 'button', class: 'btn chico', disabled: i === 0, 'data-foco': `sube-${key(it)}`, 'aria-label': 'Subir', onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'btn chico', disabled: i === ev.items.length - 1, 'data-foco': `baja-${key(it)}`, 'aria-label': 'Bajar', onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', class: 'btn chico', onclick: () => { const c = structuredClone(it); ev.items.splice(i + 1, 0, c); openItem = c; touch(); draw(); } }, 'Copiar'),
        h('button', { type: 'button', class: 'btn chico', onclick: async () => { if (await confirmar('¿Borrar esta prueba?', it.text)) { ev.items.splice(ev.items.indexOf(it), 1); if (openItem === it) openItem = null; touch(); draw(); } } }, 'Borrar'))),
    openItem === it && editor(it)))),
    !locked() && h('section', { class: 'anadir' }, h('h2', {}, 'Añadir una prueba'), h('div', { class: 'galeria' }, Object.entries(PRUEBAS).map(([t, p]) => h('button', { type: 'button', onclick: t === 'reto' ? act(() => biblioteca('retos')) : () => add({ type: t, text: '', ...structuredClone(NEW[t]) }) }, icono(t), h('span', {}, h('strong', {}, p.name), p.desc))),
        h('button', { type: 'button', class: 'biblio', onclick: act(() => biblioteca()) }, h('span', {}, h('strong', {}, 'Elegir de la biblioteca'), 'Juegos y preguntas ya escritos, por temas'))),
      h('h3', {}, 'Para conoceros mejor'), h('p', { class: 'suave' }, 'Lo rellena cada persona desde su móvil, antes de empezar.'),
      h('div', { class: 'galeria' }, CONOCERSE.map((j) => h('button', { type: 'button', onclick: () => conoceos(j) }, icono(j.icono), h('span', {}, h('strong', {}, j.name), j.desc)))))];
}
function add(...its) {
  if (its.some((x) => x.type === 'reto') && !ev.config.teams.length) { ev.config.teams = ['Equipo 1', 'Equipo 2']; toast('Hemos puesto dos equipos. Cambia los nombres en Ajustes.'); }
  its.forEach((it) => { it.issue = null; ev.items.push(it); }); openItem = its.length === 1 ? its[0] : null; resuelta = false; tab = 'pruebas'; touch(); draw(); document.querySelector('.items > li:last-child')?.scrollIntoView({ block: its.length === 1 ? 'start' : 'end', behavior: 'smooth' }); }
// Pide a cada persona lo que hace falta para el juego. Cuando contesten, en «Invitados» se convierte en preguntas.
function conoceos({ pide: [tipo, text] }) {
  const l = ev.config.peticiones;
  if (!l.some((p) => p.tipo === tipo && p.text === text)) {
    if (l.length >= MAX_PETICIONES) return toast(`Caben ${MAX_PETICIONES} peticiones. Quita alguna en «Invitados».`);
    l.push({ id: Math.random().toString(36).slice(2, 10), tipo, text }); touch();
  }
  tab = 'aportes'; draw(); scrollTo(0, 0); toast('Manda el enlace. Cuando contesten, pulsa «Hacer preguntas» aquí mismo.');
}
async function biblioteca(abre) {
  packs ??= await api('/api/biblioteca');
  const sel = new Set(), orden = [...packs].sort((a, b) => b.for.includes(ev.kind) - a.for.includes(ev.kind));
  let pack = orden.find((p) => p.id === abre) || orden[0];
  const lista = h('div', { class: 'banco' }), ok = h('button', { class: 'btn fuerte', value: 'si', disabled: true }, 'Añadir'), chips = h('div', { class: 'chips' });
  const cuenta = () => { ok.disabled = !sel.size; ok.textContent = sel.size ? `Añadir ${sel.size}` : 'Añadir'; };
  const pinta = () => {
    chips.replaceChildren(...orden.map((p) => h('button', { type: 'button', 'aria-pressed': String(p === pack), onclick: () => { pack = p; pinta(); } }, p.name)));
    lista.replaceChildren(h('button', { type: 'button', class: 'enlace', onclick: () => { pack.items.forEach((i) => sel.add(i)); pinta(); cuenta(); } }, 'Elegir todas'), ...pack.items.map((it) => h('label', {}, h('input', { type: 'checkbox', checked: sel.has(it), onchange: (e) => { if (e.target.checked) sel.add(it); else sel.delete(it); cuenta(); } }), icono(it.type), h('span', {}, it.text, h('small', {}, it.type === 'reto' ? it.rules : it.sample ? 'Para personalizar' : it.type === 'quiz' ? it.options[it.correct] : it.type === 'numero' ? `${num(it.answer)} ${it.unit}` : it.type === 'orden' ? it.options.join(', ') : PRUEBAS[it.type].name)))));
  };
  pinta();
  const d = h('dialog', { class: 'dialogo ancha', onclose: () => { d.remove(); if (d.returnValue === 'si' && sel.size) add(...[...sel].map((i) => structuredClone(i))); } }, h('form', { method: 'dialog' }, h('h2', {}, 'Biblioteca de preguntas'), chips, lista, h('div', { class: 'fila' }, h('button', { class: 'btn', value: 'no' }, 'Cancelar'), abre === 'retos' && h('button', { class: 'btn', value: 'no', onclick: () => add({ type: 'reto', text: '', ...structuredClone(NEW.reto) }) }, 'Escribir el mío'), ok)));
  document.body.append(d); d.showModal();
}

// ---------- diseño ----------
function drawDesign() {
  const look = ev.config.look, orden = Object.entries(TEMAS).sort(([a], [b]) => (b === TIPOS[ev.kind].theme) - (a === TIPOS[ev.kind].theme));
  const color = h('input', { type: 'color', value: look.accent || TEMAS[look.theme].acento, 'aria-label': 'Color principal', oninput: (e) => { look.accent = e.target.value; touch(); aviso(); } });
  const nota = h('p');
  const aviso = () => { const flojo = look.accent && HEX.test(look.accent) && contraste(look.accent, TEMAS[look.theme].fondo) < 1.6; nota.className = flojo ? 'nota' : 'suave'; nota.textContent = flojo ? 'Ese color casi no se distingue del fondo de este estilo. Lo hemos ajustado un poco para que se vea.' : 'Se usa en botones, reloj y podio. El color del texto se ajusta solo.'; };
  aviso();
  return [
    h('fieldset', { class: 'temas', disabled: locked() }, h('legend', {}, 'Estilo'), orden.map(([k, t]) => h('label', {}, h('input', { type: 'radio', name: 'tema', value: k, checked: look.theme === k, onchange: () => { look.theme = k; look.accent = null; touch(); draw(); } }),
      h('div', { class: 'mini', inert: true }, marco({ phase: 'lobby', kind: ev.kind, look: { theme: k, welcome: look.welcome }, title: ev.title, code: ev.code, host: location.host, people: [], count: 0 })), h('span', {}, h('strong', {}, t.name), t.desc)))),
    h('fieldset', { class: 'tarjeta pila', disabled: locked() },
      h('div', { class: 'campo' }, h('strong', {}, 'Color principal'), h('div', { class: 'fila' }, color, look.accent && h('button', { type: 'button', class: 'enlace', onclick: () => { look.accent = null; touch(); draw(); } }, 'Volver al del estilo')), nota),
      h('div', { class: 'campo' }, h('strong', {}, ev.kind === 'boda' ? 'Vuestro monograma o logotipo' : 'Logotipo'), h('p', { class: 'suave' }, 'Sale en la pantalla, en los móviles y en los carteles. Mejor en PNG con fondo transparente.'), photoField(look, 'logo', 'imagen', { max: 700, png: true })),
      h('label', { class: 'campo' }, 'Mensaje de bienvenida', h('input', { value: look.welcome, maxlength: 90, oninput: (e) => { look.welcome = e.target.value; touch(); } })))];
}

// ---------- aportaciones ----------
const contribUrl = () => `${location.origin}/aportar/${ev.contribToken}`;
const copy = (text) => act(async () => { try { await navigator.clipboard.writeText(text); toast('Enlace copiado'); } catch { prompt('Copia el enlace:', text); } });
// Convierte lo que ha contestado alguien en «¿quién ha sido?», con otros invitados como respuestas falsas.
const nombre = (a) => a.trim().toLowerCase();
const aPregunta = (c) => { const bien = Math.floor(Math.random() * c.options.length), o = c.options.slice(1); o.splice(bien, 0, c.options[0]); return { type: 'quiz', text: c.text, options: o, correct: bien, time: 20 }; };
function quienHaSido(c) {
  if (c.kind === 'question') return aPregunta(c); // la mentira, ya con sus dos verdades
  const otros = [...new Map(ev.contribs.filter((x) => nombre(x.author) !== nombre(c.author)).map((x) => [nombre(x.author), x.author])).values()].sort(() => Math.random() - .5).slice(0, 3);
  if (!otros.length) otros.push('');
  const correct = Math.floor(Math.random() * (otros.length + 1)); otros.splice(correct, 0, c.author);
  return { type: 'quiz', text: c.image ? '¿De quién es esta foto?' : `¿Quién ha dicho esto? «${c.text.slice(0, 205)}»`, ...(c.image && { image: c.image, unveil: true }), options: otros, correct, time: 20 };
}
const usada = (c) => ev.items.some((it) => (c.image ? it.image === c.image : c.kind === 'question' ? it.text === c.text && c.options.every((o) => it.options?.includes(o)) : it.text === quienHaSido(c).text));
function peticiones() {
  const lista = ev.config.peticiones, cambia = () => { touch(); draw(); };
  const pon = (tipo, text) => { lista.push({ id: Math.random().toString(36).slice(2, 10), tipo, text }); cambia(); if (!text) document.querySelector('.peticiones li:last-child input')?.focus(); };
  const ideas = IDEAS[ev.kind].filter(([, t]) => !lista.some((p) => p.text === t)), cabe = lista.length < MAX_PETICIONES;
  return h('fieldset', { class: 'tarjeta pila', disabled: locked() }, h('h2', {}, '¿Qué quieres pedirles?'), h('p', { class: 'suave' }, 'Cada invitado lo contesta desde su móvil, de una en una. Luego lo conviertes en preguntas con un toque.'),
    lista.length > 0 && h('ol', { class: 'peticiones' }, lista.map((p, i) => {
      const r = ev.contribs.filter((c) => c.peticion?.id === p.id), libres = r.filter((c) => !usada(c));
      return h('li', {}, h('select', { 'aria-label': 'Qué se pide', onchange: (e) => { p.tipo = e.target.value; touch(); } }, h('option', { value: 'foto', selected: p.tipo === 'foto' }, 'Foto'), h('option', { value: 'texto', selected: p.tipo === 'texto' }, 'Respuesta'), h('option', { value: 'mentira', selected: p.tipo === 'mentira' }, 'Dos verdades y una mentira')),
        h('input', { value: p.text, maxlength: 140, 'aria-label': `Petición ${i + 1}`, placeholder: 'Escribe aquí lo que pides', oninput: (e) => { p.text = e.target.value; touch(); } }),
        h('button', { type: 'button', class: 'btn chico', 'aria-label': `Quitar la petición ${i + 1}`, onclick: () => { lista.splice(i, 1); cambia(); } }, 'Quitar'),
        r.length > 0 && h('p', {}, h('span', {}, plural(r.length, 'respuesta', 'respuestas')), libres.length ? h('button', { type: 'button', class: 'btn chico fuerte', onclick: act(async () => {
          // En el muro darían la respuesta.
          for (const c of libres) if (c.status === 'approved') { await api(`${url}/aportaciones/${c.id}`, { status: 'pending' }, 'PATCH'); c.status = 'pending'; }
          add(...libres.map(quienHaSido)); toast(`${plural(libres.length, 'pregunta añadida', 'preguntas añadidas')}. Repásalas antes de jugar.`);
        }) }, libres.length === 1 ? 'Hacer una pregunta' : `Hacer ${libres.length} preguntas`) : h('span', { class: 'suave' }, 'Ya están en el concurso')));
    })),
    cabe && h('div', { class: 'chips' }, ideas.map(([t, x]) => h('button', { type: 'button', onclick: () => pon(t, x) }, `+ ${x}`))),
    cabe && h('div', {}, h('button', { type: 'button', class: 'btn', onclick: () => pon('texto', '') }, 'Escribir otra')));
}
function drawContribs() {
  const change = (c, st) => act(async () => {
    await api(`${url}/aportaciones/${c.id}`, { status: st }, 'PATCH');
    if (st === 'deleted') ev.contribs = ev.contribs.filter((x) => x !== c); else c.status = st;
    draw();
  });
  const use = (c) => act(async () => {
    if (locked()) throw new Error('Espera a que termine el concurso para añadir pruebas.');
    // Las fotos y anécdotas usadas en una pregunta no van al muro: allí darían la respuesta.
    const st = c.kind === 'question' ? 'approved' : 'pending';
    if (c.status !== st) await api(`${url}/aportaciones/${c.id}`, { status: st }, 'PATCH');
    c.status = st;
    if (c.peticion) add(quienHaSido(c));
    else if (c.kind === 'question') add(aPregunta(c));
    else if (c.kind === 'photo') add({ type: 'quiz', text: '¿Quién sale en esta foto?', image: c.image, unveil: true, options: ['', '', ''], correct: -1, time: 20 });
    else add({ type: 'quiz', text: c.text, options: ['Verdad', 'Mentira'], correct: 0, time: 20 });
  });
  const card = (c) => h('li', { class: 'aporte' },
    c.image && h('img', { src: `/media/${c.image}`, alt: `Foto de ${c.author}`, loading: 'lazy' }),
    c.text && h('p', {}, c.text), c.options && h('ul', {}, c.options.map((o, i) => h('li', {}, i ? o : `${o} (${c.peticion ? 'la mentira' : 'la buena'})`))),
    h('small', {}, c.peticion && c.kind !== 'question' ? `${c.author}, a «${c.peticion.text}»` : `De ${c.author}`),
    h('div', { class: 'fila' },
      c.kind !== 'question' && (c.status === 'approved' ? h('button', { class: 'btn chico', onclick: change(c, 'pending') }, 'Quitar del muro') : h('button', { class: 'btn chico fuerte', onclick: change(c, 'approved') }, 'Poner en el muro')),
      h('button', { class: 'btn chico', onclick: use(c) }, 'Usar en una pregunta'),
      h('button', { class: 'btn chico', onclick: async (e) => { const b = e.currentTarget; if (await confirmar('¿Borrar esta aportación?', 'No se puede recuperar.')) change(c, 'deleted')({ currentTarget: b }); } }, 'Borrar')));
  const pending = ev.contribs.filter((c) => c.status === 'pending'), done = ev.contribs.filter((c) => c.status === 'approved'), wa = `https://wa.me/?text=${encodeURIComponent(`${ev.config.peticiones.length ? 'Contesta a esto antes de' : 'Manda tus fotos y anécdotas para'} «${ev.title}»: ${contribUrl()}`)}`;
  return [
    h('div', { class: 'tarjeta invitar' }, h('img', { src: `/qr/aportar/${ev.contribToken}`, alt: 'Código QR para los invitados', width: 150, height: 150 }),
      h('div', { class: 'pila corta' }, h('h2', {}, 'Antes del evento'), h('p', {}, 'Manda este enlace a los invitados: envían fotos, anécdotas y lo que les pidas. Nada sale en pantalla hasta que tú lo apruebes.'), h('div', { class: 'fila' }, h('a', { class: 'btn fuerte', href: wa, target: '_blank', rel: 'noreferrer' }, 'Mandar por WhatsApp'), h('button', { class: 'btn', onclick: copy(contribUrl()) }, 'Copiar enlace')))),
    peticiones(),
    pending.length > 0 && h('h2', {}, `Por revisar (${pending.length})`), h('ul', { class: 'aportes' }, pending.map(card)),
    pending.length > 9 && h('div', {}, h('button', { class: 'btn', onclick: async () => {
      if (await confirmar('¿Borrar todo lo que está por revisar?', 'Sirve si alguien ha llenado el álbum de basura. El enlace y el QR para mandar fotos cambian: tendrás que volver a compartirlos.')) act(async () => { await api(`${url}/enlace`, {}); const n = await api(url); ev.contribs = n.contribs; ev.contribToken = n.contribToken; draw(); toast('Hecho. Comparte el enlace nuevo.'); })();
    } }, 'Borrar todo y cambiar el enlace')),
    done.length > 0 && h('h2', {}, `Aprobadas (${done.length})`), h('ul', { class: 'aportes' }, done.map(card)),
    ev.contribs.some((c) => c.image) && h('div', {}, h('a', { class: 'btn', href: `${url}/fotos.zip` }, 'Descargar todas las fotos')),
    !ev.contribs.length && h('p', { class: 'vacio' }, 'Todavía no ha llegado nada.')];
}

// ---------- ajustes ----------
const prueba = crearSonido();
let sonando = false, finPrueba;
function sonidoCaja() {
  const c = ev.config.sound, set = (k, v) => { c[k] = v; sonidoTocado = true; touch(); if (sonando) escucha(); };
  const caja = (k, l, d) => h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: c[k], onchange: (e) => set(k, e.target.checked) }), h('span', {}, l, h('small', {}, d)));
  const nota = h('p', { class: 'suave', role: 'status' }), boton = h('button', { type: 'button', class: 'btn', onclick: () => { if (sonando) para(); else escucha(true); } }, 'Escuchar una muestra');
  const para = () => { clearTimeout(finPrueba); sonando = false; prueba.calla(); prueba.musica(null, 'concurso'); boton.textContent = 'Escuchar una muestra'; };
  const escucha = async (habla) => {
    sonando = true; boton.textContent = 'Parar'; prueba.conf(c); prueba.musica('espera', musicaDe(c, ev.config.look)); await prueba.start();
    if (habla && c.voice) nota.textContent = prueba.di(`Bienvenidos a ${ev.title}. ¿Listos para jugar?`) ? '' : 'Este equipo no tiene voces en español. Comprueba el ordenador que conectes a la tele.';
    clearTimeout(finPrueba); finPrueba = setTimeout(para, 25000);
  };
  return h('fieldset', { class: 'tarjeta pila', disabled: locked() }, h('h2', {}, 'Sonido'),
    caja('music', 'Música de fondo', 'Se calla en el bingo y cuando alguien responde en voz alta.'),
    h('label', { class: 'campo' }, 'Estilo de música', h('select', { onchange: (e) => set('style', e.target.value || null) }, h('option', { value: '', selected: !c.style }, `Según el diseño (${MUSICAS[musicaDe(null, ev.config.look)].toLowerCase()})`), Object.entries(MUSICAS).map(([k, n]) => h('option', { value: k, selected: c.style === k }, n)))),
    caja('voice', 'Presentador con voz', 'Lee las preguntas y anuncia los resultados. La voz la pone el ordenador de la pantalla y en algunos suena muy robótica: escúchala antes de activarla.'), h('div', { class: 'fila' }, boton), nota);
}
function drawSettings() {
  const notaEquipos = h('span', { class: 'error', role: 'status' }), avisoEquipos = () => {
    const t = ev.config.teams;
    notaEquipos.textContent = t.length > MAX_EQUIPOS ? `Caben ${MAX_EQUIPOS} equipos: los últimos ${t.length - MAX_EQUIPOS} no se guardarán.` : t.some((x) => x.length > MAX_NOMBRE_EQUIPO) ? `Los nombres de más de ${MAX_NOMBRE_EQUIPO} letras saldrán cortados.` : '';
  };
  avisoEquipos();
  return [
    h('fieldset', { class: 'tarjeta pila', disabled: locked() },
      h('label', { class: 'campo' }, 'Nombre del evento', h('input', { value: ev.title, maxlength: 80, oninput: (e) => { ev.title = e.target.value; document.querySelector('h1').textContent = ev.title; touch(); } })),
      h('label', { class: 'campo' }, 'Equipos', h('small', {}, 'Uno por línea. Déjalo vacío para jugar cada uno por su cuenta. Gana el equipo con mejor media.'),
        h('textarea', { rows: 4, value: ev.config.teams.join('\n'), placeholder: 'Mesa 1\nMesa 2', oninput: (e) => { ev.config.teams = e.target.value.split('\n').map((t) => t.trim()).filter(Boolean); touch(); avisoEquipos(); } }), notaEquipos),
      h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: ev.config.auto, onchange: (e) => { ev.config.auto = e.target.checked; autoTocado = true; touch(); } }), h('span', {}, 'Modo automático', h('small', {}, 'Las pruebas pasan solas. También se cambia desde el mando.')))),
    sonidoCaja(),
    h('div', { class: 'tarjeta pila' }, h('h2', {}, 'Este evento'), h('div', { class: 'fila' },
      h('button', { class: 'btn', onclick: act(async () => { await save(); location.href = `/evento/${(await api(`${url}/duplicar`, {})).id}`; }) }, 'Duplicar'),
      h('a', { class: 'btn', href: `${url}/resultados.csv` }, 'Descargar resultados'),
      h('button', { class: 'btn', onclick: act(async () => { if (await confirmar(`¿Borrar «${ev.title}»?`, 'Se borran también sus fotos y resultados. No se puede recuperar.')) { clearTimeout(saveTimer); await saving; dirty = false; await api(url, {}, 'DELETE'); location.href = '/panel'; } }) }, 'Borrar evento')))];
}

// Trae lo que cambia fuera de esta página: aportaciones que llegan y si el concurso ha empezado o terminado.
async function refresca() {
  if (!ev || document.hidden) return;
  try {
    const n = await api(url), firma = (x) => JSON.stringify([x.contribs, x.phase, x.config.auto, x.config.sound, x.config.peticiones]);
    if (dirty || saving || firma(n) === firma(ev) || (body.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) return;
    ev.contribs = n.contribs; ev.phase = n.phase; ev.config.auto = n.config.auto; ev.config.sound = n.config.sound; ev.config.peticiones = n.config.peticiones; draw();
  } catch { /* ya se verá en la próxima */ }
}
document.addEventListener('visibilitychange', refresca);
setInterval(refresca, 30000);

function draw() { conFoco(app, dibuja, '.pestanas [aria-current]'); }
function dibuja() {
  const pend = ev.contribs.filter((c) => c.status === 'pending').length;
  tabs.replaceChildren(...[['pruebas', 'Pruebas'], ['diseno', 'Diseño'], ['aportes', pend ? `Invitados (${pend})` : 'Invitados'], ['ajustes', 'Ajustes']].map(([k, label]) =>
    h('button', { type: 'button', 'aria-current': tab === k ? 'page' : null, 'data-foco': `tab-${k}`, onclick: () => { tab = k; draw(); if (k === 'aportes') refresca(); } }, label)));
  body.replaceChildren(...{ pruebas: drawItems, diseno: drawDesign, aportes: drawContribs, ajustes: drawSettings }[tab]().flat().filter(Boolean));
  tabs.closest('.editor')?.classList.toggle('ultima', tab === 'ajustes');
  pintaVista();
}
function planBox() {
  const up = Object.entries(pricing.plans).filter(([, p]) => p.mode === 'payment' && p.capacity > ev.capacity);
  return h('section', { class: 'tarjeta pila corta' }, h('h2', {}, `Hasta ${ev.capacity} personas`),
    pricing.enApp ? h('p', { class: 'suave' }, 'Desde la aplicación no se puede ampliar.') : up.length ? up.map(([k, p]) => h('div', { class: 'plan' }, h('div', {}, h('strong', {}, `${p.name}, ${euros(p.price)}`), h('p', {}, `Hasta ${p.capacity} personas en este evento`)),
      pricing.paymentsOn && h('button', { class: 'btn chico', onclick: act(async () => { await save(); location.href = (await api('/api/pagar', { plan: k, event: id })).url; }) }, 'Comprar'))) : h('p', {}, 'Tienes el aforo máximo.'),
    up.length > 0 && !pricing.paymentsOn && h('p', { class: 'suave' }, 'El pago en línea todavía no está activado.'));
}

try {
  [ev, pricing] = await Promise.all([api(url), api('/api/planes')]);
  document.title = `${ev.title} · ${MARCA}`;
  show(h('header', { class: 'cabecera' }, logo('/'), h('a', { href: '/panel' }, 'Tus eventos')),
    new URLSearchParams(location.search).get('pago') === 'ok' && h('p', { class: 'nota' }, 'Pago recibido. El aforo sube en unos segundos: recarga la página para verlo.'),
    h('div', { class: 'editor' },
      h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, ev.title), status), h('div', { class: 'fila' }, h('a', { class: 'btn', href: `/pantalla/${ev.code}`, target: '_blank' }, 'Abrir pantalla'), h('button', { class: 'btn fuerte', onclick: act(async () => { await save(); if (!dirty) location.href = `/directo/${id}`; }) }, 'Ir al directo'))),
      h('section', { class: 'pila' }, tabs, body),
      h('aside', { class: 'pila' }, vista,
        h('section', { class: 'tarjeta sala' }, h('img', { src: `/qr/jugar/${ev.code}`, alt: `Código QR para entrar en la sala ${ev.code}`, width: 110, height: 110 }), h('div', {}, h('p', {}, 'Código para jugar'), h('p', { class: 'codigo' }, ev.code), h('a', { href: `/cartel/${id}`, target: '_blank' }, 'Imprimir para las mesas'))), planBox(),
        ev.kind === 'empresa' && pricing.medida && h('section', { class: 'tarjeta pila corta' }, h('h2', {}, '¿Te lo preparamos?'), h('p', {}, `Hacemos el juego con la historia y la gente de tu empresa. ${pricing.medida.desde ? `Desde ${euros(pricing.medida.desde * 100)} + IVA, a consultar.` : 'Precio a consultar.'}`), h('a', { href: '/a-medida', target: '_blank' }, 'Ver la preparación a medida')))));
  draw();
} catch (e) { failPage(e.message, '/panel', 'Ver tus eventos'); }
