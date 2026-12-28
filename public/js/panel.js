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
const subs = Object.entries(pricing.plans).filter(([, p]) => p.mode === 'subscription');
const lista = events.length > 0 && h('section', { class: 'pila' }, h('h1', {}, 'Tus eventos'), h('ul', { class: 'eventos' }, events.map((e) => h('li', {}, h('a', { href: `/evento/${e.id}` },
  h('div', { class: 'mini', inert: true }, mini(e.kind, e.look, e.title, e.code)),
  h('strong', {}, e.title), h('span', {}, `${TIPOS[e.kind].short}, ${plural(e.items, 'prueba', 'pruebas')}, hasta ${e.capacity} personas`),
  h('span', { class: 'fila' }, h('span', { class: `estado ${e.phase}` }, PHASES[e.phase]), e.pending > 0 && h('span', { class: 'estado ojo' }, `${plural(e.pending, 'aportación', 'aportaciones')} por revisar`)))))));
show(
  h('header', { class: 'cabecera' }, logo('/'), h('div', { class: 'fila' }, h('a', { href: '/cuenta' }, 'Mi cuenta'), h('button', { class: 'btn chico', onclick: act(async () => { await api('/api/salir', {}); location.href = '/'; }) }, 'Salir'))),
  q.get('pago') === 'ok' && h('p', { class: 'nota' }, 'Pago recibido. El plan se activa en unos segundos.'),
  lista || h('h1', { class: 'hola' }, `Hola, ${me.name}`), nuevo,
  !pricing.enApp && h('section', { class: 'tarjeta pila' }, h('h2', {}, 'Suscripciones'), h('p', { class: 'suave' }, 'Para quien hace esto cada semana. Si es un evento suelto, se paga desde el propio evento.'),
    h('div', { class: 'planes' }, subs.map(([k, p]) => h('div', { class: 'plan' }, h('div', {}, h('strong', {}, `${p.name}, ${euros(p.price)} al ${p.per}`), h('p', {}, `${p.blurb} Hasta ${p.capacity} personas.`)),
      me.subs.includes(k) ? h('span', { class: 'estado open' }, 'Activa') : pricing.paymentsOn && h('button', { class: 'btn chico', onclick: act(async () => { location.href = (await api('/api/pagar', { plan: k })).url; }) }, 'Suscribirme')))),
    !pricing.paymentsOn && h('p', { class: 'suave' }, 'El pago en línea todavía no está activado.'),
    me.billing && h('button', { class: 'enlace', onclick: act(async () => { location.href = (await api('/api/facturacion', {})).url; }) }, 'Ver facturas o cancelar')));
document.title = `Tus eventos · ${MARCA}`;
if (Object.hasOwn(TIPOS, q.get('tipo') || '')) detalles(q.get('tipo')); else elegir();
