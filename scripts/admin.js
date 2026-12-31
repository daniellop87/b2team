// Gestión a mano, para vender por transferencia o ayudar a un cliente:
//   npm run admin -- jefe correo@bar.es                da acceso al panel de administración (/admin)
//   npm run admin -- nojefe correo@bar.es              se lo quita
//   npm run admin -- sin2fa correo@bar.es              quita el segundo paso, si se ha perdido el móvil
//   npm run admin -- plan correo@bar.es local          activa una suscripción
//   npm run admin -- quitar correo@bar.es local        la retira (solo las activadas a mano)
//   npm run admin -- evento ABC23 banquete             sube el aforo de un evento
//   npm run admin -- clave correo@bar.es               genera una contraseña nueva
//   npm run admin -- borrar correo@bar.es              borra la cuenta y sus eventos (las fotos, en un día)
//   npm run admin -- clientes                          lista de cuentas
import { randomBytes } from 'node:crypto';
import { all, asegura, get, run } from '../server/db.js';
import { setPassword } from '../server/auth.js';
import { ACTIVE, PLANS } from '../server/plans.js';

const [cmd, who = '', planId = ''] = process.argv.slice(2);
const die = (m) => { console.error(m); process.exit(1); };
const user = () => get('SELECT * FROM users WHERE email=?', who.toLowerCase()) || die('No hay ninguna cuenta con ese correo');
const plan = (mode) => (Object.hasOwn(PLANS, planId) && PLANS[planId].mode === mode ? PLANS[planId]
  : die(`Plan no válido. Opciones: ${Object.keys(PLANS).filter((k) => PLANS[k].mode === mode).join(', ')}`));

if (['jefe', 'nojefe', 'sin2fa'].includes(cmd)) {
  const u = user(), dicho = { jefe: 'Acceso de administración dado', nojefe: 'Acceso de administración quitado', sin2fa: 'Segundo paso quitado' }[cmd];
  if (cmd === 'sin2fa') run('UPDATE users SET totp=NULL WHERE id=?', u.id);
  else run('UPDATE users SET rol=?, suspendido=NULL WHERE id=?', cmd === 'jefe' ? 'admin' : 'cliente', u.id);
  run('DELETE FROM auth_sessions WHERE user_id=?', u.id); // tiene que volver a entrar
  run('INSERT INTO registro (created, quien, accion, detalle) VALUES (?,?,?,?)', Date.now(), 'servidor', dicho, u.email);
  asegura(); console.log(`${dicho}: ${u.email}.${cmd === 'jefe' ? ' Que entre otra vez y abra /admin.' : ''}`);
} else if (cmd === 'plan' || cmd === 'quitar') {
  plan('subscription');
  const u = user(), status = cmd === 'plan' ? 'active' : 'canceled';
  run(`INSERT INTO subs (id, user_id, plan, status, updated, importe) VALUES (?,?,?,?,?,0)
       ON CONFLICT (id) DO UPDATE SET status=excluded.status, updated=excluded.updated`, `manual_${u.id}_${planId}`, u.id, planId, status, Math.floor(Date.now() / 1000));
  console.log(`${planId}: ${cmd === 'plan' ? 'activado' : 'retirado'} para ${u.email}`);
} else if (cmd === 'evento') {
  const p = plan('payment');
  if (!run('UPDATE events SET capacity=MAX(capacity, ?) WHERE code=?', p.capacity, who.toUpperCase()).changes) die('No hay ningún evento con ese código');
  console.log(`Evento ${who.toUpperCase()}: hasta ${p.capacity} participantes`);
} else if (cmd === 'clave') {
  const u = user(), pass = randomBytes(9).toString('base64url');
  await setPassword(u.id, pass);
  console.log(`Contraseña nueva de ${u.email}: ${pass}`);
} else if (cmd === 'borrar') {
  const u = user(), viva = all("SELECT id, status FROM subs WHERE user_id=? AND id NOT LIKE 'manual_%'", u.id).find((s) => ACTIVE.includes(s.status));
  if (viva && planId !== 'seguro') die(`Tiene la suscripción ${viva.id}. Cancélala antes en Stripe y repite la orden añadiendo "seguro" al final.`);
  run('DELETE FROM users WHERE id=?', u.id);
  console.log(`Cuenta borrada: ${u.email}`);
} else if (cmd === 'clientes') {
  const l = all("SELECT u.email, u.name, u.created, (SELECT COUNT(*) FROM events WHERE user_id=u.id) n, (SELECT group_concat(plan || ' ' || status) FROM subs WHERE user_id=u.id) plan FROM users u ORDER BY created DESC");
  console.table(l.map((u) => ({ alta: new Date(u.created).toISOString().slice(0, 10), correo: u.email, nombre: u.name, eventos: u.n, suscripción: u.plan || '' })));
} else die('Órdenes: jefe, nojefe, sin2fa, clientes, borrar, plan, quitar, evento, clave');
