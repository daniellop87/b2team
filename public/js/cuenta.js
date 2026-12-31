import { MARCA } from './catalogo.js';
import { act, api, app, confirmar, h, show, toast } from './comun.js';
import { logo } from './marca.js';

app.className = 'ancho';
const me = await api('/api/yo');
document.title = `Mi cuenta · ${MARCA}`;
const pass = (name, label, auto, min = 1) => h('label', { class: 'campo' }, label, h('input', { name, type: 'password', required: true, minlength: min, autocomplete: auto }));
const cambio = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
  await api('/api/cuenta/clave', { password: cambio.password.value, nueva: cambio.nueva.value });
  cambio.reset(); toast('Contraseña cambiada. Se han cerrado las demás sesiones y quitado las claves de acceso.');
}) }, h('h2', {}, 'Cambiar la contraseña'), pass('password', 'Contraseña actual', 'current-password'), pass('nueva', 'Contraseña nueva (al menos 8 caracteres)', 'new-password', 8), h('button', { class: 'btn fuerte' }, 'Cambiar'));
const borrar = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
  if (!(await confirmar('¿Borrar tu cuenta?', 'Se borran todos tus eventos, fotos y resultados. No se puede recuperar.', 'Sí, borrar mi cuenta'))) return;
  await api('/api/cuenta/borrar', { password: borrar.password.value }); location.href = '/';
}) }, h('h2', {}, 'Borrar la cuenta'), h('p', { class: 'suave' }, 'Antes de hacerlo, descarga las fotos y los resultados que quieras conservar.'), pass('password', 'Tu contraseña', 'current-password'), h('button', { class: 'btn' }, 'Borrar mi cuenta'));
const noticias = h('form', { class: 'tarjeta pila', onsubmit: act(async () => {
  const r = await api('/api/cuenta/noticias', { si: noticias.si.checked });
  toast(r.noticias === 'pendiente' ? 'Te hemos mandado un correo para confirmarlo.' : r.noticias === 'activo' ? 'Guardado.' : 'Hecho. No te mandaremos más novedades.');
}) }, h('h2', {}, 'Correos'), h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'si', checked: ['activo', 'pendiente'].includes(me.noticias) }), h('span', {}, 'Recibir ideas y novedades', h('small', {}, me.noticias === 'pendiente' ? 'Falta que lo confirmes desde el correo que te mandamos.' : 'Los avisos imprescindibles de tu cuenta llegan siempre.'))), h('button', { class: 'btn' }, 'Guardar'));
show(h('header', { class: 'cabecera' }, logo('/'), h('div', { class: 'fila' }, me.admin && h('a', { href: '/admin' }, 'Administración'), h('a', { href: '/panel' }, 'Tus eventos'))), h('div', { class: 'cuenta pila' }, h('h1', {}, 'Mi cuenta'), h('p', {}, `${me.name}, ${me.email}`), cambio, noticias, h('section', { class: 'tarjeta pila' }, h('h2', {}, 'Conexiones'), h('p', {}, 'Maneja tus eventos con un agente de IA, como Claude, o desde tus propios programas.'), h('div', {}, h('a', { class: 'btn', href: '/conexiones' }, 'Ver conexiones'))), !me.admin && borrar));
