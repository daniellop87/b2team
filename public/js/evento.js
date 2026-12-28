import { act, api, app, euros, failPage, h, lastPath, LETTERS, plural, show, shrink, toast } from './comun.js';

const id = lastPath(), url = `/api/eventos/${id}`;
const TYPES = { quiz: 'Pregunta', poll: 'Votación', text: 'Respuesta libre', slide: 'Foto o mensaje', bingo: 'Bingo musical' };
const NEW = {
  quiz: { text: '', options: ['', '', '', ''], correct: -1, time: 20 }, poll: { text: '', options: ['', '', ''], time: 20 },
  text: { text: '', time: 60 }, slide: { text: '' }, bingo: { text: 'Bingo musical', songs: [] },
};
app.className = 'ancho';
let ev, pricing, tab = 'preguntas', openItem = null, dirty = false, saving = null, saveTimer;
const status = h('span', { class: 'suave', role: 'status' }, 'Todo guardado');
const body = h('div', { class: 'pila' }), tabs = h('nav', { class: 'pestanas', 'aria-label': 'Secciones' });
const locked = () => !['lobby', 'end'].includes(ev.phase);

function touch(item) {
  if (item) delete item.sample;
  dirty = true; status.textContent = 'Guardando…';
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 700);
}
async function save() {
  clearTimeout(saveTimer);
  if (saving) await saving;
  if (!dirty) return;
  dirty = false;
  saving = (async () => {
    const sent = [...ev.items];
    try {
      const { issues } = await api(url, { title: ev.title, teams: ev.config.teams, items: sent }, 'PUT');
      sent.forEach((it, i) => { it.issue = issues[i]; const el = document.getElementById(`falta-${key(it)}`); if (el) { el.textContent = it.issue || ''; el.hidden = !it.issue; } });
      if (!dirty) status.textContent = 'Todo guardado';
    } catch (e) { dirty = true; status.textContent = 'Sin guardar'; toast(e.message); }
  })();
  await saving; saving = null;
}
addEventListener('beforeunload', (e) => { if (dirty || saving) { save(); e.preventDefault(); } });
const keys = new WeakMap(); let seq = 0;
const key = (it) => { if (!keys.has(it)) keys.set(it, ++seq); return keys.get(it); };

