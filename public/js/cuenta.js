import { MARCA } from './catalogo.js';
import { act, api, app, confirmar, h, show, toast } from './comun.js';
import { logo } from './marca.js';

app.className = 'ancho';
const me = await api('/api/yo');
document.title = `Mi cuenta · ${MARCA}`;
const pass = (name, label, auto, min = 1) => h('label', { class: 'campo' }, label, h('input', { name, type: 'password', required: true, minlength: min, autocomplete: auto }));
const cambio = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
  await api('/api/cuenta/clave', { password: cambio.password.value, nueva: cambio.nueva.value });
  cambio.reset(); toast('Contraseña cambiada. Se han cerrado las demás sesiones.');
}) }, h('h2', {}, 'Cambiar la contraseña'), pass('password', 'Contraseña actual', 'current-password'), pass('nueva', 'Contraseña nueva (al menos 8 caracteres)', 'new-password', 8), h('button', { class: 'btn fuerte' }, 'Cambiar'));
const borrar = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
  if (!(await confirmar('¿Borrar tu cuenta?', 'Se borran todos tus eventos, fotos y resultados. No se puede recuperar.', 'Sí, borrar mi cuenta'))) return;
  await api('/api/cuenta/borrar', { password: borrar.password.value }); location.href = '/';
}) }, h('h2', {}, 'Borrar la cuenta'), h('p', { class: 'suave' }, 'Antes de hacerlo, descarga las fotos y los resultados que quieras conservar.'), pass('password', 'Tu contraseña', 'current-password'), h('button', { class: 'btn' }, 'Borrar mi cuenta'));
show(h('header', { class: 'cabecera' }, logo('/'), h('a', { href: '/panel' }, 'Tus eventos')), h('div', { class: 'cuenta pila' }, h('h1', {}, 'Mi cuenta'), h('p', {}, `${me.name}, ${me.email}`), cambio, borrar));
