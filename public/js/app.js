// Inicio de la aplicación instalada (Android, iPhone o acceso directo): entrar a jugar, organizar o proyectar.
import { MARCA } from './catalogo.js';
import { act, api, app, h, show, toast } from './comun.js';
import { logo } from './marca.js';

const nativa = window.PinaApp, instalada = nativa || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
document.title = MARCA;
app.className = 'inicio';

// Vale el QR de cualquier cartel: solo se mira la ruta, y siempre se abre en esta misma web.
const rutaDe = (texto) => { try { return /^\/(?:j\/[A-Z0-9]{5}|aportar\/[a-f0-9]{18})$/.exec(new URL(texto).pathname)?.[0]; } catch { return null; } };
const carga = (src) => new Promise((ok, mal) => { const s = h('script', { src }); s.onload = ok; s.onerror = () => mal(new Error('No hay conexión. Escribe el código.')); document.head.append(s); });

async function escanea() {
  if (!window.jsQR) await carga('/js/jsqr.js');
  let flujo, sigue = true;
  try { flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
  catch { throw new Error('No podemos usar la cámara. Da permiso en los ajustes o escribe el código.'); }
  const video = h('video', { playsinline: true, muted: true, autoplay: true }), aviso = h('p', { role: 'status' }, 'Apunta al código QR de la pantalla');
  const cierra = () => { sigue = false; flujo.getTracks().forEach((t) => t.stop()); capa.remove(); };
  const capa = h('section', { class: 'lector', role: 'dialog', 'aria-label': 'Escanear el código QR' }, video, h('div', {}, aviso, h('button', { class: 'btn', onclick: cierra }, 'Cancelar')));
  document.body.append(capa); video.muted = true; video.srcObject = flujo; video.play().catch(() => {});
  capa.querySelector('button').focus();
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const mira = () => {
    if (!sigue) return;
    if (video.videoWidth) {
      const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
      g.drawImage(video, 0, 0, c.width, c.height);
      const r = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      if (r?.data) { const ruta = rutaDe(r.data); if (ruta) { cierra(); location.href = ruta; return; } aviso.textContent = `Ese QR no es de ${MARCA}`; }
    }
    setTimeout(mira, 120);
  };
  mira();
}

let proyecta = false;
function draw() {
  const fallo = h('p', { class: 'error', role: 'alert' });
  const f = h('form', { onsubmit: act(async () => {
    fallo.textContent = '';
    try { const { code } = await api(`/api/sala/${encodeURIComponent(f.codigo.value.trim())}`); location.href = `/${proyecta ? 'pantalla' : 'j'}/${code}`; } catch (e) { fallo.textContent = e.message; }
  }) }, h('input', { class: 'codigo', name: 'codigo', 'aria-label': 'Código de 5 letras y números', maxlength: 5, placeholder: 'ABC23', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', required: true }),
  h('button', { class: 'btn fuerte' }, proyecta ? 'Abrir la pantalla' : 'Jugar'), fallo);
  show(logo(null), h('h1', {}, proyecta ? '¿Qué concurso ponemos aquí?' : 'Escribe el código'), f,
    !proyecta && navigator.mediaDevices?.getUserMedia && h('button', { class: 'btn', onclick: act(escanea) }, 'Escanear el QR'),
    h('div', { class: 'otras' }, h('button', { class: 'btn', onclick: () => { proyecta = !proyecta; draw(); } }, proyecta ? 'Volver a jugar' : 'Usar como pantalla grande'), !proyecta && h('a', { class: 'btn', href: '/panel' }, 'Organizar un evento'),
      nativa?.servidor && h('button', { class: 'enlace', onclick: () => nativa.servidor() }, 'Cambiar de servidor (versión de prueba)')),
    !instalada && instalar());
}
function instalar() {
  if (iphone) return h('section', { class: 'instalar' }, h('strong', {}, 'Tenla a mano en tu iPhone'), h('p', {}, 'En Safari, toca Compartir y luego «Añadir a pantalla de inicio».'));
  return window.pinaInstala && h('section', { class: 'instalar' }, h('strong', {}, 'Tenla a mano'), h('button', { class: 'btn fuerte', onclick: act(async () => { const e = window.pinaInstala; window.pinaInstala = null; await e.prompt(); if ((await e.userChoice).outcome === 'accepted') toast('Instalada. Búscala entre tus aplicaciones.'); draw(); }) }, 'Instalar en este móvil'));
}
document.addEventListener('pina-instalable', () => { if (!instalada && !app.querySelector('.instalar')) app.append(instalar()); });
draw();