// ---------- preguntas ----------
function photoField(it) {
  const box = h('div', { class: 'foto' });
  const draw = () => box.replaceChildren(...[
    it.image && h('img', { src: `/media/${it.image}`, alt: '' }),
    h('label', { class: 'btn chico' }, it.image ? 'Cambiar foto' : 'Añadir foto', h('input', { type: 'file', class: 'oculto', accept: 'image/jpeg,image/png,image/webp', onchange: act(async (e) => {
      const f = e.target.files[0]; if (!f) return;
      it.image = (await api(`${url}/foto`, { photo: await shrink(f) })).image; touch(it); draw();
    }) })),
    it.image && h('button', { class: 'enlace', type: 'button', onclick: () => { it.image = null; touch(it); draw(); } }, 'Quitar foto')].filter(Boolean));
  draw(); return box;
}
function editor(it) {
  const set = (k, conv = (x) => x) => (e) => { it[k] = conv(e.target.value); touch(it); };
  const opts = it.options && h('div', { class: 'pila corta' });
  const drawOpts = () => opts.replaceChildren(...it.options.map((o, i) => h('div', { class: 'opcion' },
    it.type === 'quiz' ? h('label', { class: `letra t${i}`, title: 'Marcar como correcta' }, h('input', { type: 'radio', name: `ok-${key(it)}`, checked: it.correct === i, 'aria-label': `${LETTERS[i]} es la correcta`, onchange: () => { it.correct = i; touch(it); drawOpts(); } }), it.correct === i ? '✓' : LETTERS[i])
      : h('span', { class: `letra t${i}` }, LETTERS[i]),
    h('input', { value: o, maxlength: 80, 'aria-label': `Opción ${LETTERS[i]}`, placeholder: `Opción ${LETTERS[i]}`, oninput: (e) => { it.options[i] = e.target.value; touch(it); } }),
    it.options.length > 2 && h('button', { type: 'button', class: 'btn chico', 'aria-label': `Quitar opción ${LETTERS[i]}`, onclick: () => {
      it.options.splice(i, 1); if (it.correct === i) it.correct = -1; else if (it.correct > i) it.correct--; touch(it); drawOpts(); } }, 'Quitar'))),
  ...(it.options.length < 4 ? [h('button', { type: 'button', class: 'enlace', onclick: () => { it.options.push(''); touch(it); drawOpts(); } }, 'Añadir opción')] : []));
  if (opts) drawOpts();
  return h('div', { class: 'pila cuerpo' },
    h('label', { class: 'campo' }, it.type === 'slide' ? 'Texto' : it.type === 'bingo' ? 'Título' : 'Pregunta', h('textarea', { rows: 2, maxlength: 240, value: it.text, oninput: set('text') })),
    opts && h('div', {}, h('p', { class: 'suave' }, it.type === 'quiz' ? 'Toca la letra de la respuesta correcta.' : 'Sin respuesta correcta: se ve qué vota la sala.'), opts),
    it.type === 'bingo' && h('label', { class: 'campo' }, 'Canciones', h('small', {}, 'Una por línea, 16 como mínimo. La música la pones tú desde tu equipo.'),
      h('textarea', { rows: 10, value: it.songs.join('\n'), oninput: set('songs', (v) => v.split('\n')) })),
    h('div', { class: 'fila' }, it.type !== 'bingo' && photoField(it),
      it.time && h('label', { class: 'campo tiempo' }, 'Tiempo', h('select', { onchange: set('time', Number) }, [...new Set([10, 15, 20, 30, 45, 60, 90, 120, it.time])].sort((a, b) => a - b).map((t) => h('option', { value: t, selected: t === it.time }, `${t} s`))))));
}
function drawItems() {
  const move = (i, d) => { const [x] = ev.items.splice(i, 1); ev.items.splice(i + d, 0, x); touch(); draw(); };
  return [
    locked() && h('p', { class: 'nota' }, 'El concurso está en directo. Cuando termine podrás volver a editarlo.'),
    h('ol', { class: 'items', inert: locked() }, ev.items.map((it, i) => h('li', { class: openItem === it ? 'abierto' : '' },
      h('div', { class: 'item' },
        h('button', { type: 'button', class: 'titulo', 'aria-expanded': String(openItem === it), onclick: () => { openItem = openItem === it ? null : it; draw(); } },
          h('small', {}, `${i + 1}. ${TYPES[it.type]}`), h('strong', {}, it.text || 'Sin texto'), h('span', { class: 'falta', id: `falta-${key(it)}`, hidden: !it.issue }, it.issue || '')),
        h('div', { class: 'mover' },
          h('button', { type: 'button', class: 'btn chico', disabled: i === 0, 'aria-label': 'Subir', onclick: () => move(i, -1) }, '↑'),
          h('button', { type: 'button', class: 'btn chico', disabled: i === ev.items.length - 1, 'aria-label': 'Bajar', onclick: () => move(i, 1) }, '↓'),
          h('button', { type: 'button', class: 'btn chico', onclick: () => { if (confirm('¿Borrar esta prueba?')) { ev.items.splice(i, 1); touch(); draw(); } } }, 'Borrar'))),
      openItem === it && editor(it)))),
    !locked() && h('div', { class: 'anadir' }, h('h3', {}, 'Añadir'), h('div', { class: 'fila' }, Object.keys(TYPES).map((t) => h('button', { type: 'button', class: 'btn', onclick: () => add({ type: t, ...structuredClone(NEW[t]) }) }, TYPES[t])))),
  ];
}
function add(it) { it.issue = null; ev.items.push(it); openItem = it; tab = 'preguntas'; touch(); draw(); document.querySelector('.items li:last-child')?.scrollIntoView({ block: 'center' }); }

