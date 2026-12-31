import { createHmac, timingSafeEqual } from 'node:crypto';
import { all, get, run } from './db.js';
import { ACTIVE, FREE_CAPACITY, PLANS } from './plans.js';

const KEY = process.env.STRIPE_SECRET_KEY, HOOK = process.env.STRIPE_WEBHOOK_SECRET;
const LIVE = /_live_/.test(KEY || '');
export const paymentsOn = Boolean(KEY && HOOK);
export const HOOK_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired',
  'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'charge.refunded'];

export const activeSub = (userId, plan) =>
  Boolean(get(`SELECT 1 x FROM subs WHERE user_id=? AND plan=? AND status IN (${ACTIVE.map(() => '?').join(',')})`, userId, plan, ...ACTIVE));

export function capacityOf(ev) {
  const sub = Object.entries(PLANS).find(([, p]) => p.mode === 'subscription' && p.kinds.includes(ev.kind));
  // Si luego se baja el aforo del plan, quien ya lo tenía conserva el que contrató.
  const suyo = sub && get(`SELECT MAX(COALESCE(aforo, 0)) a FROM subs WHERE user_id=? AND plan=? AND status IN (${ACTIVE.map(() => '?').join(',')})`, ev.user_id, sub[0], ...ACTIVE).a;
  return Math.max(FREE_CAPACITY, ev.capacity, suyo ?? 0, sub && suyo !== null ? sub[1].capacity : 0);
}
// Apunta a cada suscripción el aforo vigente. Se llama al arrancar y justo antes de cambiar los planes.
export const fijaAforos = () => { for (const [k, p] of Object.entries(PLANS)) if (p.mode === 'subscription') run('UPDATE subs SET aforo=? WHERE plan=? AND aforo IS NULL', p.capacity, k); };

