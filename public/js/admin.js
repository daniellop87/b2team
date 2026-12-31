import { MARCA, number, PRUEBAS, TIPOS } from './catalogo.js';
import { act, api, app, confirmar, euros, h, num, show, shrink, toast } from './comun.js';
import { logo } from './marca.js';

document.title = `Administración · ${MARCA}`;
app.className = 'admin';
// Una respuesta que llega cuando ya se está en otra sección no se usa: pisaría lo que hay en pantalla.
const A = async (u, body, m) => {
  const mio = turno, nunca = () => new Promise(() => {});
  try { const r = await api(`/api/admin${u}`, body, m); return mio === turno ? r : nunca(); } catch (e) { if (mio === turno) throw e; return nunca(); }
};
const me = await api('/api/yo');
const dia = (t) => (t ? new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const hora = (t) => (t ? new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const mega = (b) => (b > 1e9 ? `${(b / 1e9).toLocaleString('es-ES', { maximumFractionDigits: 1 })} GB` : `${Math.round(b / 1e6)} MB`);
const caja = h('section', { class: 'vista-admin', id: 'vista', tabindex: -1 });

let sinGuardar = () => false, aqui = '', turno = 0;
// Avisa antes de perder lo escrito en un formulario. Devuelve cómo decir que ya está guardado, o que hay algo nuevo.
const vigila = (f) => { let sucio = false; const pon = (x) => () => { sucio = x; }; f.addEventListener('input', pon(true)); sinGuardar = () => sucio; return { guardado: pon(false), tocado: pon(true) }; };
const salir = async () => !sinGuardar() || confirmar('¿Salir sin guardar?', 'Perderás los cambios que no has guardado.', 'Salir');

// ---------- piezas ----------
const est = (t, cls = '') => h('span', { class: `estado ${cls}` }, t);
const boton = (t, fn, cls = 'chico') => h('button', { type: 'button', class: `btn ${cls}`, onclick: act(fn) }, t);
const campo = (t, el, nota) => h('label', { class: 'campo' }, t, nota && h('small', {}, nota), el);
const tarjeta = (t, ...k) => h('section', { class: 'tarjeta pila' }, t && h('h2', {}, t), ...k);
const tabla = (cols, filas, vacio = 'Todavía no hay nada.') => (filas.length ? h('div', { class: 'rueda', tabindex: 0, role: 'region', 'aria-label': cols.filter(Boolean).join(', ') }, h('table', {}, h('thead', {}, h('tr', {}, cols.map((c) => h('th', { scope: 'col' }, c)))), h('tbody', {}, filas.map((f) => h('tr', {}, f.map((x, i) => h('td', { 'data-c': cols[i] }, x))))))) : h('p', { class: 'vacio' }, vacio));
const titulo = (t, ...k) => h('div', { class: 'cabeza' }, h('h1', {}, t), h('div', { class: 'fila' }, k));
const elige = (opts, v, props = {}) => h('select', props, opts.map(([k, n]) => h('option', { value: k, selected: String(k) === String(v) }, n)));
const pon = (...k) => caja.replaceChildren(...k.flat(3).filter(Boolean));
const paginas = (r, pag, ir) => r.total > r.por && h('nav', { class: 'fila paginas', 'aria-label': 'Páginas' }, h('button', { class: 'btn chico', disabled: pag === 0, onclick: () => ir(pag - 1) }, 'Anterior'), h('span', {}, `${pag * r.por + 1} a ${Math.min(r.total, (pag + 1) * r.por)} de ${num(r.total)}`), h('button', { class: 'btn chico', disabled: (pag + 1) * r.por >= r.total, onclick: () => ir(pag + 1) }, 'Siguiente'));
// Ventana con un formulario. Si algo falla se queda abierta con lo escrito.
function ventana(t, campos, ok, fn, ancha) {
  const d = h('dialog', { class: `dialogo ${ancha ? 'ancha' : ''}`, onclose: () => d.remove() }), f = h('form', { onsubmit: act(async () => { await fn(f); d.close(); }) }, h('h2', {}, t), campos, h('div', { class: 'fila' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancelar'), h('button', { class: 'btn fuerte' }, ok)));
  d.append(f); document.body.append(d); d.showModal(); return f;
}
const conClave = (t, texto, ok, fn) => ventana(t, [h('p', {}, texto), campo('Tu contraseña', h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' }))], ok, (f) => fn(f.password.value));

// Una sola serie por gráfico: el título dice qué es. La tabla de abajo tiene los mismos datos.
function grafico(t, dias, v, fmt = num) {
  const max = Math.max(...v, 1), total = v.reduce((a, b) => a + b, 0), W = 600, H = 150, paso = W / v.length, ancho = Math.min(24, Math.max(1, paso - 2)), S = (x, p, ...k) => { const e = document.createElementNS('http://www.w3.org/2000/svg', x); for (const [a, b] of Object.entries(p)) e.setAttribute(a, b); e.append(...k); return e; };
  const dice = h('p', { class: 'dice', 'aria-hidden': 'true' }), nada = `Máximo: ${fmt(Math.max(...v, 0))} en un día`;
  const f = (d) => new Date(`${d}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const cols = v.map((x, i) => { const a = Math.max(x > 0 ? 3 : 0, x / max * (H - 6)), r = Math.min(4, a, ancho / 2), x0 = i * paso + (paso - ancho) / 2; return S('path', { d: `M${x0},${H}v${-(a - r)}q0,${-r} ${r},${-r}h${ancho - 2 * r}q${r},0 ${r},${r}v${a - r}z` }); });
  const svg = S('svg', { viewBox: `0 0 ${W} ${H + 1}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, S('line', { x1: 0, x2: W, y1: H + .5, y2: H + .5, class: 'base' }), ...cols);
  const mueve = (i) => { cols.forEach((c, j) => c.classList.toggle('toca', j === i)); dice.textContent = i < 0 ? nada : `${f(dias[i])}: ${fmt(v[i])}`; };
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); mueve(Math.min(v.length - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * v.length)))); });
  svg.addEventListener('pointerleave', () => mueve(-1)); mueve(-1);
  return h('figure', { class: 'grafico tarjeta' }, h('figcaption', {}, h('span', {}, t), h('strong', {}, fmt(total))), svg, h('div', { class: 'ejes', 'aria-hidden': 'true' }, h('span', {}, f(dias[0])), h('span', {}, f(dias.at(-1)))), dice,
    h('details', {}, h('summary', {}, 'Ver en tabla'), tabla(['Día', t], dias.map((d, i) => [f(d), fmt(v[i])]).reverse())));
}
const barras = (filas, fmt = num) => { const max = Math.max(...filas.map((f) => f[1]), 1); return filas.length ? h('ul', { class: 'barras' }, filas.map(([n, v, extra]) => h('li', {}, h('span', {}, n), h('b', {}, fmt(v), extra && h('small', {}, ` ${extra}`)), h('i', { vars: { '--p': v / max } })))) : h('p', { class: 'suave' }, 'Sin datos en este periodo.'); };
const PERIODOS = [[7, '7 días'], [30, '30 días'], [90, '90 días'], [365, 'Un año']];

// ---------- secciones ----------
const V = {
  async resumen(_, dias = 30) {
    const r = await A(`/resumen?dias=${dias}`), t = r.total, cambio = (a, b) => (b ? `${a >= b ? '+' : ''}${Math.round((a - b) / b * 100)} % que en el periodo anterior` : 'Sin datos del periodo anterior');
    const dato = (n, v, nota) => h('div', { class: 'dato' }, h('span', {}, n), h('strong', {}, v), nota && h('small', {}, nota));
    pon(titulo('Resumen', elige(PERIODOS, dias, { 'aria-label': 'Periodo', onchange: (e) => V.resumen(_, Number(e.target.value)) })),
      r.falta.length > 0 && h('div', { class: 'nota' }, h('strong', {}, 'Para vender hace falta:'), h('ul', {}, r.falta.map((x) => h('li', {}, x)))),
      h('div', { class: 'datos' }, dato('Ingresos', euros(t.ingresos), cambio(t.ingresos, t.ingresosAntes)), dato('Ingresos fijos al mes', euros(t.mrr), `${t.subs} suscripciones de pago`), dato('Cuentas nuevas', num(t.altas), cambio(t.altas, t.altasAntes)), dato('Eventos creados', num(t.eventos), `${num(t.cuentas)} cuentas en total`)),
      h('div', { class: 'pendientes fila' }, [['mensajes', 'Mensajes sin contestar'], ['opiniones', 'Opiniones por revisar'], ['avisos', 'Avisos del sistema']].filter(([k]) => r.pendiente[k]).map(([k, n]) => h('a', { class: 'btn chico', href: `#${k === 'avisos' ? 'sistema' : k}` }, `${n}: ${r.pendiente[k]}`))),
      h('div', { class: 'graficos' }, grafico('Ingresos', r.dias, r.ingresos, euros), grafico('Visitas a la web', r.dias, r.visitas), grafico('Cuentas nuevas', r.dias, r.altas), grafico('Participantes', r.dias, r.jugadores)),
      h('div', { class: 'dos' }, tarjeta('De la visita al pago', barras(r.embudo.map(([n, v], i) => [n, v, i && r.embudo[0][1] ? `(${(v / r.embudo[0][1] * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %)` : ''])), h('p', { class: 'suave' }, 'De quienes crearon la cuenta en este periodo. Las visitas cuentan personas por día.')),
        tarjeta('En juego ahora', r.vivas.length ? tabla(['Evento', 'Código', 'Dentro'], r.vivas.map((v) => [h('a', { href: `#eventos/${v.id}` }, v.title), v.code, v.jugadores])) : h('p', { class: 'suave' }, 'No hay ninguna sala abierta.'))));
  },

  async clientes(ficha, pag = 0, q = '', filtro = 'todos') {
    if (ficha) return cliente(ficha);
    const r = await A(`/clientes?pag=${pag}&q=${encodeURIComponent(q)}&filtro=${filtro}`), ir = (p, b = q, f = filtro) => V.clientes(null, p, b, f);
    pon(titulo('Clientes', h('a', { class: 'btn chico', href: `/api/admin/clientes.csv?filtro=${filtro}`, download: true }, 'Descargar lista')),
      h('form', { class: 'busca fila', onsubmit: act(async (e) => ir(0, e.target.q.value)) }, h('input', { name: 'q', type: 'search', value: q, placeholder: 'Nombre o correo', 'aria-label': 'Buscar' }), elige([['todos', 'Todos'], ['pago', 'Han pagado'], ['suscritos', 'Con suscripción'], ['impago', 'Con un cobro fallido'], ['sinevento', 'Sin eventos'], ['suspendidos', 'Suspendidos'], ['equipo', 'Administración']], filtro, { 'aria-label': 'Filtrar', onchange: act(async (e) => ir(0, q, e.target.value)) }), h('button', { class: 'btn' }, 'Buscar')),
      tabla(['Cliente', 'Alta', 'Eventos', 'Pagado', 'Plan', 'Llegó por'], r.lista.map((u) => [h('a', { href: `#clientes/${u.id}` }, h('strong', {}, u.name), h('small', {}, u.email)), dia(u.created), u.eventos, euros(u.pagado), h('span', { class: 'fila' }, planes(u.planes), u.suspendido && est('Suspendida', 'ojo'), u.rol === 'admin' && est('Administración')), u.origen || 'Sin dato']), 'No hay nadie con esa búsqueda.'), paginas(r, pag, act(async (p) => ir(p))));
  },

  async eventos(ficha, pag = 0, q = '', filtro = '') {
    if (ficha) return evento(ficha);
    const r = await A(`/eventos?pag=${pag}&q=${encodeURIComponent(q)}&filtro=${filtro}`), ir = (p, b = q, f = filtro) => V.eventos(null, p, b, f);
    pon(titulo('Eventos'), h('form', { class: 'busca fila', onsubmit: act(async (e) => ir(0, e.target.q.value)) }, h('input', { name: 'q', type: 'search', value: q, placeholder: 'Nombre, código o correo', 'aria-label': 'Buscar' }), elige([['', 'Todos'], ['vivos', 'En juego ahora']], filtro, { 'aria-label': 'Filtrar', onchange: act(async (e) => ir(0, q, e.target.value)) }), h('button', { class: 'btn' }, 'Buscar')),
      tabla(['Evento', 'Tipo', 'Código', 'De', 'Creado', 'Participantes', 'Estado'], r.lista.map((e) => [h('a', { href: `#eventos/${e.id}` }, e.title), TIPOS[e.kind]?.short, e.code, h('a', { href: `#clientes/${e.uid}` }, e.email), dia(e.created), `${e.players} de ${e.capacity}`, fase(e)]), 'No hay ningún evento así.'), paginas(r, pag, act(async (p) => ir(p))));
  },

  async ventas(_, pag = 0) {
    const [r, planesV] = await Promise.all([A(`/ventas?pag=${pag}`), A('/planes')]), n = (k) => r.nombres[k] || k, hueco = h('div');
    pon(titulo('Ventas', h('a', { class: 'btn chico', href: '/api/admin/ventas.csv', download: true }, 'Descargar todo')), !r.paymentsOn && h('p', { class: 'nota' }, 'Los cobros no están activados. Faltan las claves de Stripe en el fichero de ajustes del servidor.'),
      tarjeta('Pagos', tabla(['Fecha', 'Cliente', 'Plan', 'Importe', 'Factura'], r.pagos.map((p) => [dia(p.created), p.user_id ? h('a', { href: `#clientes/${p.user_id}` }, p.email) : 'Cuenta borrada', n(p.plan), h('span', {}, euros(p.importe), p.devuelto > 0 && h('small', {}, `Devuelto: ${euros(p.devuelto)}`)), p.factura ? h('a', { href: p.factura, target: '_blank', rel: 'noopener' }, 'Ver') : ''])), paginas(r, pag, act(async (p) => { if (await salir()) await V.ventas(_, p); })), h('p', { class: 'suave' }, 'Se apuntan solos cuando Stripe confirma el pago. Para devolver dinero, hazlo en Stripe y aquí se verá.')),
      tarjeta('Suscripciones', tabla(['Cliente', 'Plan', 'Importe', 'Estado', ''], r.subs.map((s) => [h('a', { href: `#clientes/${s.user_id}` }, s.email), n(s.plan), s.id.startsWith('manual_') ? 'A mano' : `${euros(s.importe ?? 0)} al ${s.cada === 'year' ? 'año' : 'mes'}`, est(ESTADOS[s.status] || s.status, s.status === 'active' ? 'open' : 'ojo'), !s.id.startsWith('manual_') && r.paymentsOn && (s.fin ? est('Ya cancelada') : boton('Cancelar', () => ventana('¿Cancelar esta suscripción?', [h('p', {}, `No se le cobrará más a ${s.email}.`), campo('Cuándo', elige([['', 'Al final del periodo que ya ha pagado'], ['1', 'Ahora mismo']], '', { name: 'ya' }), 'Ahora mismo no devuelve dinero: eso se hace en Stripe.'), campo('Tu contraseña', h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' }))], 'Sí, cancelar', async (f) => { await A(`/subs/${s.id}/cancelar`, { password: f.password.value, ya: f.ya.value === '1' }); toast('Cancelada.'); }))) || '']))),
      hueco, precios(planesV));
    if (r.paymentsOn) hueco.replaceWith(await cuponera()); // los cupones se piden a Stripe y pueden tardar
  },

  async blog(ficha) {
    if (ficha) return editor(ficha);
    const l = await A('/articulos');
    pon(titulo('Blog', h('a', { class: 'btn fuerte chico', href: '#blog/nuevo' }, 'Escribir un artículo')), tabla(['Artículo', 'Tema', 'Estado', 'Fecha', 'Lecturas', ''], l.map((a) => [h('a', { href: `#blog/${a.id}` }, a.title), a.category, a.status !== 'publicado' ? est('Borrador') : a.published > Date.now() ? est('Programado', 'ojo') : est('Publicado', 'open'), dia(a.published || a.updated), num(a.lecturas), h('a', { href: a.status === 'publicado' && a.published <= Date.now() ? `/blog/${a.slug}` : `/admin/previa/${a.id}`, target: '_blank' }, 'Ver')])));
  },

  async web() {
    const w = await A('/web'), dudas = h('div', { class: 'pila' }), par = ([q, a] = ['', '']) => { const x = h('div', { class: 'duda pila corta' }, h('input', { value: q, maxlength: 200, placeholder: 'Pregunta', 'aria-label': 'Pregunta' }), h('textarea', { rows: 2, maxlength: 1200, placeholder: 'Respuesta', 'aria-label': 'Respuesta' }), h('div', { class: 'fila' }, h('button', { type: 'button', class: 'btn chico', onclick: () => { x.previousSibling?.before(x); ojo.tocado(); } }, 'Subir'), h('button', { type: 'button', class: 'btn chico', onclick: () => { x.remove(); ojo.tocado(); } }, 'Quitar'))); x.querySelector('textarea').value = a; return x; };
    dudas.append(...w.dudas.map(par));
    const t = (k, n, nota, max = 200) => campo(n, h('input', { name: k, value: w[k], maxlength: max }), nota), f = h('form', { class: 'pila', onsubmit: act(async () => {
      const v = Object.fromEntries(new FormData(f)); v.altas = f.altas.checked; v.medida = f.medida.checked; v.dudas = [...dudas.children].map((x) => [x.querySelector('input').value, x.querySelector('textarea').value]);
      await A('/web', v, 'PUT'); ojo.guardado(); toast('Guardado. Ya se ve en la web.');
    }) },
    tarjeta('Portada', t('titular', 'Titular'), campo('Texto de debajo', (() => { const x = h('textarea', { name: 'bajada', rows: 3, maxlength: 400 }); x.value = w.bajada; return x; })()), t('boton', 'Botón principal')),
    tarjeta('Franja de aviso', t('aviso', 'Mensaje', 'Sale arriba en toda la web. Vacío, no sale.'), t('avisoEnlace', 'Enlace', 'Opcional. Por ejemplo /precios')),
    tarjeta('Preguntas de la portada', dudas, h('button', { type: 'button', class: 'btn', onclick: () => { dudas.append(par()); ojo.tocado(); } }, 'Añadir pregunta')),
    tarjeta('Redes sociales', h('p', { class: 'suave' }, 'La dirección completa. Salen en el pie las que rellenes.'), ...['instagram', 'tiktok', 'facebook', 'linkedin', 'whatsapp'].map((k) => t(k, k[0].toUpperCase() + k.slice(1)))),
    tarjeta('Buscadores', t('verificaGoogle', 'Código de Google Search Console', 'Solo el contenido de la etiqueta. Después manda allí la dirección /sitemap.xml'), t('verificaBing', 'Código de Bing Webmaster Tools')),
    tarjeta('Preparación a medida', h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'medida', checked: w.medida }), h('span', {}, 'Ofrecerla en la web', h('small', {}, 'Sale en la portada, en Precios, en Empresas y en la página /a-medida. Las peticiones llegan a Mensajes.'))), campo('Desde, en euros y sin IVA', h('input', { name: 'medidaDesde', type: 'number', min: 0, max: 99999, value: w.medidaDesde, required: true }), 'En la web sale con «+ IVA». Con 0 solo pone «a consultar».')),
    tarjeta('Cuentas nuevas', h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'altas', checked: w.altas }), h('span', {}, 'Se pueden crear cuentas', h('small', {}, 'Si lo quitas, quien ya tiene cuenta sigue entrando.')))), h('div', { class: 'guardar' }, h('button', { class: 'btn fuerte' }, 'Guardar cambios')));
    const ojo = vigila(f);
    pon(titulo('Textos de la web', h('a', { class: 'btn chico', href: '/', target: '_blank' }, 'Ver la web')), f);
  },

  async marketing(ficha) {
    if (ficha) return campana(ficha);
    const r = await A('/marketing'), seg = Object.fromEntries(r.segmentos.map((s) => [s.k, s.n]));
    pon(titulo('Marketing', h('a', { class: 'btn fuerte chico', href: '#marketing/nueva' }, 'Nueva campaña')), !r.correoOn && h('p', { class: 'nota' }, 'Puedes preparar los correos, pero no se mandarán hasta que configures el correo en el servidor.'),
      h('div', { class: 'datos' }, [['Contactos que reciben correos', r.contactos.activo], ['Pendientes de confirmar', r.contactos.pendiente], ['Se dieron de baja', r.contactos.baja]].map(([n, v]) => h('div', { class: 'dato' }, h('span', {}, n), h('strong', {}, num(v || 0))))),
      tarjeta('Campañas', tabla(['Asunto', 'Para', 'Estado', 'Enviados', 'Visitas', ''], r.campanas.map((c) => [h('a', { href: `#marketing/${c.id}` }, c.subject), seg[c.segment], est({ borrador: 'Borrador', programada: `Programada, ${hora(c.enviar)}`, enviando: 'Enviando', enviada: 'Enviada', parada: 'Parada' }[c.status], c.status === 'enviada' ? 'open' : ''), c.total ? h('span', {}, `${c.enviados} de ${c.total}`, c.fallos > 0 && h('small', {}, `${c.fallos} no llegaron`)) : '', num(c.visitas), ['enviando', 'programada'].includes(c.status) ? boton('Parar', async () => { await A(`/campanas/${c.id}/parar`, {}); V.marketing(); }) : boton('Borrar', async () => { if (await confirmar('¿Borrar esta campaña?')) { await A(`/campanas/${c.id}`, null, 'DELETE'); V.marketing(); } })]), 'Aún no has mandado ninguna.')),
      tarjeta('Correos automáticos', h('p', { class: 'suave' }, 'Salvo la bienvenida, solo los recibe quien ha aceptado y confirmado que quiere correos.'), tabla(['Correo', 'Cuándo sale', 'Enviados', 'Visitas', ''], r.autos.map((a) => [h('span', {}, a.nombre, ' ', a.activo ? est('Activo', 'open') : est('Apagado')), a.cuando, num(a.enviados), num(a.visitas), boton('Editar', () => autoEditor(a))]))), await contactos());
  },

  async mensajes(_, pag = 0, filtro = 'nuevo') {
    const r = await A(`/mensajes?pag=${pag}&filtro=${filtro}`), otra = () => V.mensajes(_, pag, filtro), TEMA = { medida: 'A medida', duda: 'Duda', grande: 'Evento grande', ayuda: 'Ayuda', factura: 'Pagos', denuncia: 'Denuncia' };
    pon(titulo('Mensajes', elige([['nuevo', 'Sin contestar'], ['contestado', 'Contestados'], ['cerrado', 'Cerrados'], ['', 'Todos']], filtro, { 'aria-label': 'Filtrar', onchange: act(async (e) => V.mensajes(_, 0, e.target.value)) })),
      r.lista.length ? r.lista.map((m) => h('article', { class: 'tarjeta pila mensaje-soporte' }, h('div', { class: 'fila' }, est(TEMA[m.tipo] || m.tipo, m.tipo === 'denuncia' ? 'ojo' : m.tipo === 'medida' ? 'open' : ''), h('strong', {}, m.name), m.uid ? h('a', { href: `#clientes/${m.uid}` }, m.email) : h('span', {}, m.email), h('span', { class: 'suave' }, hora(m.created))), h('p', { class: 'cuerpo-mensaje' }, m.body), m.respuestas.map((x) => h('blockquote', {}, h('small', {}, `Respuesta de ${x.quien}, ${hora(x.t)}`), h('p', { class: 'cuerpo-mensaje' }, x.texto))),
        h('div', { class: 'fila' }, r.correoOn ? boton('Contestar', () => ventana(`Contestar a ${m.name}`, [campo('Tu respuesta', h('textarea', { name: 't', rows: 8, required: true, maxlength: 10000 }), 'Llegará por correo con su mensaje debajo.')], 'Enviar', async (f) => { await A(`/mensajes/${m.id}/responder`, { texto: f.t.value }); toast('Respuesta en camino.'); await otra(); }, true), 'chico fuerte') : h('a', { class: 'btn chico', href: `mailto:${m.email}` }, 'Contestar desde tu correo'),
          m.status !== 'cerrado' ? boton('Cerrar', async () => { await A(`/mensajes/${m.id}`, { status: 'cerrado' }, 'PATCH'); await otra(); }) : boton('Reabrir', async () => { await A(`/mensajes/${m.id}`, { status: 'nuevo' }, 'PATCH'); await otra(); }), boton('Borrar', async () => { if (await confirmar('¿Borrar este mensaje?')) { await A(`/mensajes/${m.id}`, null, 'DELETE'); await otra(); } })))) : h('p', { class: 'vacio' }, filtro === 'nuevo' ? 'Todo contestado.' : 'No hay mensajes.'), paginas(r, pag, act(async (p) => V.mensajes(_, p, filtro))));
  },

  async opiniones() {
    const l = await A('/opiniones'), pasa = (o, status) => boton({ publicada: 'Publicar', rechazada: 'No publicar', pendiente: 'Retirar de la web' }[status], async () => { await A(`/opiniones/${o.id}`, { status }, 'PATCH'); V.opiniones(); }, status === 'publicada' ? 'chico fuerte' : 'chico');
    pon(titulo('Opiniones'), h('p', { class: 'suave' }, 'Las escriben clientes que ya han terminado un evento. Publica también las que no te gusten tanto: esconder solo las malas puede ser publicidad engañosa.'),
      l.length ? l.map((o) => h('article', { class: 'tarjeta pila' }, h('div', { class: 'fila' }, est({ pendiente: 'Por revisar', publicada: 'Publicada', rechazada: 'No publicada' }[o.status], o.status === 'publicada' ? 'open' : o.status === 'pendiente' ? 'ojo' : ''), h('strong', {}, `${o.nota} de 5`), h('span', {}, `${o.firma}, ${TIPOS[o.kind]?.short}`), h('a', { href: `#clientes/${o.user_id}` }, o.email), h('span', { class: 'suave' }, dia(o.created))), h('p', {}, o.body), h('div', { class: 'fila' }, o.status === 'publicada' ? pasa(o, 'pendiente') : [pasa(o, 'publicada'), o.status === 'pendiente' && pasa(o, 'rechazada')]))) : h('p', { class: 'vacio' }, 'Todavía no hay opiniones. Se piden solas en el panel de cada cliente después de su primer evento.'));
  },

  async visitas(_, dias = 30) {
    const r = await A(`/visitas?dias=${dias}`);
    pon(titulo('Visitas', elige(PERIODOS, dias, { 'aria-label': 'Periodo', onchange: act(async (e) => V.visitas(_, Number(e.target.value))) })),
      h('div', { class: 'dos' }, tarjeta('De dónde vienen', barras(r.origenes.map((x) => [x.origen, x.n]))), tarjeta('Páginas más vistas', barras(r.paginas.map((x) => [x.ruta, x.n])))),
      h('div', { class: 'dos' }, tarjeta('Quién acaba creando cuenta', tabla(['Llegó por', 'Cuentas', 'Han pagado'], r.altas.map((x) => [x.origen, x.n, x.pagan]))), tarjeta('Campañas', barras(r.campanas.map((x) => [x.campana, x.n])))),
      tarjeta('Enlaces para tus anuncios', h('p', {}, 'Usa un enlace distinto en cada sitio y sabrás cuál funciona.'), enlazador()), h('p', { class: 'suave' }, 'Se cuenta sin cookies y sin guardar datos de nadie. Quien pide a su navegador que no le sigan no aparece, así que las cifras reales son algo mayores.'));
  },

  async sistema() {
    const s = await A('/sistema'), u = s.actualizacion, c = s.actualizar, horas = Array.from({ length: 25 }, (_, i) => [i, `${i}:00`]);
    A('/avisos/vistos', {}).catch(() => {});
    const f = h('form', { class: 'pila', onsubmit: act(async () => { await A('/actualizar', { auto: f.auto.checked, desde: f.desde.value, hasta: f.hasta.value }, 'PUT'); toast('Guardado.'); }) }, h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'auto', checked: c.auto }), h('span', {}, 'Actualizar sola', h('small', {}, 'Cuando apruebas cambios en la rama main de GitHub. Hace una copia antes, espera a que nadie esté jugando y, si algo va mal, vuelve a la versión anterior.'))),
      h('div', { class: 'fila' }, 'Entre las', elige(horas.slice(0, 24), c.desde, { name: 'desde', 'aria-label': 'Desde' }), 'y las', elige(horas, c.hasta, { name: 'hasta', 'aria-label': 'Hasta' })), h('div', { class: 'fila' }, h('button', { class: 'btn' }, 'Guardar'), u?.nueva && boton('Actualizar ahora', async () => { await A('/actualizar', { ...c, ya: true }, 'PUT'); toast('Pedido. Empezará en unos minutos, cuando no haya nadie jugando.'); }, 'fuerte'), u && boton('Forzar actualización', async () => { if (!await confirmar('¿Forzar la actualización?', `Se instala lo que haya en main, a cualquier hora y sin esperar.${s.vivas.length ? ` Ahora mismo hay ${s.vivas.length === 1 ? 'una partida' : `${s.vivas.length} partidas`} en marcha: se cortará unos segundos y seguirá donde estaba.` : ' Si alguien está jugando, la partida se corta unos segundos y sigue donde estaba.'}`, 'Sí, forzar')) return; await A('/actualizar', { ...c, forzar: true }, 'PUT'); V.sistema(); })));
    const fila = (n, v) => h('div', { class: 'par-dato' }, h('dt', {}, n), h('dd', {}, v));
    pon(titulo('Sistema'), tarjeta('Actualizaciones', u ? h('div', { class: 'pila corta' }, h('p', {}, h('strong', {}, u.nueva ? 'Hay una versión nueva' : 'Está al día'), `. Última comprobación: ${hora(u.mirado)}.`), s.pedida && h('p', { class: 'nota' }, `${s.pedida.forzar ? 'Actualización forzada, pedida' : 'Actualización pedida'}: ${hora(s.pedida.ya)}. ${s.pedida.forzar ? 'El servidor la mira en menos de cinco minutos. Si hay algo nuevo, tarda un poco en prepararlo.' : 'Empezará cuando no haya nadie jugando.'}`), u.cambios?.length > 0 && h('ul', { class: 'cambios' }, u.cambios.map((x) => h('li', {}, x))), u.error && h('p', { class: 'error' }, u.error), u.hecha && h('p', { class: 'suave' }, `Última actualización: ${hora(u.hecha)}.`)) : h('p', { class: 'nota' }, 'El actualizador todavía no está instalado en el servidor. En PUBLICAR.md está la orden para ponerlo.'), f),
      h('div', { class: 'dos' }, tarjeta('Estado', h('dl', {}, fila('Versión', s.version ? s.version.slice(0, 7) : 'Sin anotar'), fila('En marcha desde', hora(s.desde)), fila('Memoria', mega(s.memoria)), fila('Disco libre', `${mega(s.libre)} de ${mega(s.disco)}`), fila('Base de datos', mega(s.base)), fila('Fotos guardadas', num(s.fotos)), fila('Última copia', s.copia ? hora(s.copia) : 'Ninguna todavía'), fila('Correos en cola', num(s.cola)), fila('Correo', s.correoOn ? 'Funciona' : 'Sin configurar'), fila('Cobros', s.paymentsOn ? 'Activados' : 'Sin configurar'))), segundoPaso()),
      tarjeta('Avisos', tabla(['Cuándo', 'Qué ha pasado'], s.avisos.map((x) => [hora(x.created), h('span', { class: 'mono' }, x.texto)]), 'Ningún fallo apuntado.')), tarjeta('Quién ha hecho qué', tabla(['Cuándo', 'Quién', 'Qué', 'Detalle'], s.registro.map((x) => [hora(x.created), x.quien, x.accion, x.detalle]))));
  },
};
const ESTADOS = { active: 'Activa', trialing: 'En prueba', past_due: 'Cobro fallido', unpaid: 'Impagada', canceled: 'Cancelada', incomplete: 'Sin terminar', incomplete_expired: 'Caducada', paused: 'En pausa' };
const planes = (t) => (t || '').split(',').filter(Boolean).map((k) => est(k[0].toUpperCase() + k.slice(1), 'open'));
const fase = (e) => (e.vivo ? est('En juego', 'open') : e.phase === 'end' ? est('Terminado') : e.phase === 'lobby' ? est('Sin empezar') : est('A medias', 'ojo'));

// ---------- ficha de cliente ----------
async function cliente(id, escrito) {
  const [u, P] = await Promise.all([A(`/clientes/${id}`), A('/planes')]), otra = () => cliente(id, notas.value), notas = h('textarea', { rows: 4, maxlength: 4000, 'aria-label': 'Notas' }); notas.value = escrito ?? u.notas;
  let guardadas = u.notas; sinGuardar = () => notas.value !== guardadas;
  const manual = (k) => u.subs.some((s) => s.id.startsWith('manual_') && s.plan === k && s.status === 'active');
  pon(h('a', { href: '#clientes' }, 'Todos los clientes'), titulo(u.name, u.suspendido && est('Suspendida', 'ojo'), u.rol === 'admin' && est('Administración')),
    h('p', {}, h('a', { href: `mailto:${u.email}` }, u.email), `. Desde el ${dia(u.created)}. Llegó por: ${u.origen || 'sin dato'}. Correos: ${{ activo: 'los recibe', pendiente: 'falta que confirme', baja: 'se dio de baja' }[u.boletin] || 'no los ha pedido'}.`),
    h('div', { class: 'dos' }, tarjeta('Planes', u.subs.length > 0 && tabla(['Plan', 'Estado', 'Importe'], u.subs.map((s) => [P[s.plan]?.name || s.plan, est(ESTADOS[s.status] || s.status, s.status === 'active' ? 'open' : ''), s.id.startsWith('manual_') ? 'A mano' : `${euros(s.importe ?? 0)} al ${s.cada === 'year' ? 'año' : 'mes'}`])),
      h('p', { class: 'suave' }, 'Actívalo a mano si te paga por transferencia o se lo quieres regalar.'), h('div', { class: 'fila' }, Object.entries(P).filter(([, p]) => p.mode === 'subscription').map(([k, p]) => boton(`${manual(k) ? 'Quitar' : 'Activar'} ${p.name}`, async () => { await A(`/clientes/${id}/plan`, { plan: k, activo: !manual(k) }); await otra(); })))),
    tarjeta('Notas internas', notas, h('div', {}, boton('Guardar notas', async () => { await A(`/clientes/${id}`, { notas: notas.value }, 'PATCH'); guardadas = notas.value; toast('Guardado.'); })))),
    tarjeta('Pagos', tabla(['Fecha', 'Plan', 'Importe', 'Factura'], u.pagos.map((p) => [dia(p.created), P[p.plan]?.name || p.plan, h('span', {}, euros(p.importe), p.devuelto > 0 && h('small', {}, `Devuelto: ${euros(p.devuelto)}`)), p.factura ? h('a', { href: p.factura, target: '_blank', rel: 'noopener' }, 'Ver') : '']), 'Aún no ha pagado nada.')),
    tarjeta('Eventos', tabla(['Evento', 'Tipo', 'Código', 'Creado', 'Participantes', 'Estado'], u.lista.map((e) => [h('a', { href: `#eventos/${e.id}` }, e.title), TIPOS[e.kind]?.short, e.code, dia(e.created), `${e.players} de ${e.capacity}`, fase(e)]), 'Aún no ha montado ninguno.')),
    tarjeta('Cuenta', h('div', { class: 'fila' }, boton('Mandar enlace para cambiar la contraseña', async () => { await A(`/clientes/${id}/clave`, {}); toast('Enviado.'); }),
      u.rol !== 'admin' && boton(u.suspendido ? 'Reactivar' : 'Suspender', async () => { if (u.suspendido || await confirmar('¿Suspender esta cuenta?', 'No podrá entrar y sus concursos dejarán de funcionar. Se puede deshacer. La suscripción de Stripe, si tiene, se sigue cobrando hasta que la canceles.', 'Sí, suspender')) { await A(`/clientes/${id}`, { suspendido: !u.suspendido }, 'PATCH'); await otra(); } }),
      u.rol !== 'admin' && boton('Borrar la cuenta', () => conClave('¿Borrar esta cuenta?', 'Se borran sus eventos, fotos y resultados. No se puede recuperar.', 'Sí, borrar', async (password) => { await A(`/clientes/${id}/borrar`, { password }); sinGuardar = () => false; location.hash = '#clientes'; })))));
}
async function evento(id) {
  const e = await A(`/eventos/${id}`), otra = () => evento(id);
  pon(h('a', { href: '#eventos' }, 'Todos los eventos'), titulo(e.title, fase(e)), h('p', {}, `${TIPOS[e.kind]?.name}. Código ${e.code}. ${e.players} participantes, caben ${e.capacity}. Creado el ${dia(e.created)}.`),
    h('div', { class: 'fila' }, !['lobby', 'end'].includes(e.phase) && boton('Terminar ahora', async () => { if (await confirmar('¿Terminar este concurso?', 'Se cierra para todos los que estén jugando.', 'Sí, terminar')) { await A(`/eventos/${id}/terminar`, {}); await otra(); } }),
      e.mio && boton('Entregar a un cliente', () => ventana('Entregar este juego', [h('p', {}, 'Dejamos una copia en la cuenta del cliente. La tuya se queda aquí.'), campo('Correo de su cuenta', h('input', { name: 'email', type: 'email', required: true, maxlength: 200 }), 'Tiene que haberse creado una cuenta, que es gratis.')], 'Entregar', async (f) => { const r = await A(`/eventos/${id}/entregar`, { email: f.email.value }); toast(r.avisado ? 'Entregado. Le hemos avisado por correo.' : 'Entregado. Avísale tú: el correo no está configurado.'); }), 'chico fuerte'),
      boton('Cambiar el aforo', () => ventana('Cambiar el aforo', [campo('Personas', h('input', { name: 'n', type: 'number', min: 0, max: 2000, value: e.capacity, required: true }), 'No puede ser menos de lo que tiene pagado.')], 'Guardar', async (f) => { await A(`/eventos/${id}/aforo`, { aforo: f.n.value }); await otra(); })),
      boton('Borrar', () => conClave('¿Borrar este evento?', 'Se borran sus preguntas, fotos y resultados. No se puede recuperar.', 'Sí, borrar', async (password) => { await A(`/eventos/${id}/borrar`, { password }); location.hash = '#eventos'; }))),
    tarjeta('Pruebas', tabla(['Tipo', 'Texto', 'Opciones', 'Foto'], e.items.map((i) => [PRUEBAS[i.type]?.name, i.text, (i.modo === 'numeros' ? ['Del 1 al 90'] : i.options || i.songs || []).join(', '), i.image ? h('img', { src: `/media/${i.image}`, alt: '', class: 'chica' }) : '']))),
    tarjeta('Lo que han mandado los invitados', tabla(['De', 'Texto', 'Foto', 'Estado'], e.contribs.map((c) => [c.author, c.text, c.media ? h('a', { href: `/media/${c.media}`, target: '_blank' }, h('img', { src: `/media/${c.media}`, alt: '', class: 'chica' })) : '', c.status === 'approved' ? 'En pantalla' : 'Sin aprobar']))), e.nombres.length > 0 && tarjeta('Nombres de participantes', h('p', {}, e.nombres.join(', '))));
}

// ---------- precios y cupones ----------
function precios(P) {
  const f = h('form', { class: 'tarjeta pila', id: 'precios', onsubmit: act(async () => {
    const c = (n) => { const t = (f.elements[n]?.value || '').trim(), v = t ? number(t) : 0; if (v === null) throw new Error('Revisa los precios. Escribe, por ejemplo, 1.250,50'); return Math.round(v * 100); };
    await A('/planes', Object.fromEntries(Object.keys(P).map((k) => [k, { name: f.elements[`${k}-name`].value, price: c(`${k}-price`), anual: c(`${k}-anual`), capacity: f.elements[`${k}-cap`].value, blurb: f.elements[`${k}-blurb`].value, oculto: !f.elements[`${k}-si`].checked }])), 'PUT');
    const n = await A('/planes'), nuevo = precios(n); f.replaceWith(nuevo); toast('Guardado. Ya se ve en la web.');
  }) }, h('h2', {}, 'Planes y precios'), h('p', { class: 'suave' }, 'Precios finales, con impuestos incluidos. Quien ya tiene una suscripción sigue pagando lo que contrató.'),
  Object.entries(P).map(([k, p]) => h('fieldset', { class: 'plan-editor' }, h('legend', {}, p.name), h('div', { class: 'campos' }, campo('Nombre', h('input', { name: `${k}-name`, value: p.name, maxlength: 40, required: true })), campo(p.mode === 'payment' ? 'Precio por evento (€)' : 'Precio al mes (€)', h('input', { name: `${k}-price`, inputmode: 'decimal', value: String(p.price / 100).replace('.', ','), required: true })), p.mode === 'subscription' && campo('Precio al año (€)', h('input', { name: `${k}-anual`, inputmode: 'decimal', value: String(p.anual / 100).replace('.', ',') }), '0 para no ofrecerlo'), campo('Personas', h('input', { name: `${k}-cap`, type: 'number', min: 11, max: 2000, value: p.capacity, required: true }))),
    campo('Descripción corta', h('input', { name: `${k}-blurb`, value: p.blurb, maxlength: 160 })), h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: `${k}-si`, checked: !p.oculto }), h('span', {}, 'A la venta')))), h('div', {}, h('button', { class: 'btn fuerte' }, 'Guardar precios')));
  vigila(f); return f;
}
async function cuponera() {
  let l; try { l = await A('/cupones'); } catch (e) { return tarjeta('Cupones', h('p', { class: 'error' }, e.message)); }
  const otra = async () => c.replaceWith(await cuponera());
  const c = tarjeta('Cupones', h('div', {}, boton('Crear un cupón', () => ventana('Cupón nuevo', [campo('Código', h('input', { name: 'code', required: true, maxlength: 30, pattern: '[A-Za-z0-9]{3,30}', placeholder: 'VERANO20' }), 'Letras y números, sin espacios'), h('div', { class: 'par' }, campo('Descuento', h('input', { name: 'valor', type: 'number', min: 1, required: true })), campo('En', elige([['porciento', '%'], ['importe', 'euros']], 'porciento', { name: 'tipo' }))),
    campo('En las suscripciones, vale para', elige([['once', 'El primer cobro'], ['repeating', 'Varios meses'], ['forever', 'Siempre']], 'once', { name: 'dura' })), campo('Cuántos meses', h('input', { name: 'meses', type: 'number', min: 1, max: 36, value: 3 }), 'Solo si has elegido varios meses'), h('div', { class: 'par' }, campo('Máximo de usos', h('input', { name: 'max', type: 'number', min: 1 }), 'Opcional'), campo('Caduca', h('input', { name: 'caduca', type: 'date' }), 'Opcional'))], 'Crear', async (f) => { await A('/cupones', Object.fromEntries(new FormData(f))); toast('Cupón creado.'); await otra(); }))),
  tabla(['Código', 'Descuento', 'Usos', 'Caduca', ''], l.map((c) => [h('strong', {}, c.code), `${c.porciento ? `${c.porciento} %` : euros(c.importe)}${{ once: ', un cobro', repeating: `, ${c.meses} meses`, forever: ', siempre' }[c.dura]}`, `${c.usos}${c.max ? ` de ${c.max}` : ''}`, c.caduca ? dia(c.caduca) : 'No', boton(c.activo ? 'Desactivar' : 'Activar', async () => { await A(`/cupones/${c.id}`, { activo: !c.activo, code: c.code }); await otra(); })]), 'Todavía no hay cupones. Se escriben en la página de pago.'));
  return c;
}

