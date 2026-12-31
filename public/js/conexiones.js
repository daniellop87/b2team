// Claves de acceso y agentes conectados. La misma página pide permiso cuando un agente quiere entrar (/autorizar).
import { MARCA } from './catalogo.js';
import { act, api, app, confirmar, h, show, toast } from './comun.js';
import { logo } from './marca.js';

app.className = 'ancho';
const dia = (t) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }), P = { leer: true };
const casillas = (l, marcada) => h('fieldset', { class: 'pila corta permisos' }, h('legend', {}, 'Qué puede hacer'), l.map((p) => h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'permisos', value: p.k, checked: marcada(p) }), h('span', {}, p.n, h('small', {}, p.d), p.pide && !marcada(p) && h('small', {}, h('strong', {}, 'Lo pide el programa. Márcalo solo si lo necesitas.'))))));
const marcados = (f) => [...f.querySelectorAll('[name=permisos]:checked')].map((x) => x.value);
const contra = () => h('label', { class: 'campo' }, 'Tu contraseña', h('small', {}, 'Para comprobar que eres tú'), h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' }));

if (location.pathname === '/autorizar') {
  document.title = `Dar acceso · ${MARCA}`; app.className = 'acceso solo';
  const marco = (...k) => show(h('div', { class: 'lado' }, logo('/'), h('div', { class: 'pila' }, ...k)));
  const q = Object.fromEntries(new URLSearchParams(location.search));
  let r;
  try { r = await api('/api/oauth/peticion', q); } catch (e) {
    marco(h('h1', {}, 'No se puede conectar'), h('p', {}, e.message));
  }
  if (r) {
    const ir = async (x) => { location.href = (await api('/api/oauth/aceptar', { ...q, ...x })).url; };
    const f = h('form', { class: 'pila', onsubmit: act(() => ir({ permisos: marcados(f), password: f.password.value })) }, h('p', {}, 'Podrá actuar en tu cuenta ', h('strong', {}, r.email), ' hasta que lo quites. Sigue solo si acabas de pedirlo tú.'), h('p', { class: 'nota' }, 'Al aceptar vuelves a ', h('strong', {}, r.destino), '. Si no reconoces esa dirección, cancela.'),
      casillas(r.permisos, (p) => ['leer', 'eventos'].includes(p.k) && (p.pide || !r.pide)), contra(), h('button', { class: 'btn fuerte' }, 'Dar acceso'), h('button', { type: 'button', class: 'btn', onclick: act(() => ir({ no: true })) }, 'Cancelar'));
    marco(h('h1', {}, `¿Dejar entrar a «${r.nombre}»?`), f);
  }
} else {
  document.title = `Conexiones · ${MARCA}`;
  const copia = (t) => h('button', { type: 'button', class: 'btn chico', onclick: act(async () => { await navigator.clipboard.writeText(t); toast('Copiado.'); }) }, 'Copiar');
  const pinta = async (nueva) => {
    const r = await api('/api/claves'), nombres = Object.fromEntries(r.permisos.map((p) => [p.k, p.n]));
    const f = h('form', { class: 'tarjeta pila', onsubmit: act(async () => { const x = await api('/api/claves', { nombre: f.nombre.value, permisos: marcados(f), dias: Number(f.dias.value), password: f.password.value }); await pinta(x.clave); scrollTo(0, 0); }) }, h('h2', {}, 'Crear una clave'), h('p', { class: 'suave' }, 'Para tus propios programas o para agentes que piden una clave.'), h('label', { class: 'campo' }, 'Nombre', h('small', {}, 'Dónde la vas a usar'), h('input', { name: 'nombre', required: true, maxlength: 60 })),
      casillas(r.permisos, (p) => P[p.k]), h('label', { class: 'campo' }, 'Caduca', h('select', { name: 'dias' }, [[90, 'En 90 días'], [30, 'En 30 días'], [365, 'En un año'], [0, 'Nunca']].map(([v, t]) => h('option', { value: v }, t)))), contra(), h('button', { class: 'btn fuerte' }, 'Crear clave'));
    show(h('header', { class: 'cabecera' }, logo('/'), h('div', { class: 'fila' }, h('a', { href: '/cuenta' }, 'Mi cuenta'), h('a', { href: '/panel' }, 'Tus eventos'))), h('div', { class: 'cuenta pila' }, h('h1', {}, 'Conexiones'),
      nueva && h('section', { class: 'tarjeta pila contrata' }, h('h2', {}, 'Copia tu clave ahora'), h('p', {}, 'No se vuelve a enseñar. Guárdala como una contraseña.'), h('code', { class: 'clave-nueva' }, nueva), h('div', {}, copia(nueva))),
      h('section', { class: 'tarjeta pila' }, h('h2', {}, 'Conectar un agente de IA'), h('p', {}, 'En Claude, abre «Conectores», añade uno personalizado y pega esta dirección. Te pedirá permiso aquí.'), h('code', { class: 'clave-nueva' }, r.mcp), h('div', { class: 'fila' }, copia(r.mcp), h('a', { href: '/desarrolladores' }, 'Instrucciones y API'))),
      h('section', { class: 'tarjeta pila' }, h('h2', {}, 'Con acceso a tu cuenta'), r.claves.length ? h('ul', { class: 'lista-claves' }, r.claves.map((c) => h('li', {}, h('div', {}, h('strong', {}, c.nombre), h('small', {}, c.agente ? 'Agente conectado' : `Clave que termina en ${c.pista}`, c.usada ? `. Usada el ${dia(c.usada)}` : '. Sin usar', c.caduca ? `. Caduca el ${dia(c.caduca)}` : ''), h('small', {}, c.permisos.map((p) => nombres[p] || p).join(', '))),
        h('button', { class: 'btn chico', onclick: act(async () => { if (await confirmar(`¿Quitar «${c.nombre}»?`, 'Dejará de funcionar en el momento.', 'Sí, quitar')) { await api(`/api/claves/${c.id}`, null, 'DELETE'); await pinta(); } }) }, 'Quitar')))) : h('p', { class: 'suave' }, 'Nadie, aparte de ti.')), f));
  };
  await pinta();
}