export async function stripe(method, path, params, version) {
  const q = params && new URLSearchParams(params), read = method === 'GET';
  const r = await fetch(`https://api.stripe.com/v1/${path}${read && q ? `?${q}` : ''}`, {
    method, headers: { authorization: `Bearer ${KEY}`, ...(version && { 'stripe-version': version }) }, body: read ? undefined : q, signal: AbortSignal.timeout(15000) });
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

// Con un cupón del 100 % no se cobra nada, pero la compra vale igual.
const PAGADO = ['paid', 'no_payment_required'];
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
  if (!PAGADO.includes(s.payment_status)) return 'pendiente';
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

export async function checkout(user, planId, ev, base, anual = false) {
  const p = PLANS[planId], sub = p.mode === 'subscription';
  const back = ev ? `${base}/evento/${ev.id}` : `${base}/panel`;
  const meta = { user_id: user.id, plan: planId, ...(sub ? {} : { event_id: ev.id }) };
  const params = {
    mode: p.mode, success_url: `${back}?pago=ok`, cancel_url: back, locale: 'es',
    billing_address_collection: 'required', 'tax_id_collection[enabled]': 'true', 'customer_update[name]': 'auto', 'customer_update[address]': 'auto',
    'custom_text[submit][message]': 'Al pagar pides que el servicio empiece ya. Tienes 14 días para arrepentirte mientras no hayas celebrado un evento con el aforo ampliado.',
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': anual ? p.anual : p.price,
    allow_promotion_codes: 'true',
    'line_items[0][price_data][product_data][name]': `Haz Piña ${p.name}`,
  };
  if (sub) params['line_items[0][price_data][recurring][interval]'] = anual ? 'year' : 'month';
  else params['invoice_creation[enabled]'] = 'true';
  for (const [k, v] of Object.entries(meta)) {
    params[`metadata[${k}]`] = v;
    if (sub) params[`subscription_data[metadata][${k}]`] = v;
  }
  const s = await withCustomer(user, (customer) => stripe('POST', 'checkout/sessions', { ...params, customer }));
  run('INSERT INTO checkouts (id, user_id, plan, event_id, created) VALUES (?,?,?,?,?)', s.id, user.id, planId, ev?.id ?? null, Date.now());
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
  if (event.type === 'invoice.paid') return cuota(event);
  if (event.type === 'charge.refunded') return devolucion(event);
  const o = event.data.object, m = o.metadata || {}, plan = PLANS[m.plan], session = event.type.startsWith('checkout.session.');
  if (!plan) return; // de otro producto de la misma cuenta de Stripe
  if ((event.livemode ?? LIVE) !== LIVE) return console.warn(`Stripe: ignorado ${o.id}, es de ${LIVE ? 'prueba' : 'cobro real'}`);
  const paid = session && PAGADO.includes(o.payment_status), alive = !session && ACTIVE.includes(o.status);
  if (!get('SELECT 1 x FROM users WHERE id=?', m.user_id ?? '')) {
    if (paid || alive) console.error(`COBRO SIN CUENTA: ${o.id}. Míralo en Stripe y devuélvelo o cancélalo.`);
    return;
  }
  if (typeof o.customer === 'string') run('UPDATE users SET stripe_customer=? WHERE id=? AND stripe_customer IS NULL', o.customer, m.user_id);
  if (session) {
    if (paid && plan.mode === 'payment' && !run('UPDATE events SET capacity=MAX(capacity, ?) WHERE id=? AND user_id=?', plan.capacity, m.event_id ?? '', m.user_id).changes)
      console.error(`COBRO SIN EVENTO: ${o.id}. Míralo en Stripe y devuélvelo.`);
    if (paid && plan.mode === 'payment') apunta({ id: o.id, user: m.user_id, plan: m.plan, evento: m.event_id, importe: o.amount_total ?? 0, intent: idDe(o.payment_intent), created: event.created });
    // Los pagos lentos, como una domiciliación, tardan días: no se ha quedado a medias.
    if (!paid && event.type === 'checkout.session.completed') run('UPDATE checkouts SET pendiente=1 WHERE id=?', o.id);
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
  const precio = !session && o.items?.data?.[0]?.price;
  if (precio) run('UPDATE subs SET importe=?, cada=?, creada=COALESCE(creada, ?) WHERE id=?', precio.unit_amount, precio.recurring?.interval ?? 'month', o.start_date ?? o.created ?? event.created, o.id);
  // Ya cancelada, pero con el periodo pagado sin terminar: no se va a cobrar más.
  if (!session) run('UPDATE subs SET fin=? WHERE id=? AND updated<=?', o.cancel_at_period_end || o.cancel_at ? 1 : 0, o.id, event.created);
  if (alive) run('DELETE FROM checkouts WHERE user_id=? AND plan=?', m.user_id, m.plan);
  if (precio && alive) return rebaja(o, precio.unit_amount);
}
// Lo que se cobra de verdad cada vez, con los cupones que duran siempre.
function rebaja(o, importe) {
  const l = [o.discount, ...(o.discounts || [])].filter(Boolean), pon = (ds) => {
    const n = ds.map((d) => d.coupon).filter((c) => c?.duration === 'forever').reduce((s, c) => (c.percent_off ? s * (1 - c.percent_off / 100) : s - (c.amount_off || 0)), importe);
    run('UPDATE subs SET neto=? WHERE id=?', Math.max(0, Math.round(n)), o.id);
  };
  if (!l.length || l.every((d) => d.coupon)) return pon(l);
  if (paymentsOn) return stripe('GET', `subscriptions/${o.id}`, { 'expand[]': 'discounts' }, V).then((s) => pon((s.discounts || []).filter((d) => d.coupon))).catch((e) => console.error('Cupón sin apuntar:', e.message));
}

// ---------- libro de ventas: lo que enseña el panel de administración. Las facturas las guarda Stripe ----------
const idDe = (x) => (typeof x === 'string' ? x : x?.id) || null;
const apunta = (p) => run('INSERT INTO pagos (id, user_id, plan, event_id, importe, intent, factura, created) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING',
  p.id, p.user, p.plan, p.evento ?? null, p.importe, p.intent ?? null, p.factura ?? null, p.created * 1000);
function cuota(event) {
  const f = event.data.object, sub = f.parent?.subscription_details || f.subscription_details, m = sub?.metadata || f.lines?.data?.[0]?.metadata || {};
  // Las facturas de los pagos sueltos ya están apuntadas al confirmarse el pago.
  if (!sub && !f.subscription) return;
  if ((event.livemode ?? LIVE) !== LIVE || !PLANS[m.plan] || !f.amount_paid || !get('SELECT 1 x FROM users WHERE id=?', m.user_id ?? '')) return;
  apunta({ id: f.id, user: m.user_id, plan: m.plan, importe: f.amount_paid, intent: idDe(f.payment_intent), factura: f.hosted_invoice_url, created: event.created });
}
const devuelve = (campo, valor, importe) => valor && run(`UPDATE pagos SET devuelto=MAX(devuelto, ?) WHERE ${campo}=?`, importe, valor).changes > 0;
function devolucion(event) {
  const c = event.data.object, pi = idDe(c.payment_intent);
  if ((event.livemode ?? LIVE) !== LIVE) return;
  if (devuelve('intent', pi, c.amount_refunded) || devuelve('id', idDe(c.invoice), c.amount_refunded) || !paymentsOn || !pi) return;
  // En las cuotas, las versiones nuevas de Stripe no dicen en el aviso de qué factura son: se pregunta.
  return stripe('GET', 'invoice_payments', { 'payment[type]': 'payment_intent', 'payment[payment_intent]': pi })
    .then((r) => { if (!devuelve('id', idDe(r.data?.[0]?.invoice), c.amount_refunded)) console.warn(`Stripe: devolución ${c.id} de otro producto`); })
    .catch((e) => console.error(`DEVOLUCIÓN SIN APUNTAR: ${c.id}. ${e.message}`));
}

// ---------- cupones: viven en Stripe, que los comprueba al pagar ----------
const V = '2024-06-20';
export async function cupones() {
  const r = await stripe('GET', 'promotion_codes', { limit: 100 }, V);
  return r.data.map((c) => ({ id: c.id, code: c.code, activo: c.active, usos: c.times_redeemed, max: c.max_redemptions, caduca: c.expires_at && c.expires_at * 1000,
    porciento: c.coupon.percent_off, importe: c.coupon.amount_off, dura: c.coupon.duration, meses: c.coupon.duration_in_months }));
}
export async function creaCupon({ code, porciento, importe, dura, meses, max, caduca }) {
  const c = await stripe('POST', 'coupons', { name: code, duration: dura, ...(porciento ? { percent_off: porciento } : { amount_off: importe, currency: 'eur' }), ...(dura === 'repeating' && { duration_in_months: meses }) }, V);
  await stripe('POST', 'promotion_codes', { coupon: c.id, code, ...(max && { max_redemptions: max }), ...(caduca && { expires_at: Math.floor(caduca / 1000) }) }, V);
}
export const activaCupon = (id, activo) => stripe('POST', `promotion_codes/${id}`, { active: String(activo) }, V);
export const cancelaSub = (id, ya) => (ya ? stripe('DELETE', `subscriptions/${id}`) : stripe('POST', `subscriptions/${id}`, { cancel_at_period_end: 'true' }));
