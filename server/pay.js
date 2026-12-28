import { createHmac, timingSafeEqual } from 'node:crypto';
import { all, get, run } from './db.js';
import { ACTIVE, FREE_CAPACITY, PLANS } from './plans.js';

const KEY = process.env.STRIPE_SECRET_KEY, HOOK = process.env.STRIPE_WEBHOOK_SECRET;
const LIVE = /_live_/.test(KEY || '');
export const paymentsOn = Boolean(KEY && HOOK);
export const HOOK_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired',
  'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'];

export const activeSub = (userId, plan) =>
  Boolean(get(`SELECT 1 x FROM subs WHERE user_id=? AND plan=? AND status IN (${ACTIVE.map(() => '?').join(',')})`, userId, plan, ...ACTIVE));

export function capacityOf(ev) {
  const sub = Object.entries(PLANS).find(([, p]) => p.mode === 'subscription' && p.kinds.includes(ev.kind));
  return Math.max(FREE_CAPACITY, ev.capacity, sub && activeSub(ev.user_id, sub[0]) ? sub[1].capacity : 0);
}

export async function stripe(method, path, params) {
  const q = params && new URLSearchParams(params), read = method === 'GET';
  const r = await fetch(`https://api.stripe.com/v1/${path}${read && q ? `?${q}` : ''}`, {
    method, headers: { authorization: `Bearer ${KEY}` }, body: read ? undefined : q, signal: AbortSignal.timeout(15000) });
  const body = await r.json();
  if (!r.ok) throw Object.assign(new Error(`Stripe ${path}: ${body.error?.message || r.status}`), { stripe: true, code: body.error?.code, param: body.error?.param });
  return body;
}

// Los pasos de cobro de una misma cuenta van de uno en uno: dos pestañas a la vez no abren dos pagos.
const colas = new Map();
export function enCola(userId, fn) {
  const p = (colas.get(userId) || Promise.resolve()).then(fn), fin = p.catch(() => {}).then(() => { if (colas.get(userId) === fin) colas.delete(userId); });
  colas.set(userId, fin);
  return p;
}

// Un solo cliente de Stripe por cuenta, creado antes del primer pago: así el portal enseña todas sus suscripciones.
async function customerOf(user) {
  const saved = get('SELECT stripe_customer c FROM users WHERE id=?', user.id)?.c;
  if (saved) return saved;
  const { id } = await stripe('POST', 'customers', { email: user.email, name: user.name, 'metadata[user_id]': user.id });
  run('UPDATE users SET stripe_customer=? WHERE id=?', id, user.id);
  return id;
}
// Al pasar de las claves de prueba a las reales, el cliente guardado deja de existir para Stripe.
async function withCustomer(user, fn) {
  try { return await fn(await customerOf(user)); } catch (e) {
    if (e.code !== 'resource_missing' || e.param !== 'customer') throw e;
    run('UPDATE users SET stripe_customer=NULL WHERE id=?', user.id);
    return fn(await customerOf(user));
  }
}

// Cierra un pago a medias. Devuelve 'libre', 'pagado' (y lo aplica, por si el aviso de Stripe no llegó) o 'pendiente'.
async function closeOne(row) {
  const libre = () => { run('DELETE FROM checkouts WHERE id=?', row.id); return 'libre'; };
  if (!paymentsOn) return libre();
  try { await stripe('POST', `checkout/sessions/${row.id}/expire`); return libre(); } catch (e) {
    if (e.code === 'resource_missing') return libre();
    if (!e.stripe) throw e;
  }
  const s = await stripe('GET', `checkout/sessions/${row.id}`, { 'expand[]': 'subscription' });
  if (s.status === 'expired') return libre();
  if (s.status !== 'complete') throw new Error(`Stripe: no se puede cerrar ${row.id}`);
  if (s.payment_status !== 'paid') return 'pendiente';
  const created = Math.floor(Date.now() / 1000);
  handleHook({ type: 'checkout.session.completed', created, data: { object: s } });
  if (s.subscription?.id) handleHook({ type: 'customer.subscription.updated', created, data: { object: s.subscription } });
  run('DELETE FROM checkouts WHERE id=?', row.id);
  return 'pagado';
}
export async function closeCheckouts(userId, test = () => true) {
  const res = [];
  for (const row of all('SELECT * FROM checkouts WHERE user_id=?', userId).filter(test)) res.push(await closeOne(row));
  return res.includes('pendiente') ? 'pendiente' : res.includes('pagado') ? 'pagado' : 'libre';
}

