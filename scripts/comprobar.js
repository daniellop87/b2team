// Dice qué falta para abrir al público. No enseña ninguna clave.   npm run comprobar
import { comprobarCorreo, correoOn } from '../server/correo.js';
import { all } from '../server/db.js';
import { legalOk, titular } from '../server/legal.js';
import { HOOK_EVENTS } from '../server/pay.js';

const E = process.env;
let faltan = 0;
const mira = (ok, bien, mal) => { if (!ok) faltan++; console.log(`${ok ? '  bien ' : ' FALTA '} ${ok ? bien : mal}`); };

mira(/^https:\/\//.test(E.BASE_URL || ''), `Dirección pública: ${E.BASE_URL}`, 'BASE_URL con la dirección https:// definitiva');
mira(legalOk, 'Datos del titular en los textos legales', `Datos del titular: ${Object.entries(titular).filter(([, v]) => !v).map(([k]) => `LEGAL_${k.toUpperCase()}`).join(', ')}`);

const key = E.STRIPE_SECRET_KEY || '';
mira(key && E.STRIPE_WEBHOOK_SECRET, 'Claves de Stripe puestas', 'STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET');
if (key) {
  mira(/^(sk|rk)_live_/.test(key), 'Stripe cobra de verdad', 'Stripe está en modo de prueba: no cobra dinero real');
  const r = await fetch('https://api.stripe.com/v1/webhook_endpoints?limit=100', { headers: { authorization: `Bearer ${key}` } }).catch(() => null);
  const d = await r?.json().catch(() => null);
  if (!r?.ok) mira(false, '', `Stripe no acepta la clave o no responde${d?.error?.type ? ` (${d.error.type})` : ''}`);
  else {
    const url = `${(E.BASE_URL || '').replace(/\/$/, '')}/api/stripe`, hook = d.data.find((x) => x.url === url && x.status === 'enabled');
    const sin = hook ? HOOK_EVENTS.filter((e) => !hook.enabled_events.includes(e) && !hook.enabled_events.includes('*')) : [];
    mira(hook && !sin.length, 'Stripe avisa a la web de los pagos', hook ? `Al webhook le faltan eventos: ${sin.join(', ')}` : `Webhook de Stripe apuntando a ${url}`);
  }
}
if (correoOn) await comprobarCorreo().then(() => mira(true, 'El correo se puede enviar'), (e) => mira(false, '', `El servidor de correo no acepta la conexión: ${e.code || e.message}`));
else mira(false, '', 'Correo: SMTP_URL y CORREO_DE (sin él nadie puede recuperar su contraseña)');

const jefes = all("SELECT totp FROM users WHERE rol='admin'");
mira(jefes.length, 'Hay quien administre la web', 'Nadie puede entrar en /admin: npm run admin -- jefe tu@correo');
if (jefes.length) mira(jefes.every((u) => u.totp), 'La administración pide el segundo paso', 'Segundo paso para entrar, en /admin, Sistema');

console.log(faltan ? `\nQueda${faltan === 1 ? '' : 'n'} ${faltan} por resolver.` : '\nTodo listo para abrir.');
process.exit(faltan ? 1 : 0);
