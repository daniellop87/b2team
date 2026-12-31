// Precios de fábrica (en céntimos) y límites. Se cambian desde el panel de administración, que los guarda aparte.
import { lee } from './ajustes.js';

export const FREE_CAPACITY = 10;
export const PLANS = {
  fiesta: { name: 'Fiesta', price: 2900, per: 'evento', mode: 'payment', capacity: 50, kinds: ['boda', 'cumple', 'despedida', 'empresa', 'bar'], blurb: 'Cumpleaños, despedidas y cenas de grupo.' },
  banquete: { name: 'Banquete', price: 7900, per: 'evento', mode: 'payment', capacity: 300, kinds: ['boda', 'cumple', 'despedida', 'empresa', 'bar'], blurb: 'Bodas y salones llenos.' },
  local: { name: 'Local', price: 3900, per: 'mes', mode: 'subscription', capacity: 150, kinds: ['bar'], blurb: 'Bares, pubs y cafeterías. Todas las noches que quieras.' },
  empresa: { name: 'Empresa', price: 5900, per: 'mes', mode: 'subscription', capacity: 200, kinds: ['empresa'], blurb: 'Dinámicas de equipo sin límite de sesiones.' },
};
export const ACTIVE = ['active', 'trialing', 'past_due'];

// Lo que se cambia en el panel se aplica encima, sin perder lo de fábrica. "anual" es el precio por año: 0 si no se ofrece.
const FABRICA = structuredClone(PLANS), CAMBIABLE = ['name', 'price', 'capacity', 'blurb', 'anual', 'oculto'];
export function aplicaPlanes() {
  const c = lee('planes') || {};
  for (const [k, p] of Object.entries(FABRICA)) {
    Object.assign(PLANS[k], p, { anual: 0, oculto: false });
    for (const x of CAMBIABLE) if (c[k]?.[x] !== undefined) PLANS[k][x] = c[k][x];
  }
}
aplicaPlanes();
export const enVenta = () => Object.fromEntries(Object.entries(PLANS).filter(([, p]) => !p.oculto));