// ---------- aportaciones ----------
const contribUrl = () => `${location.origin}/aportar/${ev.contribToken}`;
const copy = (text) => act(async () => { try { await navigator.clipboard.writeText(text); toast('Enlace copiado'); } catch { prompt('Copia el enlace:', text); } });
function drawContribs() {
  const change = (c, st) => act(async () => {
    await api(`${url}/aportaciones/${c.id}`, { status: st }, 'PATCH');
    if (st === 'deleted') ev.contribs = ev.contribs.filter((x) => x !== c); else c.status = st;
    draw();
  });
  const use = (c) => act(async () => {
    if (locked()) throw new Error('Espera a que termine el concurso para añadir pruebas.');
    await api(`${url}/aportaciones/${c.id}`, { status: 'approved' }, 'PATCH'); c.status = 'approved';
    if (c.kind === 'question') add({ type: 'quiz', text: c.text, options: c.options, correct: 0, time: 20 });
    else if (c.kind === 'photo') add({ type: 'quiz', text: '¿Qué pasó justo después de esta foto?', image: c.image, options: ['', '', ''], correct: -1, time: 20 });
    else add({ type: 'quiz', text: c.text, options: ['Verdad', 'Mentira'], correct: 0, time: 20 });
  });
  const card = (c) => h('li', { class: 'aporte' },
    c.image && h('img', { src: `/media/${c.image}`, alt: `Foto de ${c.author}`, loading: 'lazy' }),
    c.text && h('p', {}, c.text), c.options && h('ul', {}, c.options.map((o, i) => h('li', {}, i ? o : `${o} (la buena)`))),
    h('small', {}, `De ${c.author}`),
    h('div', { class: 'fila' },
      c.kind !== 'question' && (c.status === 'approved' ? h('button', { class: 'btn chico', onclick: change(c, 'pending') }, 'Quitar del muro') : h('button', { class: 'btn chico fuerte', onclick: change(c, 'approved') }, 'Poner en el muro')),
      h('button', { class: 'btn chico', onclick: use(c) }, 'Usar en una pregunta'),
      h('button', { class: 'btn chico', onclick: (e) => { if (confirm('¿Borrar esta aportación? No se puede recuperar.')) change(c, 'deleted')(e); } }, 'Borrar')));
  const pending = ev.contribs.filter((c) => c.status === 'pending'), done = ev.contribs.filter((c) => c.status === 'approved');
  return [
    h('div', { class: 'tarjeta invitar' }, h('img', { src: `/qr/aportar/${ev.contribToken}`, alt: 'Código QR para mandar fotos y anécdotas', width: 150, height: 150 }),
      h('div', { class: 'pila corta' }, h('h3', {}, 'Pide fotos y anécdotas'), h('p', {}, 'Manda este enlace a los invitados. Nada sale en pantalla hasta que tú lo apruebes.'), h('div', {}, h('button', { class: 'btn fuerte', onclick: copy(contribUrl()) }, 'Copiar enlace')))),
    pending.length > 0 && h('h3', {}, `Por revisar (${pending.length})`), h('ul', { class: 'aportes' }, pending.map(card)),
    done.length > 0 && h('h3', {}, `Aprobadas (${done.length})`), h('ul', { class: 'aportes' }, done.map(card)),
    !ev.contribs.length && h('p', { class: 'vacio' }, 'Todavía no ha llegado nada.')];
}