// ---------- blog ----------
const aLocal = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); };
async function editor(id) {
  let a = id === 'nuevo' ? { title: '', slug: '', excerpt: '', body: '', category: '', cover: '', cover_alt: '', seo_title: '', seo_desc: '', status: 'borrador' } : await A(`/articulos/${id}`), sucio = false;
  const texto = (n, rows, max) => { const x = h('textarea', { name: n, rows, maxlength: max }); x.value = a[n]; return x; }, t = (n, max, p = {}) => h('input', { name: n, value: a[n], maxlength: max, ...p }), portada = h('div', { class: 'subida' }), sube = async (file, max) => (await A('/foto', { photo: await shrink(file, { max }) })).url;
  const fichero = (txt, fn) => h('label', { class: 'btn chico' }, txt, h('input', { type: 'file', accept: 'image/*', class: 'oculto', onchange: act(async (e) => { if (e.target.files[0]) await fn(e.target.files[0]); e.target.value = ''; }) }));
  const pintaPortada = () => portada.replaceChildren(...[a.cover && h('img', { src: a.cover, alt: '' }), fichero(a.cover ? 'Cambiar' : 'Subir imagen', async (f) => { a.cover = await sube(f, 1600); sucio = true; pintaPortada(); }), a.cover && h('button', { type: 'button', class: 'btn chico', onclick: () => { a.cover = ''; sucio = true; pintaPortada(); } }, 'Quitar')].filter(Boolean));
  pintaPortada();
  const cuerpo = texto('body', 24, 100000), mete = (antes, despues = '', ej = '') => () => { const [i, j] = [cuerpo.selectionStart, cuerpo.selectionEnd], s = cuerpo.value.slice(i, j) || ej; cuerpo.setRangeText(antes + s + despues, i, j, 'end'); cuerpo.focus(); sucio = true; }, B = (n, ...x) => h('button', { type: 'button', class: 'btn chico', onclick: mete(...x) }, n);
  const guarda = async (status) => {
    const r = await A('/articulos', { ...a, ...Object.fromEntries(new FormData(f)), cover: a.cover, status, published: f.fecha.value ? new Date(f.fecha.value).getTime() : null });
    a = { ...a, ...r, status }; sucio = false; f.slug.value = r.slug; f.fecha.value = r.published ? aLocal(r.published) : ''; if (id === 'nuevo') { history.replaceState(null, '', `#blog/${r.id}`); id = r.id; }
    acciones(); return r;
  };
  const pie = h('div', { class: 'guardar fila' }), acciones = () => pie.replaceChildren(...[boton(a.status === 'publicado' ? 'Guardar cambios' : 'Publicar', async () => { const r = await guarda('publicado'); toast(r.published > Date.now() ? `Se publicará el ${hora(r.published)}.` : 'Publicado.'); }, 'fuerte'), boton(a.status === 'publicado' ? 'Retirar a borrador' : 'Guardar borrador', async () => { await guarda('borrador'); toast('Guardado como borrador.'); }, ''), a.id && h('a', { class: 'btn', href: `/admin/previa/${a.id}`, target: '_blank' }, 'Vista previa'), a.id && boton('Borrar', async () => { if (await confirmar('¿Borrar este artículo?', 'Si está publicado, desaparece de la web.')) { await A(`/articulos/${a.id}`, null, 'DELETE'); sucio = false; location.hash = '#blog'; } }, '')].filter(Boolean));
  const f = h('form', { class: 'pila', oninput: () => { sucio = true; }, onsubmit: (e) => e.preventDefault() }, campo('Título', t('title', 140, { required: true })), campo('Resumen', texto('excerpt', 2, 300), 'Una frase. Sale en la lista del blog y al compartir.'),
    h('div', { class: 'par' }, campo('Tema', h('input', { name: 'category', value: a.category, maxlength: 40, list: 'temas-blog' })), campo('Fecha', h('input', { name: 'fecha', type: 'datetime-local', value: a.published ? aLocal(a.published) : '' }), 'Vacía es ahora. Futura, se publica sola ese día.')), h('datalist', { id: 'temas-blog' }, ['Bares', 'Bodas', 'Fiestas', 'Empresas'].map((x) => h('option', { value: x }))),
    h('div', { class: 'campo' }, h('strong', {}, 'Imagen de portada'), portada), campo('Qué se ve en la imagen', t('cover_alt', 200), 'Para quien no puede verla y para los buscadores.'),
    h('div', { class: 'campo' }, h('strong', { id: 'cuerpo-t' }, 'Texto'), h('div', { class: 'fila' }, B('Apartado', '\n## ', '\n', 'Título del apartado'), B('Negrita', '**', '**', 'texto'), B('Lista', '\n- ', '\n', 'punto'), B('Enlace', '[', '](https://)', 'texto'), fichero('Foto', async (x) => { const u = await sube(x, 1600); mete(`\n![`, `](${u})\n`, 'qué se ve')(); })), (cuerpo.setAttribute('aria-labelledby', 'cuerpo-t'), cuerpo)),
    h('details', { class: 'tarjeta' }, h('summary', {}, 'Dirección y buscadores'), h('div', { class: 'pila' }, campo('Dirección', t('slug', 80), 'Lo que va detrás de /blog/. Si la cambias, los enlaces antiguos dejan de funcionar.'), campo('Título para Google', t('seo_title', 80), 'Si lo dejas vacío, el del artículo. Mejor menos de 60 letras.'), campo('Descripción para Google', texto('seo_desc', 2, 200), 'Entre 120 y 155 letras.'))), pie);
  acciones(); sinGuardar = () => sucio;
  pon(h('a', { href: '#blog' }, 'Todos los artículos'), titulo(id === 'nuevo' ? 'Artículo nuevo' : 'Editar artículo'), f);
}

