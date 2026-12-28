import { act, api, app, euros, h, plural, show } from './comun.js';

const KINDS = {
  bar: ['Noche en el local', 'Preguntas de cultura general y bingo musical, listos para jugar.'],
  fiesta: ['Boda, cumpleaños o despedida', 'Un concurso sobre los protagonistas, con fotos y anécdotas de los invitados.'],
  empresa: ['Equipo de empresa', 'Votaciones y rompehielos para la oficina o por videollamada.'],
};
const PHASES = { lobby: 'Sin empezar', open: 'En directo', reveal: 'En directo', end: 'Terminado' };
app.className = 'ancho';
const [me, events, pricing] = await Promise.all([api('/api/yo'), api('/api/eventos'), api('/api/planes')]);

const who = h('label', { class: 'campo', hidden: true }, '¿De quién va la fiesta?', h('input', { name: 'who', maxlength: 60, placeholder: 'Marta y Luis' }));
const form = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
  const { id } = await api('/api/eventos', Object.fromEntries(new FormData(form)));
  location.href = `/evento/${id}`;
}) },
h('h2', {}, 'Monta un evento'),
h('div', { class: 'opciones', role: 'radiogroup', 'aria-label': 'Tipo de evento' }, Object.entries(KINDS).map(([k, [name, desc]]) =>
  h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, required: true, onchange: () => { who.hidden = k !== 'fiesta'; } }), h('span', {}, h('strong', {}, name), desc)))),
h('label', { class: 'campo' }, 'Nombre del evento', h('input', { name: 'title', required: true, maxlength: 80, placeholder: 'Quiz de los martes' })),
who, h('button', { class: 'btn fuerte' }, 'Crear evento'));

const subs = Object.entries(pricing.plans).filter(([, p]) => p.mode === 'subscription');
show(
  h('header', { class: 'cabecera' }, h('a', { class: 'marca', href: '/' }, 'Ronda'),
    h('div', { class: 'fila' }, h('span', {}, me.name), h('button', { class: 'btn chico', onclick: act(async () => { await api('/api/salir', {}); location.href = '/'; }) }, 'Salir'))),
  new URLSearchParams(location.search).get('pago') === 'ok' && h('p', { class: 'nota' }, 'Pago recibido. El plan se activa en unos segundos.'),
  h('div', { class: 'dos' },
    h('section', { class: 'pila' }, h('h1', {}, 'Tus eventos'),
      events.length ? h('ul', { class: 'lista' }, events.map((e) => h('li', {}, h('a', { href: `/evento/${e.id}` },
        h('strong', {}, e.title),
        h('span', {}, `${KINDS[e.kind][0]} · ${plural(e.items, 'prueba', 'pruebas')} · hasta ${e.capacity} personas`),
        e.pending ? h('span', { class: 'etiqueta' }, `${plural(e.pending, 'aportación', 'aportaciones')} por revisar`) : null),
      h('span', { class: `estado ${e.phase}` }, PHASES[e.phase])))) : h('p', { class: 'vacio' }, 'Aún no tienes ninguno. Elige un tipo de evento y te damos una base con la que empezar.')),
    h('div', { class: 'pila' }, form,
      h('section', { class: 'tarjeta pila' }, h('h2', {}, 'Suscripciones'),
        subs.map(([k, p]) => h('div', { class: 'plan' }, h('div', {}, h('strong', {}, `${p.name}, ${euros(p.price)} al ${p.per}`), h('p', {}, `${p.blurb} Hasta ${p.capacity} personas.`)),
          me.subs.includes(k) ? h('span', { class: 'estado open' }, 'Activa')
            : pricing.paymentsOn && h('button', { class: 'btn chico', onclick: act(async () => { location.href = (await api('/api/pagar', { plan: k })).url; }) }, 'Suscribirme'))),
        !pricing.paymentsOn && h('p', { class: 'suave' }, 'El pago en línea todavía no está activado.'),
        me.billing && h('button', { class: 'enlace', onclick: act(async () => { location.href = (await api('/api/facturacion', {})).url; }) }, 'Ver facturas o cancelar')))));
