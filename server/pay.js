import { createHmac, timingSafeEqual } from 'node:crypto';
import { get, run } from './db.js';
import { ACTIVE, FREE_CAPACITY, PLANS } from './plans.js';

const KEY = process.env.STRIPE_SECRET_KEY, HOOK = process.env.STRIPE_WEBHOOK_SECRET;
export const paymentsOn = Boolean(KEY && HOOK);

export const activeSub = (userId, plan) =>
  Boolean(get(`SELECT 1 x FROM subs WHERE user_id=? AND plan=? AND status IN (${ACTIVE.map(() => '?').join(',')})`, userId, plan, ...ACTIVE));

export function capacityOf(ev) {
  const sub = Object.entries(PLANS).find(([, p]) => p.mode === 'subscription' && p.kinds.includes(ev.kind));
  return Math.max(FREE_CAPACITY, ev.capacity, sub && activeSub(ev.user_id, sub[0]) ? sub[1].capacity : 0);
}

async function stripe(path, params) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { method: 'POST', headers: { authorization: `Bearer ${KEY}` }, body: new URLSearchParams(params) });
  const body = await r.json();
  if (!r.ok) throw new Error(`Stripe ${path}: ${body.error?.message || r.status}`);
  return body;
}

export async function checkout(user, planId, ev, base) {
  const p = PLANS[planId], sub = p.mode === 'subscription';
  const back = ev ? `${base}/evento/${ev.id}` : `${base}/panel`;
  const meta = { user_id: user.id, plan: planId, ...(sub ? {} : { event_id: ev.id }) };
  const params = {
    mode: p.mode, success_url: `${back}?pago=ok`, cancel_url: back,
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': p.price,
    'line_items[0][price_data][product_data][name]': `Haz Piña ${p.name}`,
  };
  if (sub) params['line_items[0][price_data][recurring][interval]'] = 'month';
  if (user.stripe_customer) params.customer = user.stripe_customer;
  else { params.customer_email = user.email; if (!sub) params.customer_creation = 'always'; }
  for (const [k, v] of Object.entries(meta)) {
    params[`metadata[${k}]`] = v;
    if (sub) params[`subscription_data[metadata][${k}]`] = v;
  }
  return (await stripe('checkout/sessions', params)).url;
}
export const portal = async (user, base) => (await stripe('billing_portal/sessions', { customer: user.stripe_customer, return_url: `${base}/panel` })).url;

export function verify(raw, header, secret = HOOK, now = Date.now()) {
  const parts = String(header || '').split(',').map((x) => x.split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!secret || !t || Math.abs(now / 1000 - t) > 300) return false;
  const want = createHmac('sha256', secret).update(`${t}.`).update(raw).digest();
  return parts.some(([k, v]) => { const b = Buffer.from(k === 'v1' ? v || '' : '', 'hex'); return b.length === want.length && timingSafeEqual(b, want); });
}

export function handleHook(event) {
  const o = event.data.object, m = o.metadata || {}, plan = PLANS[m.plan];
  if (!plan || !get('SELECT 1 x FROM users WHERE id=?', m.user_id ?? '')) return;
  if (event.type.startsWith('checkout.session.')) {
    if (o.customer) run('UPDATE users SET stripe_customer=? WHERE id=?', o.customer, m.user_id);
    if (o.payment_status === 'paid' && m.event_id && plan.mode === 'payment')
      run('UPDATE events SET capacity=MAX(capacity, ?) WHERE id=? AND user_id=?', plan.capacity, m.event_id, m.user_id);
  } else if (event.type === 'customer.subscription.created') {
    // Stripe no garantiza el orden: el "created" no debe pisar una actualización que llegó antes.
    run('INSERT INTO subs (id, user_id, plan, status, updated) VALUES (?,?,?,?,?) ON CONFLICT (id) DO NOTHING', o.id, m.user_id, m.plan, o.status, event.created);
  } else if (['customer.subscription.updated', 'customer.subscription.deleted'].includes(event.type)) {
    run(`INSERT INTO subs (id, user_id, plan, status, updated) VALUES (?,?,?,?,?)
         ON CONFLICT (id) DO UPDATE SET status=excluded.status, updated=excluded.updated WHERE excluded.updated >= subs.updated`,
      o.id, m.user_id, m.plan, o.status, event.created);
  }
}
