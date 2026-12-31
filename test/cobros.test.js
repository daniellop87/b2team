import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

// Stripe de mentira: clientes, sesiones de pago y avisos, con los mismos errores que el de verdad.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cobros-')), real = globalThis.fetch;
const st = { customers: new Set(), sessions: new Map(), events: [], n: 0 };
const resp = (body, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, o = {}) => {
  if (!String(url).startsWith('https://api.stripe.com/')) return real(url, o);
  const u = new URL(url), p = u.pathname.slice(4), b = new URLSearchParams(o.body);
  if (p === 'customers') { const id = `cus_${++st.n}`; st.customers.add(id); return resp({ id }); }
  if (p === 'events') return resp({ data: st.events, has_more: false });
  if (b.has('customer') && !st.customers.has(b.get('customer'))) return resp({ error: { code: 'resource_missing', param: 'customer' } }, 400);
  if (p === 'billing_portal/sessions') return resp({ url: 'https://portal' });
  if (p === 'checkout/sessions') {
    const id = `cs_${++st.n}`, metadata = Object.fromEntries([...b].filter(([k]) => /^metadata/.test(k)).map(([k, v]) => [k.slice(9, -1), v]));
    st.sessions.set(id, { id, status: 'open', payment_status: 'unpaid', customer: b.get('customer'), metadata });
    return resp({ id, url: `https://pago/${id}` });
  }
  const [, id, exp] = /^checkout\/sessions\/(\w+)(\/expire)?$/.exec(p), s = st.sessions.get(id);
  if (!s) return resp({ error: { code: 'resource_missing', param: 'session' } }, 404);
  if (exp && s.status !== 'open') return resp({ error: { message: 'no abierta' } }, 400);
  if (exp) s.status = 'expired';
  return resp(s);
};