// ---------- ajustes ----------
function drawSettings() {
  return [
    h('fieldset', { class: 'tarjeta pila', disabled: locked() },
      h('label', { class: 'campo' }, 'Nombre del evento', h('input', { value: ev.title, maxlength: 80, oninput: (e) => { ev.title = e.target.value; document.querySelector('h1').textContent = ev.title; touch(); } })),
      h('label', { class: 'campo' }, 'Equipos', h('small', {}, 'Uno por línea. Déjalo vacío para jugar cada uno por su cuenta. Gana el equipo con mejor media.'),
        h('textarea', { rows: 4, value: ev.config.teams.join('\n'), placeholder: 'Mesa 1\nMesa 2', oninput: (e) => { ev.config.teams = e.target.value.split('\n').map((t) => t.trim()).filter(Boolean); touch(); } }))),
    h('div', { class: 'tarjeta pila' }, h('h3', {}, 'Este evento'), h('div', { class: 'fila' },
      h('button', { class: 'btn', onclick: act(async () => { await save(); location.href = `/evento/${(await api(`${url}/duplicar`, {})).id}`; }) }, 'Duplicar'),
      h('a', { class: 'btn', href: `${url}/resultados.csv` }, 'Descargar resultados'),
      h('button', { class: 'btn', onclick: (e) => { if (confirm(`¿Borrar «${ev.title}» con sus fotos y resultados? No se puede recuperar.`)) act(async () => { await api(url, {}, 'DELETE'); dirty = false; location.href = '/panel'; })(e); } }, 'Borrar evento')))];
}

function draw() {
  const pend = ev.contribs.filter((c) => c.status === 'pending').length;
  tabs.replaceChildren(...[['preguntas', 'Pruebas'], ['aportes', pend ? `Aportaciones (${pend})` : 'Aportaciones'], ['ajustes', 'Ajustes']].map(([k, label]) =>
    h('button', { type: 'button', 'aria-current': tab === k ? 'page' : null, onclick: () => { tab = k; draw(); } }, label)));
  body.replaceChildren(...{ preguntas: drawItems, aportes: drawContribs, ajustes: drawSettings }[tab]().flat().filter(Boolean));
}
function planBox() {
  const up = Object.entries(pricing.plans).filter(([, p]) => p.mode === 'payment' && p.capacity > ev.capacity);
  return h('section', { class: 'tarjeta pila corta' }, h('h3', {}, `Hasta ${ev.capacity} personas`),
    up.length ? up.map(([k, p]) => h('div', { class: 'plan' }, h('div', {}, h('strong', {}, `${p.name}, ${euros(p.price)}`), h('p', {}, `Hasta ${p.capacity} personas en este evento`)),
      pricing.paymentsOn && h('button', { class: 'btn chico', onclick: act(async () => { await save(); location.href = (await api('/api/pagar', { plan: k, event: id })).url; }) }, 'Comprar'))) : h('p', {}, 'Tienes el aforo máximo.'),
    up.length > 0 && !pricing.paymentsOn && h('p', { class: 'suave' }, 'El pago en línea todavía no está activado.'));
}

try {
  [ev, pricing] = await Promise.all([api(url), api('/api/planes')]);
  document.title = `${ev.title} · Ronda`;
  show(h('header', { class: 'cabecera' }, h('a', { class: 'marca', href: '/' }, 'Ronda'), h('a', { href: '/panel' }, 'Tus eventos')),
    new URLSearchParams(location.search).get('pago') === 'ok' && h('p', { class: 'nota' }, 'Pago recibido. El aforo sube en unos segundos: recarga la página para verlo.'),
    h('div', { class: 'dos editor' },
      h('section', { class: 'pila' }, h('div', {}, h('h1', {}, ev.title), status), tabs, body),
      h('aside', { class: 'pila' },
        h('section', { class: 'tarjeta pila sala' }, h('img', { src: `/qr/jugar/${ev.code}`, alt: `Código QR para entrar en la sala ${ev.code}`, width: 200, height: 200 }), h('p', { class: 'codigo' }, ev.code),
          h('button', { class: 'btn fuerte', onclick: act(async () => { await save(); if (!dirty) location.href = `/directo/${id}`; }) }, 'Ir al directo'),
          h('a', { class: 'btn', href: `/pantalla/${ev.code}`, target: '_blank' }, 'Abrir la pantalla grande'),
          h('a', { class: 'btn', href: `/cartel/${id}`, target: '_blank' }, 'Imprimir QR para las mesas')), planBox())));
  draw();
} catch (e) { failPage(e.message, '/panel', 'Ver tus eventos'); }
