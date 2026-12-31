import { MARCA, TEMAS, TIPOS } from './catalogo.js';
import { act, api, app, euros, h, plural, show, vestir } from './comun.js';
import { marco } from './escena.js';
import { logo } from './marca.js';

const PHASES = { lobby: 'Sin empezar', ready: 'En directo', open: 'En directo', reveal: 'En directo', end: 'Terminado' };
app.className = 'ancho';
const q = new URLSearchParams(location.search);
const [me, events, pricing] = await Promise.all([api('/api/yo'), api('/api/eventos'), api('/api/planes')]);
const mini = (kind, look, title, code = 'PIÑA') => marco({ phase: 'lobby', kind, look, title, code, qr: '/muestra-qr.svg', host: location.host, people: [], count: 0 });

const nuevo = h('section', { class: 'nuevo', id: 'nuevo' });
function elegir() {
  nuevo.replaceChildren(h('h2', {}, events.length ? 'Monta otro evento' : '¿Qué vas a montar?'), h('div', { class: 'tipos' }, Object.entries(TIPOS).map(([k, t]) =>
    h('button', { class: 'tipo', onclick: () => detalles(k) }, h('div', { class: 'mini', inert: true }, mini(k, { theme: t.theme, welcome: t.bienvenida }, t.title)), h('strong', {}, t.name), h('span', {}, t.desc)))));
}
function detalles(kind) {
  const t = TIPOS[kind]; let theme = t.theme;
  const vista = h('div', { class: 'mini grande', inert: true });
  const title = h('input', { name: 'title', required: true, maxlength: 80, placeholder: t.title, oninput: () => pinta() });
  const pinta = () => vista.replaceChildren(mini(kind, { theme, welcome: t.bienvenida }, title.value || t.title));
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    const { id } = await api('/api/eventos', { kind, theme, ...Object.fromEntries(new FormData(f)) });
    location.href = `/evento/${id}`;
  }) }, h('button', { type: 'button', class: 'enlace volver', onclick: elegir }, 'Cambiar de tipo'), h('h2', {}, t.name),
  t.who && h('label', { class: 'campo' }, kind === 'boda' ? '¿Quiénes se casan?' : '¿De quién va la fiesta?', h('input', { name: 'who', maxlength: 60, placeholder: t.who, required: true })),
  h('label', { class: 'campo' }, 'Nombre del evento', title),
  h('fieldset', { class: 'pastillas' }, h('legend', {}, 'Estilo'), Object.entries(TEMAS).map(([k, x]) => h('label', {}, h('input', { type: 'radio', name: '_', checked: k === theme, onchange: () => { theme = k; pinta(); } }), vestir(h('span', {}, x.name), { theme: k })))),
  h('button', { class: 'btn fuerte' }, 'Crear evento'));
  nuevo.replaceChildren(h('div', { class: 'crear' }, f, vista)); pinta();
  f.querySelector('input').focus(); nuevo.scrollIntoView({ block: 'nearest' });
}
// Viene de la web con un plan elegido.
const elegido = Object.hasOwn(pricing.plans, q.get('plan') || '') && pricing.plans[q.get('plan')], paga = (plan, anual) => act(async () => { location.href = (await api('/api/pagar', { plan, anual })).url; });
const precio = (p) => `${euros(p.price)} ${p.mode === 'payment' ? 'por evento' : 'al mes'}`;
const botones = (k, p) => pricing.paymentsOn && h('div', { class: 'fila' }, h('button', { class: 'btn chico fuerte', onclick: paga(k, false) }, p.anual ? 'Pagar al mes' : 'Suscribirme'), p.anual > 0 && h('button', { class: 'btn chico', onclick: paga(k, true) }, `Pagar el año, ${euros(p.anual)}`));
const contratar = elegido && !(elegido.mode === 'subscription' && me.subs.includes(q.get('plan'))) && h('section', { class: 'tarjeta pila contrata' }, h('h2', {}, `Has elegido ${elegido.name}, ${precio(elegido)}`),
  elegido.mode === 'payment' ? h('p', {}, `Crea tu evento y prepáralo con calma. Cuando sepas que vais a ser más de ${pricing.free}, entra en él y pulsa «Comprar» en el aforo. No pagas nada hasta entonces.`)
    : [h('p', {}, `Hasta ${elegido.capacity} personas cada vez. Sin permanencia: lo cancelas desde aquí cuando quieras.`), botones(q.get('plan'), elegido) || h('p', { class: 'suave' }, 'El pago en línea todavía no está activado. Mientras tanto puedes montar y probar tus eventos gratis.')]);
