import nodemailer from 'nodemailer';
import { MARCA } from '../public/js/catalogo.js';

const { SMTP_URL, CORREO_DE, BASE_URL } = process.env;
// Sin BASE_URL no se mandan enlaces: la dirección saldría de la petición, y quien la hace puede falsearla.
export const correoOn = Boolean(SMTP_URL && CORREO_DE && BASE_URL);
const transporte = correoOn ? nodemailer.createTransport(SMTP_URL) : null;
export const comprobarCorreo = () => transporte.verify();

export const correoClave = (to, token) => transporte.sendMail({
  from: CORREO_DE, to, subject: `Cambia tu contraseña de ${MARCA}`,
  text: `Hola:\n\nPara poner una contraseña nueva, abre este enlace. Vale durante una hora y se puede usar una vez.\n\n${BASE_URL.replace(/\/$/, '')}/entrar#clave=${token}\n\nSi no lo has pedido, no hagas nada: tu contraseña sigue igual.\n\n${MARCA}`,
});
