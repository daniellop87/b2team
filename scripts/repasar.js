// Vuelve a leer de Stripe los avisos de pago de los últimos días y los aplica. Sirve tras recuperar una copia
// o si la web estuvo caída. Repetirlo no hace daño.   npm run repasar -- [días, hasta 30]
import { HOOK_EVENTS, handleHook, paymentsOn, stripe } from '../server/pay.js';

const dias = Math.min(30, Math.max(1, Number(process.argv[2]) || 30));
if (!paymentsOn) { console.error('Los cobros no están activados: no hay nada que repasar.'); process.exit(1); }
const avisos = [];
for (let desde; ;) {
  const p = new URLSearchParams({ limit: '100', 'created[gte]': String(Math.floor(Date.now() / 1000 - dias * 86400)) });
  for (const t of HOOK_EVENTS) p.append('types[]', t);
  if (desde) p.set('starting_after', desde);
  const r = await stripe('GET', 'events', p);
  avisos.push(...r.data);
  if (!r.has_more) break;
  desde = r.data.at(-1).id;
}
avisos.reverse().sort((a, b) => a.created - b.created).forEach(handleHook);
console.log(`Repasados ${avisos.length} avisos de los últimos ${dias} días.`);
