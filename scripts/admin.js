// Gestión a mano, para vender por transferencia o ayudar a un cliente:
//   npm run admin -- plan correo@bar.es local          activa una suscripción
//   npm run admin -- quitar correo@bar.es local        la retira (solo las activadas a mano)
//   npm run admin -- evento ABC23 banquete             sube el aforo de un evento
//   npm run admin -- clave correo@bar.es               genera una contraseña nueva
import { randomBytes } from 'node:crypto';
import { get, run } from '../server/db.js';
import { hashPassword } from '../server/auth.js';
import { PLANS } from '../server/plans.js';

const [cmd, who = '', planId = ''] = process.argv.slice(2);
const die = (m) => { console.error(m); process.exit(1); };
const user = () => get('SELECT * FROM users WHERE email=?', who.toLowerCase()) || die('No hay ninguna cuenta con ese correo');
const plan = (mode) => (Object.hasOwn(PLANS, planId) && PLANS[planId].mode === mode ? PLANS[planId]
  : die(`Plan no válido. Opciones: ${Object.keys(PLANS).filter((k) => PLANS[k].mode === mode).join(', ')}`));

if (cmd === 'plan' || cmd === 'quitar') {
  plan('subscription');
  const u = user(), status = cmd === 'plan' ? 'active' : 'canceled';
  run(`INSERT INTO subs (id, user_id, plan, status, updated) VALUES (?,?,?,?,?)
       ON CONFLICT (id) DO UPDATE SET status=excluded.status, updated=excluded.updated`, `manual_${u.id}_${planId}`, u.id, planId, status, Math.floor(Date.now() / 1000));
  console.log(`${planId}: ${cmd === 'plan' ? 'activado' : 'retirado'} para ${u.email}`);
} else if (cmd === 'evento') {
  const p = plan('payment');
  if (!run('UPDATE events SET capacity=MAX(capacity, ?) WHERE code=?', p.capacity, who.toUpperCase()).changes) die('No hay ningún evento con ese código');
  console.log(`Evento ${who.toUpperCase()}: hasta ${p.capacity} participantes`);
} else if (cmd === 'clave') {
  const u = user(), pass = randomBytes(9).toString('base64url');
  run('UPDATE users SET pass=? WHERE id=?', await hashPassword(pass), u.id);
  run('DELETE FROM auth_sessions WHERE user_id=?', u.id);
  console.log(`Contraseña nueva de ${u.email}: ${pass}`);
} else die('Órdenes: plan, quitar, evento, clave');