// Una opinión de verdad vale más que cualquier anuncio: se pide solo a quien ya ha celebrado un evento.
const opinar = me.opina && (() => {
  const f = h('form', { class: 'tarjeta pila', id: 'opinion', onsubmit: act(async () => {
    await api('/api/opinion', { nota: Number(f.nota.value), body: f.body.value, firma: f.firma.value });
    f.replaceChildren(h('h2', {}, 'Gracias por contárnoslo'), h('p', {}, 'La leemos antes de publicarla.'));
  }) }, h('h2', {}, '¿Qué tal fue tu evento?'), h('fieldset', { class: 'nota-estrellas' }, h('legend', {}, 'Tu nota'), [1, 2, 3, 4, 5].map((n) => h('label', {}, h('input', { type: 'radio', name: 'nota', value: n, required: true }), h('span', {}, n)))),
  h('label', { class: 'campo' }, 'Cuéntalo con tus palabras', h('textarea', { name: 'body', rows: 3, minlength: 10, maxlength: 600, required: true })), h('label', { class: 'campo' }, '¿Cómo firmas?', h('small', {}, 'Tu nombre o el de tu negocio. Si la publicamos, saldrá en la web tal cual.'), h('input', { name: 'firma', maxlength: 60, required: true, value: me.name })), h('button', { class: 'btn fuerte' }, 'Enviar opinión'));
  return f;
})();
const subs = Object.entries(pricing.plans).filter(([, p]) => p.mode === 'subscription');
const lista = events.length > 0 && h('section', { class: 'pila' }, h('h1', {}, 'Tus eventos'), h('ul', { class: 'eventos' }, events.map((e) => h('li', {}, h('a', { href: `/evento/${e.id}` },
  h('div', { class: 'mini', inert: true }, mini(e.kind, e.look, e.title, e.code)),
  h('strong', {}, e.title), h('span', {}, `${TIPOS[e.kind].short}, ${plural(e.items, 'prueba', 'pruebas')}, hasta ${e.capacity} personas`),
  h('span', { class: 'fila' }, h('span', { class: `estado ${e.phase}` }, PHASES[e.phase]), e.pending > 0 && h('span', { class: 'estado ojo' }, `${plural(e.pending, 'aportación', 'aportaciones')} por revisar`)))))));
show(
  h('header', { class: 'cabecera' }, logo('/'), h('div', { class: 'fila' }, me.admin && h('a', { href: '/admin' }, 'Administración'), h('a', { href: '/cuenta' }, 'Mi cuenta'), h('button', { class: 'btn chico', onclick: act(async () => { await api('/api/salir', {}); location.href = '/'; }) }, 'Salir'))),
  q.get('pago') === 'ok' && h('p', { class: 'nota' }, 'Pago recibido. El plan se activa en unos segundos.'),
  contratar, lista || h('h1', { class: 'hola' }, `Hola, ${me.name}`), nuevo, opinar,
  !pricing.enApp && h('section', { class: 'tarjeta pila' }, h('h2', {}, 'Suscripciones'), h('p', { class: 'suave' }, 'Para quien hace esto cada semana. Si es un evento suelto, se paga desde el propio evento.'),
    h('div', { class: 'planes' }, subs.map(([k, p]) => h('div', { class: 'plan' }, h('div', {}, h('strong', {}, `${p.name}, ${euros(p.price)} al ${p.per}`), h('p', {}, `${p.blurb} Hasta ${p.capacity} personas.`)),
      me.subs.includes(k) ? h('span', { class: 'estado open' }, 'Activa') : botones(k, p)))),
    !pricing.paymentsOn && h('p', { class: 'suave' }, 'El pago en línea todavía no está activado.'),
    me.billing && h('button', { class: 'enlace', onclick: act(async () => { location.href = (await api('/api/facturacion', {})).url; }) }, 'Ver facturas o cancelar')));
document.title = `Tus eventos · ${MARCA}`;
if (Object.hasOwn(TIPOS, q.get('tipo') || '')) detalles(q.get('tipo')); else elegir();
if (q.has('opinion')) document.getElementById('opinion')?.scrollIntoView();
