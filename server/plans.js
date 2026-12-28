// Precios (en céntimos) y límites. Cambiar aquí basta: la web y Stripe leen de este fichero.
export const FREE_CAPACITY = 10;
export const PLANS = {
  fiesta: { name: 'Fiesta', price: 2900, per: 'evento', mode: 'payment', capacity: 50, kinds: ['boda', 'cumple', 'despedida', 'empresa', 'bar'], blurb: 'Cumpleaños, despedidas y cenas de grupo.' },
  banquete: { name: 'Banquete', price: 7900, per: 'evento', mode: 'payment', capacity: 300, kinds: ['boda', 'cumple', 'despedida', 'empresa', 'bar'], blurb: 'Bodas y salones llenos.' },
  local: { name: 'Local', price: 3900, per: 'mes', mode: 'subscription', capacity: 150, kinds: ['bar'], blurb: 'Bares, pubs y cafeterías. Todas las noches que quieras.' },
  empresa: { name: 'Empresa', price: 5900, per: 'mes', mode: 'subscription', capacity: 200, kinds: ['empresa'], blurb: 'Dinámicas de equipo sin límite de sesiones.' },
};
export const ACTIVE = ['active', 'trialing', 'past_due'];
