import nodemailer from 'nodemailer';
import { MARCA } from '../public/js/catalogo.js';
import { esc, titular } from './legal.js';
import { llano, md } from './md.js';

const { SMTP_URL, CORREO_DE, BASE_URL } = process.env;
// Sin BASE_URL no se mandan enlaces: la dirección saldría de la petición, y quien la hace puede falsearla.
export const correoOn = Boolean(SMTP_URL && CORREO_DE && BASE_URL);
export const BASE = (BASE_URL || '').replace(/\/$/, '');
const transporte = correoOn ? nodemailer.createTransport(SMTP_URL) : null;
export const comprobarCorreo = () => transporte.verify();

// Los enlaces que empiezan por / se completan con la dirección de la web, y llevan de qué correo vienen.
const completa = (cuerpo, utm) => cuerpo.replace(/\]\((\/(?!\/)[^)\s]*)\)/g, (_, u) => {
  if (/\.(jpg|png|webp)$/.test(u)) return `](${u})`; // las fotos se completan después de comprobarlas
  if (!utm || /^\/(boletin|baja|media)\b/.test(u)) return `](${BASE}${u})`;
  const [ruta, ancla] = u.split('#');
  return `](${BASE}${ruta}${ruta.includes('?') ? '&' : '?'}utm_source=correo&utm_medium=email&utm_campaign=${utm}${ancla ? `#${ancla}` : ''})`;
});
const LETRA = 'Helvetica,Arial,sans-serif';
export function componer({ subject, body, cita, baja, utm }) {
  const c = completa(body, utm), pie = [MARCA, titular.nombre, titular.direccion].filter(Boolean).join(' · ');
  const p = `font:16px/1.55 ${LETRA};color:#10231c`;
  // Un enlace en negrita solo en su párrafo se convierte en botón.
  const html = (md(c)
    .replace(/<img src="\//g, `<img style="max-width:100%;height:auto;border-radius:10px" src="${BASE}/`).replace(/href="\/(?!\/)/g, `href="${BASE}/`)
    .replace(/<p><strong>(<a [^>]*>)([^<]*)<\/a><\/strong><\/p>/g, (_, a, t) => `<p style="margin:24px 0">${a.replace('<a ', `<a style="display:inline-block;background:#0c3a2d;color:#ffffff;font:bold 16px ${LETRA};text-decoration:none;padding:14px 22px;border-radius:10px" `)}${t}</a></p>`)
    .replace(/<p>/g, `<p style="${p};margin:0 0 16px">`).replace(/<h([23])[^>]*>/g, `<h$1 style="font:bold 20px/1.25 ${LETRA};color:#10231c;margin:26px 0 10px">`).replace(/<li>/g, `<li style="${p};margin:0 0 6px">`))
    // Lo que escribió la otra persona va tal cual: ni negritas ni enlaces.
    + (cita ? `<blockquote style="margin:24px 0 0;padding:0 0 0 14px;border-left:3px solid #d8e0d6;font:15px/1.5 ${LETRA};color:#4c6157">${esc(cita).replace(/\n/g, '<br>')}</blockquote>` : '');
  return {
    subject,
    text: `${llano(c)}${cita ? `\n\n${cita.split('\n').map((l) => `> ${l}`).join('\n')}` : ''}\n\n${pie}${baja ? `\nPara no recibir más correos como este: ${baja}` : ''}`,
    html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head><body style="margin:0;background:#f3f6f1"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px"><tr><td style="background:#f6c90e;padding:18px 26px;border-radius:14px 14px 0 0;font:900 22px ${LETRA};color:#0c3a2d">${MARCA}</td></tr><tr><td style="background:#ffffff;padding:28px 26px;border-radius:0 0 14px 14px">${html}</td></tr><tr><td style="padding:18px 26px;font:13px/1.5 ${LETRA};color:#4c6157">${esc(pie)}${baja ? `<br><a style="color:#4c6157" href="${esc(baja)}">No quiero recibir más correos como este</a>` : ''}</td></tr></table></td></tr></table></body></html>`,
    ...(baja && { headers: { 'List-Unsubscribe': `<${baja}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
  };
}
export const enviar = (to, m) => transporte.sendMail({ from: CORREO_DE, to, ...componer(m) });

export const correoClave = (to, token) => transporte.sendMail({
  from: CORREO_DE, to, subject: `Cambia tu contraseña de ${MARCA}`,
  text: `Hola:\n\nPara poner una contraseña nueva, abre este enlace. Vale durante una hora y se puede usar una vez.\n\n${BASE}/entrar#clave=${token}\n\nSi no lo has pedido, no hagas nada: tu contraseña sigue igual.\n\n${MARCA}`,
});