// ---------- campañas ----------
async function campana(id) {
  const m = await A('/marketing'), c = id === 'nueva' ? { subject: '', segment: 'todos', body: 'Hola, {nombre}:\n\n\n\n**[Ver más](/)**', status: 'borrador' } : await A(`/campanas/${id}`), fija = c.status !== 'borrador', cuerpo = h('textarea', { name: 'body', rows: 14, maxlength: 50000, required: true, disabled: fija }), marco = h('iframe', { class: 'vista-correo', title: 'Vista previa del correo', sandbox: '' });
  cuerpo.value = c.body; let reloj;
  const ve = async () => { await A('/campanas/vista', { subject: f.subject.value, body: cuerpo.value }); marco.src = `/admin/correo?${Date.now()}`; }, guarda = async () => { const r = await A('/campanas', { id: c.id, subject: f.subject.value, body: cuerpo.value, segment: f.segment.value }); ojo.guardado(); if (!c.id) { c.id = r.id; history.replaceState(null, '', `#marketing/${r.id}`); } return r.id; };
  const quienes = () => m.segmentos.find((s) => s.k === f.segment.value);
  const f = h('form', { class: 'pila', onsubmit: (e) => e.preventDefault(), oninput: () => { clearTimeout(reloj); reloj = setTimeout(() => ve().catch(() => {}), 500); } }, campo('Asunto', h('input', { name: 'subject', value: c.subject, maxlength: 150, required: true, disabled: fija })), campo('Para quién', elige(m.segmentos.map((s) => [s.k, `${s.n} (${s.cuantos})`]), c.segment, { name: 'segment', disabled: fija }), 'Solo cuentan quienes han aceptado recibir correos.'),
    campo('Correo', cuerpo, '{nombre} se cambia por el de cada persona. Un enlace solo y en negrita se convierte en botón. El enlace para darse de baja se añade siempre.'),
    !fija && h('div', { class: 'fila' }, boton('Guardar borrador', async () => { await guarda(); toast('Guardado.'); }, ''), boton('Mandarme una prueba', async () => { await A(`/campanas/${await guarda()}/prueba`, {}); toast(`Enviada a ${me.email}.`); }, ''),
      boton('Programar', async () => { const i = await guarda(); ventana('Programar el envío', [campo('Cuándo', h('input', { name: 'd', type: 'datetime-local', required: true }))], 'Programar', async (x) => { await A(`/campanas/${i}/enviar`, { cuando: new Date(x.d.value).getTime() }); location.hash = '#marketing'; }); }, ''),
      boton('Enviar ahora', async () => { const i = await guarda(), q = quienes(); if (await confirmar(`¿Enviar a ${q.cuantos} ${q.cuantos === 1 ? 'persona' : 'personas'}?`, `Grupo: ${q.n}. Una vez enviado no se puede deshacer.`, 'Sí, enviar')) { await A(`/campanas/${i}/enviar`, {}); toast('Enviando.'); location.hash = '#marketing'; } }, 'fuerte')));
  const ojo = vigila(f);
  pon(h('a', { href: '#marketing' }, 'Marketing'), titulo(id === 'nueva' ? 'Campaña nueva' : 'Campaña'), h('div', { class: 'dos' }, f, marco)); await ve();
}
const autoEditor = (a) => { const t = h('textarea', { name: 'texto', rows: 12 }); t.value = a.texto; ventana(a.nombre, [h('p', { class: 'suave' }, a.cuando), h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'activo', checked: a.activo }), h('span', {}, 'Activo')), campo('Asunto', h('input', { name: 'asunto', value: a.asunto, maxlength: 150 }), 'Vacío vuelve al original.'), campo('Texto', t, 'Puedes usar {nombre} y, en el de después del evento, {evento}. Vacío vuelve al original.')], 'Guardar', async (f) => { await A(`/autos/${a.k}`, { activo: f.activo.checked, asunto: f.asunto.value, texto: t.value }, 'PUT'); toast('Guardado.'); V.marketing(); }, true); };
async function contactos(pag = 0, q = '') {
  const c = h('section', { class: 'tarjeta pila' }), ir = async (p, b) => { const r = await A(`/contactos?pag=${p}&q=${encodeURIComponent(b)}`); c.replaceChildren(...[h('div', { class: 'cabeza' }, h('h2', {}, 'Contactos'), h('a', { class: 'btn chico', href: '/api/admin/contactos.csv', download: true }, 'Descargar')), h('form', { class: 'busca fila', onsubmit: act(async (e) => ir(0, e.target.q.value)) }, h('input', { name: 'q', type: 'search', value: b, placeholder: 'Buscar correo', 'aria-label': 'Buscar correo' }), h('button', { class: 'btn' }, 'Buscar')),
    tabla(['Correo', 'Estado', 'Se apuntó en', 'Desde', ''], r.lista.map((x) => [x.email, est({ activo: 'Recibe', pendiente: 'Sin confirmar', baja: 'De baja' }[x.status], x.status === 'activo' ? 'open' : ''), x.origen, dia(x.created), boton('Borrar', async () => { if (await confirmar(`¿Borrar ${x.email}?`, 'Se borra también su baja, si la pidió: si vuelve a apuntarse, volverá a recibir correos.')) { await A(`/contactos/${x.id}`, null, 'DELETE'); await ir(p, b); } })])), paginas(r, p, act(async (n) => ir(n, b)))].filter(Boolean)); };
  await ir(pag, q); return c;
}
function enlazador() {
  const sal = h('output', { class: 'mono' }), f = h('form', { class: 'pila', onsubmit: act(async () => { await navigator.clipboard.writeText(sal.value); toast('Copiado.'); }), oninput: () => pinta() }, h('div', { class: 'campos' }, campo('Página', elige([['/', 'Portada'], ['/para/bares', 'Bares'], ['/para/bodas', 'Bodas'], ['/para/cumpleanos', 'Cumpleaños'], ['/para/despedidas', 'Despedidas'], ['/para/empresas', 'Empresas'], ['/precios', 'Precios'], ['/blog', 'Blog']], '/', { name: 'p' })), campo('Dónde lo pones', h('input', { name: 's', value: 'instagram', maxlength: 40 })), campo('Campaña', h('input', { name: 'c', placeholder: 'navidad', maxlength: 40 }), 'Opcional')), sal, h('div', {}, h('button', { class: 'btn' }, 'Copiar enlace')));
  const l = (x) => encodeURIComponent(x.trim().toLowerCase().replace(/\s+/g, '-')), pinta = () => { sal.value = `${location.origin}${f.p.value}?utm_source=${l(f.s.value)}${f.c.value.trim() ? `&utm_campaign=${l(f.c.value)}` : ''}`; };
  pinta(); return f;
}
const segundoPaso = () => tarjeta('Segundo paso para entrar', h('p', {}, me.totp ? 'Activado. Al entrar se pide también un código de tu móvil.' : 'Tu cuenta abre los datos de todos los clientes. Con el segundo paso, saber tu contraseña no basta para entrar.'),
  h('div', {}, me.totp ? boton('Quitarlo', () => conClave('¿Quitar el segundo paso?', 'Bastará con la contraseña para entrar.', 'Quitar', async (password) => { await A('/2fa/quitar', { password }); me.totp = false; V.sistema(); }))
    : boton('Activarlo', async () => { const r = await A('/2fa', {}); ventana('Activa el segundo paso', [h('p', {}, 'Abre tu aplicación de códigos (Google Authenticator, Microsoft Authenticator, 1Password…), añade una cuenta escribiendo esta clave y pon aquí el código que salga.'), h('p', { class: 'mono clave-2fa' }, r.clave.match(/.{4}/g).join(' ')), h('p', {}, h('a', { href: r.url }, 'Abrir en este dispositivo')), campo('Código de seis cifras', h('input', { name: 'codigo', inputmode: 'numeric', required: true, maxlength: 7, autocomplete: 'one-time-code' })), campo('Tu contraseña', h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' }))], 'Activar', async (f) => { await A('/2fa/activar', { codigo: f.codigo.value, password: f.password.value }); me.totp = true; toast('Activado.'); V.sistema(); }); }, 'fuerte')), h('p', { class: 'suave' }, 'Si pierdes el móvil, se quita desde el servidor con: npm run admin -- sin2fa tu@correo'));

// ---------- navegación ----------
const MENU = [['resumen', 'Resumen'], ['clientes', 'Clientes'], ['eventos', 'Eventos'], ['ventas', 'Ventas y precios'], ['marketing', 'Marketing'], ['visitas', 'Visitas'], ['blog', 'Blog'], ['web', 'Textos de la web'], ['opiniones', 'Opiniones'], ['mensajes', 'Mensajes'], ['sistema', 'Sistema']];
const menu = h('nav', { class: 'menu-admin', 'aria-label': 'Administración' }, MENU.map(([k, n]) => h('a', { href: `#${k}` }, n)), h('a', { href: '/conexiones' }, 'API y agentes'));
async function ir() {
  if (location.hash === aqui && turno) return;
  if (sinGuardar()) { const va = location.hash; history.replaceState(null, '', aqui); if (!(await salir())) return; sinGuardar = () => false; history.pushState(null, '', va); }
  sinGuardar = () => false; aqui = location.hash; const mio = ++turno;
  const [k, id] = location.hash.slice(1).split('/'), v = Object.hasOwn(V, k) ? k : 'resumen';
  for (const a of menu.children) { if (a.hash === `#${v}`) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'center' }); } else a.removeAttribute('aria-current'); }
  try { await V[v](id); } catch (e) { if (mio === turno) pon(h('p', { class: 'vacio' }, e.message)); }
  scrollTo(0, 0);
}
addEventListener('hashchange', ir);
addEventListener('beforeunload', (e) => { if (sinGuardar()) e.preventDefault(); });
show(h('header', { class: 'cabecera' }, logo('/'), h('div', { class: 'fila' }, h('a', { href: '/panel' }, 'Mis eventos'), h('button', { class: 'btn chico', onclick: act(async () => { await api('/api/salir', {}); location.href = '/'; }) }, 'Salir'))), h('div', { class: 'cuerpo-admin' }, menu, caja));
ir();