let base, server, db, pay, media, cookie, n = 0, uid;
const call = async (method, url, body) => {
  const r = await real(base + url, { method, headers: { 'content-type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null), set: r.headers.get('set-cookie')?.split(';')[0] };
};
const alta = async () => {
  const email = `c${++n}@ejemplo.es`; cookie = '';
  cookie = (await call('POST', '/api/registro', { email, name: 'Ana', password: 'contraseña1', terms: true })).set;
  uid = db.get('SELECT id FROM users WHERE email=?', email).id;
};
const evento = async () => (await call('POST', '/api/eventos', { kind: 'bar', title: 'E' })).body.id;
const abiertas = () => [...st.sessions.values()].filter((s) => s.status === 'open' && s.metadata.user_id === uid);
const paga = (s, sub) => Object.assign(s, { status: 'complete', payment_status: 'paid', subscription: sub && { id: sub, status: 'active', metadata: s.metadata } });

before(async () => {
  Object.assign(process.env, { DATA_DIR: dir, PORT: '0', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test' });
  ({ server } = await import('../server/index.js'));
  db = await import('../server/db.js'); pay = await import('../server/pay.js'); media = await import('../server/media.js');
  if (!server.listening) await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('dos pestañas no pagan dos veces: solo queda un pago abierto y un solo cliente', async () => {
  await alta();
  const antes = st.customers.size, r = await Promise.all([1, 2, 3].map(() => call('POST', '/api/pagar', { plan: 'local' })));
  assert.deepEqual(r.map((x) => x.status), [200, 200, 200]);
  assert.equal(st.customers.size - antes, 1); assert.equal(abiertas().length, 1);
  // Paga, pero el aviso de Stripe no ha llegado: el siguiente intento lo descubre y lo aplica.
  paga(abiertas()[0], 'sub_a');
  assert.equal((await call('POST', '/api/pagar', { plan: 'local' })).status, 409);
  assert.deepEqual((await call('GET', '/api/yo')).body.subs, ['local']);
  assert.equal((await call('POST', '/api/pagar', { plan: 'local' })).status, 409);
});

test('un pago lento bloquea otro igual hasta que se confirma o falla', async () => {
  await alta(); const event = await evento();
  await call('POST', '/api/pagar', { plan: 'fiesta', event });
  const s = abiertas()[0]; s.status = 'complete';
  assert.equal((await call('POST', '/api/pagar', { plan: 'banquete', event })).status, 409);
  assert.equal((await call('DELETE', `/api/eventos/${event}`)).status, 409, 'no se borra lo que se está pagando');
  pay.handleHook({ type: 'checkout.session.async_payment_failed', created: 1, data: { object: s } });
  assert.equal((await call('POST', '/api/pagar', { plan: 'banquete', event })).status, 200);
});

test('de claves de prueba a reales: se crea un cliente nuevo en vez de fallar', async () => {
  await alta(); const event = await evento();
  db.run('UPDATE users SET stripe_customer=? WHERE id=?', 'cus_viejo', uid);
  assert.equal((await call('POST', '/api/pagar', { plan: 'fiesta', event })).status, 200);
  assert.notEqual(db.get('SELECT stripe_customer c FROM users WHERE id=?', uid).c, 'cus_viejo');
  pay.handleHook({ type: 'checkout.session.completed', livemode: true, created: 1, data: { object: { id: 'x', payment_status: 'paid', metadata: { user_id: uid, plan: 'fiesta', event_id: event } } } });
  assert.equal((await call('GET', `/api/eventos/${event}`)).body.capacity, 10, 'un aviso de otro modo no cuenta');
});

test('borrar cierra los pagos abiertos, y no se borra si se acaba de pagar', async () => {
  await alta(); const event = await evento();
  await call('POST', '/api/pagar', { plan: 'fiesta', event }); const s = abiertas()[0];
  assert.equal((await call('DELETE', `/api/eventos/${event}`)).status, 200); assert.equal(s.status, 'expired');
  await call('POST', '/api/pagar', { plan: 'local' }); paga(abiertas()[0], 'sub_b');
  assert.equal((await call('POST', '/api/cuenta/borrar', { password: 'contraseña1' })).status, 409);
  assert.equal((await call('POST', '/api/cuenta/borrar', { password: 'contraseña1' })).status, 409, 'ahora la suscripción está viva');
  db.run("UPDATE subs SET status='canceled' WHERE id='sub_b'");
  await call('POST', '/api/pagar', { plan: 'local' }); const t = abiertas()[0];
  assert.equal((await call('POST', '/api/cuenta/borrar', { password: 'contraseña1' })).status, 200); assert.equal(t.status, 'expired');
});

test('repasar los avisos de Stripe repone lo que se perdió, sin importar cuántas veces', async () => {
  await alta(); const event = await evento(), m = { user_id: uid, plan: 'fiesta', event_id: event };
  const dato = (type, created, object) => ({ id: `evt_${created}`, type, created, livemode: false, data: { object } });
  st.events = [dato('customer.subscription.deleted', 9, { id: 'sub_c', status: 'canceled', metadata: { user_id: uid, plan: 'local' } }), dato('checkout.session.completed', 5, { id: 'cs_x', customer: 'cus_z', payment_status: 'paid', metadata: m }), dato('customer.subscription.created', 3, { id: 'sub_c', status: 'active', metadata: { user_id: uid, plan: 'local' } })];
  await import('../scripts/repasar.js'); await import('../scripts/repasar.js?otra');
  assert.equal((await call('GET', `/api/eventos/${event}`)).body.capacity, 50);
  assert.equal(db.get("SELECT status FROM subs WHERE id='sub_c'").status, 'canceled');
});

test('al cambiar la contraseña, el mando abierto con la sesión anterior deja de mandar', async () => {
  await alta(); const id = await evento();
  const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie } }); let s, cerrado = false;
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'state') s = m.s; }); ws.on('close', () => { cerrado = true; });
  await new Promise((r) => ws.on('open', r)); ws.send(JSON.stringify({ t: 'hello', role: 'host', id }));
  for (let i = 0; i < 100 && !s; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal((await call('POST', '/api/cuenta/clave', { password: 'contraseña1', nueva: 'contraseña2' })).status, 200);
  ws.send(JSON.stringify({ t: 'cmd', a: 'auto', v: true }));
  for (let i = 0; i < 100 && !cerrado; i++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(cerrado); assert.notEqual(JSON.parse(db.get('SELECT config FROM events WHERE id=?', id).config).auto, true);
});

test('las fotos que nadie usa se borran pasado un día; las demás se quedan', async () => {
  await alta(); const id = await evento(), f = (c) => `${c.repeat(32)}.jpg`, ruta = (x) => path.join(db.MEDIA_DIR, x);
  for (const c of ['a', 'b', 'c']) fs.writeFileSync(ruta(f(c)), 'x');
  db.run('INSERT INTO items VALUES (?,?,?,?,?)', 'it', id, 99, 'slide', JSON.stringify({ image: f('a') }));
  const viejo = new Date(Date.now() - 2 * 864e5); fs.utimesSync(ruta(f('a')), viejo, viejo); fs.utimesSync(ruta(f('b')), viejo, viejo);
  media.sweepMedia();
  assert.deepEqual(['a', 'b', 'c'].map((c) => fs.existsSync(ruta(f(c)))), [true, false, true]);
});

test('el presentador parte las frases largas sin perder palabras', async () => {
  const { trocea } = await import('../public/js/sonido.js');
  const t = `¡Empezamos! ${'Palabra '.repeat(60).trim()}. Eran 1.665 escalones.`, r = trocea(t);
  assert.equal(r.join(' '), t); assert.ok(r.every((x) => x.length <= 141)); assert.equal(r[0], '¡Empezamos!');
});

test('libro de ventas: pagos sueltos, cuotas y devoluciones se apuntan una sola vez', async () => {
  await alta(); const event = await evento(), pagos = () => db.all('SELECT * FROM pagos WHERE user_id=? ORDER BY created', uid);
  await call('POST', '/api/pagar', { plan: 'fiesta', event });
  const s = Object.assign(paga(abiertas()[0]), { amount_total: 2900, payment_intent: 'pi_1' }), aviso = { type: 'checkout.session.completed', created: 1000, data: { object: s } };
  pay.handleHook(aviso); pay.handleHook(aviso);
  assert.deepEqual(pagos().map((p) => [p.importe, p.devuelto]), [[2900, 0]]);
  pay.handleHook({ type: 'charge.refunded', created: 1001, data: { object: { id: 'ch_1', payment_intent: 'pi_1', amount_refunded: 1000 } } });
  assert.equal(pagos()[0].devuelto, 1000);
  const m = { user_id: uid, plan: 'local' };
  pay.handleHook({ type: 'customer.subscription.created', created: 1002, data: { object: { id: 'sub_x', status: 'active', metadata: m, items: { data: [{ price: { unit_amount: 3900, recurring: { interval: 'month' } } }] } } } });
  const f = { type: 'invoice.paid', created: 1003, data: { object: { id: 'in_1', amount_paid: 3900, hosted_invoice_url: 'https://f', parent: { subscription_details: { metadata: m } } } } };
  pay.handleHook(f); pay.handleHook(f);
  assert.deepEqual(pagos().map((p) => p.importe), [2900, 3900]);
  assert.deepEqual({ ...db.get("SELECT importe, cada FROM subs WHERE id='sub_x'") }, { importe: 3900, cada: 'month' });
  pay.handleHook({ type: 'invoice.paid', created: 1, data: { object: { id: 'in_2', amount_paid: 100, parent: { subscription_details: { metadata: { plan: 'otra-cosa', user_id: uid } } } } } });
  assert.equal(pagos().length, 2, 'lo de otros productos no cuenta');
});