export async function checkout(user, planId, ev, base) {
  const p = PLANS[planId], sub = p.mode === 'subscription';
  const back = ev ? `${base}/evento/${ev.id}` : `${base}/panel`;
  const meta = { user_id: user.id, plan: planId, ...(sub ? {} : { event_id: ev.id }) };
  const params = {
    mode: p.mode, success_url: `${back}?pago=ok`, cancel_url: back, locale: 'es',
    billing_address_collection: 'required', 'tax_id_collection[enabled]': 'true', 'customer_update[name]': 'auto', 'customer_update[address]': 'auto',
    'custom_text[submit][message]': 'Al pagar pides que el servicio empiece ya. Tienes 14 días para arrepentirte mientras no hayas celebrado el evento.',
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': p.price,
    'line_items[0][price_data][product_data][name]': `Haz Piña ${p.name}`,
  };
  if (sub) params['line_items[0][price_data][recurring][interval]'] = 'month';
  else params['invoice_creation[enabled]'] = 'true';
  for (const [k, v] of Object.entries(meta)) {
    params[`metadata[${k}]`] = v;
    if (sub) params[`subscription_data[metadata][${k}]`] = v;
  }
  const s = await withCustomer(user, (customer) => stripe('POST', 'checkout/sessions', { ...params, customer }));
  run('INSERT INTO checkouts VALUES (?,?,?,?,?)', s.id, user.id, planId, ev?.id ?? null, Date.now());
  return s.url;
}
export const portal = async (user, base) => (await withCustomer(user, (customer) => stripe('POST', 'billing_portal/sessions', { customer, return_url: `${base}/panel` }))).url;

export function verify(raw, header, secret = HOOK, now = Date.now()) {
  const parts = String(header || '').split(',').map((x) => x.split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!secret || !t || Math.abs(now / 1000 - t) > 300) return false;
  const want = createHmac('sha256', secret).update(`${t}.`).update(raw).digest();
  return parts.some(([k, v]) => { const b = Buffer.from(k === 'v1' ? v || '' : '', 'hex'); return b.length === want.length && timingSafeEqual(b, want); });
}

// Se puede llamar varias veces con el mismo aviso sin que cambie el resultado.
export function handleHook(event) {
  const o = event.data.object, m = o.metadata || {}, plan = PLANS[m.plan], session = event.type.startsWith('checkout.session.');
  if (!plan) return; // de otro producto de la misma cuenta de Stripe
  if ((event.livemode ?? LIVE) !== LIVE) return console.warn(`Stripe: ignorado ${o.id}, es de ${LIVE ? 'prueba' : 'cobro real'}`);
  const paid = session && o.payment_status === 'paid', alive = !session && ACTIVE.includes(o.status);
  if (!get('SELECT 1 x FROM users WHERE id=?', m.user_id ?? '')) {
    if (paid || alive) console.error(`COBRO SIN CUENTA: ${o.id}. Míralo en Stripe y devuélvelo o cancélalo.`);
    return;
  }
  if (typeof o.customer === 'string') run('UPDATE users SET stripe_customer=? WHERE id=? AND stripe_customer IS NULL', o.customer, m.user_id);
  if (session) {
    if (paid && plan.mode === 'payment' && !run('UPDATE events SET capacity=MAX(capacity, ?) WHERE id=? AND user_id=?', plan.capacity, m.event_id ?? '', m.user_id).changes)
      console.error(`COBRO SIN EVENTO: ${o.id}. Míralo en Stripe y devuélvelo.`);
    // Una suscripción pagada sigue anotada hasta que llega su propio aviso, para que no se compre otra entretanto.
    if ((paid && plan.mode === 'payment') || /(expired|failed)$/.test(event.type)) run('DELETE FROM checkouts WHERE id=?', o.id);
  } else if (event.type === 'customer.subscription.created') {
    // Stripe no garantiza el orden: el "created" no debe pisar una actualización que llegó antes.
    run('INSERT INTO subs (id, user_id, plan, status, updated) VALUES (?,?,?,?,?) ON CONFLICT (id) DO NOTHING', o.id, m.user_id, m.plan, o.status, event.created);
  } else if (['customer.subscription.updated', 'customer.subscription.deleted'].includes(event.type)) {
    run(`INSERT INTO subs (id, user_id, plan, status, updated) VALUES (?,?,?,?,?)
         ON CONFLICT (id) DO UPDATE SET status=excluded.status, updated=excluded.updated WHERE excluded.updated >= subs.updated`,
      o.id, m.user_id, m.plan, o.status, event.created);
  }
  if (alive) run('DELETE FROM checkouts WHERE user_id=? AND plan=?', m.user_id, m.plan);
}
