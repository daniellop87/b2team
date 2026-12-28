import { MARCA, TIPOS } from './catalogo.js';
import { act, api, app, h, show } from './comun.js';
import { avatar, logo } from './marca.js';
const params = new URLSearchParams(location.search);
const back = params.get('volver') || '/panel';
// Solo rutas de esta web, para que nadie use el enlace de entrada como trampolín.
const tipo = params.get('tipo'), target = /^\/[a-z][^\\]*$/i.test(back) ? back + (Object.hasOwn(TIPOS, tipo || '') ? `?tipo=${tipo}` : '') : '/panel';
let isNew = params.has('nueva');
function draw() {
  document.title = `${isNew ? 'Crear cuenta' : 'Entrar'} · ${MARCA}`;
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    await api(isNew ? '/api/registro' : '/api/entrar', Object.fromEntries(new FormData(f)));
    location.href = target;
  }) },
  h('h1', {}, isNew ? 'Crea tu cuenta' : 'Entra en tu cuenta'), isNew && h('p', {}, 'Gratis hasta 10 personas por evento. Sin tarjeta.'),
  isNew && h('label', { class: 'campo' }, 'Tu nombre o el de tu negocio', h('input', { name: 'name', required: true, maxlength: 80, autocomplete: 'organization' })),
  h('label', { class: 'campo' }, 'Correo', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })),
  h('label', { class: 'campo' }, 'Contraseña', isNew && h('small', {}, 'Al menos 8 caracteres'), h('input', { name: 'password', type: 'password', required: true, minlength: isNew ? 8 : 1, autocomplete: isNew ? 'new-password' : 'current-password' })),
  h('button', { class: 'btn fuerte' }, isNew ? 'Crear cuenta' : 'Entrar'),
  h('p', {}, isNew ? '¿Ya tienes cuenta? ' : '¿Es tu primera vez? ', h('button', { type: 'button', class: 'enlace', onclick: () => { isNew = !isNew; draw(); } }, isNew ? 'Entra' : 'Crea una cuenta')));
  show(h('div', { class: 'lado' }, logo('/'), f), h('div', { class: 'cuadrilla', 'aria-hidden': 'true' }, [[6, 1, 1], [2, 0, 4], [4, 4, 0], [3, 2, 2], [1, 7, 3], [5, 3, 6], [7, 5, 5]].map((a) => avatar(a))));
}
app.className = 'acceso';
draw();
