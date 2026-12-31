import { MARCA, TIPOS } from './catalogo.js';
import { act, api, app, h, show } from './comun.js';
import { avatar, logo } from './marca.js';
const params = new URLSearchParams(location.search);
const back = params.get('volver') || '/panel';
// Solo rutas de esta web, para que nadie use el enlace de entrada como trampolín.
const tipo = params.get('tipo'), plan = /^[a-z]{1,20}$/.exec(params.get('plan') || '')?.[0], mas = plan ? `?plan=${plan}` : Object.hasOwn(TIPOS, tipo || '') ? `?tipo=${tipo}` : '';
const target = /^\/[a-z][^\\]*$/i.test(back) ? back + mas : '/panel';
let isNew = params.has('nueva'), modo = null;
const token = /^#clave=([a-f0-9]{64})$/.exec(location.hash)?.[1];
if (token) { modo = 'clave'; history.replaceState(null, '', '/entrar'); }
const marco = (f) => show(h('div', { class: 'lado' }, logo('/'), f), h('div', { class: 'cuadrilla', 'aria-hidden': 'true' }, [[6, 1, 1], [2, 0, 4], [4, 4, 0], [3, 2, 2], [1, 7, 3], [5, 3, 6], [7, 5, 5]].map((a) => avatar(a))));
const volver = () => h('button', { type: 'button', class: 'enlace', onclick: () => { modo = null; isNew = false; draw(); } }, 'Volver a entrar');
function olvido() {
  document.title = `Recuperar la contraseña · ${MARCA}`;
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    await api('/api/olvido', { email: f.email.value });
    marco(h('div', { class: 'pila' }, h('h1', {}, 'Mira tu correo'), h('p', {}, 'Si hay una cuenta con esa dirección, te llegará un enlace en unos minutos. Mira también en el correo no deseado.'), volver()));
  }) }, h('h1', {}, 'Recupera tu contraseña'), h('p', {}, 'Te mandamos un enlace para poner una nueva.'), h('label', { class: 'campo' }, 'Correo', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })), h('button', { class: 'btn fuerte' }, 'Mandar enlace'), volver());
  marco(f);
}
function clave() {
  document.title = `Contraseña nueva · ${MARCA}`;
  const f = h('form', { class: 'pila', onsubmit: act(async () => { const r = await api('/api/clave', { token, password: f.password.value }); location.href = r.entrar ? '/entrar' : '/panel'; }) },
    h('h1', {}, 'Pon una contraseña nueva'), h('label', { class: 'campo' }, 'Contraseña nueva', h('small', {}, 'Al menos 8 caracteres'), h('input', { name: 'password', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })), h('button', { class: 'btn fuerte' }, 'Guardar y entrar'), volver());
  marco(f);
}
function draw() {
  if (modo) return modo === 'clave' ? clave() : olvido();
  document.title = `${isNew ? 'Crear cuenta' : 'Entrar'} · ${MARCA}`;
  const paso = !isNew && h('label', { class: 'campo', hidden: true }, 'Código de seis cifras', h('small', {}, 'El que sale en tu aplicación de códigos'), h('input', { name: 'codigo', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7 }));
  const f = h('form', { class: 'pila', onsubmit: act(async () => {
    const r = await api(isNew ? '/api/registro' : '/api/entrar', { ...Object.fromEntries(new FormData(f)), terms: f.terms?.checked, noticias: f.noticias?.checked });
    if (r.pide === 'codigo') { paso.hidden = false; paso.querySelector('input').required = true; paso.querySelector('input').focus(); return; }
    location.href = target;
  }) },
  h('h1', {}, isNew ? 'Crea tu cuenta' : 'Entra en tu cuenta'), isNew && h('p', {}, 'Gratis hasta 10 personas por evento. Sin tarjeta.'),
  isNew && h('label', { class: 'campo' }, 'Tu nombre o el de tu negocio', h('input', { name: 'name', required: true, maxlength: 80, autocomplete: 'organization' })),
  h('label', { class: 'campo' }, 'Correo', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })),
  h('label', { class: 'campo' }, 'Contraseña', isNew && h('small', {}, 'Al menos 8 caracteres'), h('input', { name: 'password', type: 'password', required: true, minlength: isNew ? 8 : 1, autocomplete: isNew ? 'new-password' : 'current-password' })),
  isNew && h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'terms', required: true }), h('span', {}, 'Acepto las ', h('a', { href: '/legal/condiciones', target: '_blank' }, 'condiciones de uso'), ' y he leído la ', h('a', { href: '/legal/privacidad', target: '_blank' }, 'política de privacidad'), '.')),
  isNew && h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'noticias' }), h('span', {}, 'Quiero recibir ideas para mis eventos y novedades por correo. Es opcional.')),
  paso, h('button', { class: 'btn fuerte' }, isNew ? 'Crear cuenta' : 'Entrar'),
  !isNew && h('button', { type: 'button', class: 'enlace', onclick: () => { modo = 'olvido'; draw(); } }, 'He olvidado la contraseña'),
  h('p', {}, isNew ? '¿Ya tienes cuenta? ' : '¿Es tu primera vez? ', h('button', { type: 'button', class: 'enlace', onclick: () => { isNew = !isNew; draw(); } }, isNew ? 'Entra' : 'Crea una cuenta')));
  marco(f);
}
// En la aplicación, un enlace nuevo del correo llega sin recargar la página.
addEventListener('hashchange', () => { if (/^#clave=/.test(location.hash)) location.reload(); });
app.className = 'acceso';
draw();
// Quien ya ha entrado no tiene que volver a hacerlo.
if (!token) api('/api/yo').then(() => location.replace(target)).catch(() => {});
