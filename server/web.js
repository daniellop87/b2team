// La web pública: portada, páginas por tipo de cliente, precios, blog y contacto. Se genera aquí para que la lean los buscadores.
import fs from 'node:fs';
import path from 'node:path';
import { all, get, id, run, tx } from './db.js';
import { guarda, lee, web } from './ajustes.js';
import { CASOS } from './casos.js';
import { esc, titular } from './legal.js';
import { indice, md, minutos } from './md.js';
import { comprimido, vestida } from './estaticos.js';
import { ACTIVE, enVenta, FREE_CAPACITY, PLANS } from './plans.js';
import { MARCA, PRUEBAS, TIPOS } from '../public/js/catalogo.js';

const ROOT = path.resolve(import.meta.dirname, '..'), PUBLIC = path.join(ROOT, 'public');
export const euros = (c) => `${(c / 100).toLocaleString('es-ES', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`;
const fecha = (t) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
const ENTRAR = '/entrar?nueva&amp;volver=/panel', TIPO_DE = Object.fromEntries(Object.entries(CASOS).map(([k, c]) => [c.kind, k]));

// ---------- piezas ----------
const escena = (nombre, kind, alt = '') => `<div class="visor" data-escena="${nombre}" data-tipo="${kind}"${alt ? ` role="img" aria-label="${esc(alt)}"` : ' aria-hidden="true"'}></div>`;
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>`;
const dudasHtml = (l) => l.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
const dudasLd = (l) => jsonld({ '@type': 'FAQPage', mainEntity: l.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const migas = (base, l) => jsonld({ '@type': 'BreadcrumbList', itemListElement: l.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: base + u })) });
const REDES = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', linkedin: 'LinkedIn', whatsapp: 'WhatsApp' };
const redes = (w) => Object.entries(REDES).filter(([k]) => /^https:\/\//.test(w[k])).map(([k, n]) => [w[k], n]);

function cabecera(actual) {
  const l = (u, t) => `<a href="${u}"${u === actual ? ' aria-current="page"' : ''}>${t}</a>`;
  return `<header class="cab"><div class="ancho">
<a class="logo" href="/" aria-label="${MARCA}, inicio" data-logo></a>
<nav class="menu" id="menu" aria-label="Principal"><details class="desplega"><summary>Para quién</summary><div>${Object.entries(CASOS).map(([k, c]) => l(`/para/${k}`, c.nav)).join('')}</div></details>${l('/#juegos', 'Juegos')}${l('/precios', 'Precios')}${l('/blog', 'Blog')}${l('/contacto', 'Contacto')}</nav>
<div class="entrada"><a href="/panel">Entrar</a><a class="btn fuerte" href="${ENTRAR}">Probar gratis</a><button type="button" class="hamburguesa" aria-expanded="false" aria-controls="menu">Menú</button></div>
</div></header>`;
}
const boletin = (de) => `<form class="boletin" data-boletin="${de}"><label for="b-${de}">Ideas para tus eventos en tu correo, de vez en cuando</label><div><input id="b-${de}" name="email" type="email" required autocomplete="email" placeholder="tu@correo.es"><button class="btn">Apuntarme</button></div><input class="miel" name="web" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="letrita">Te pediremos que lo confirmes. Te das de baja con un clic. <a href="/legal/privacidad">Privacidad</a>.</p><p class="dicho" role="status"></p></form>`;
// ---------- preparación a medida: se pide aquí, se presupuesta por correo y se entrega desde el panel ----------
const importeMedida = () => (web().medidaDesde ? `Desde ${euros(web().medidaDesde * 100)} + IVA` : 'Precio a consultar');
const medida = () => (web().medida ? `<section class="medida ancho"><div><div><h2>¿Lo quieres hecho y hablando de vuestra empresa?</h2><p>Preparamos el juego con vuestra historia, vuestros productos y vuestra gente. Tú solo tienes que darle a empezar.</p></div><div><p class="importe">${importeMedida()}</p><p>Presupuesto a consultar, aparte de la suscripción.</p><a class="btn fuerte" href="/a-medida">Ver la preparación a medida</a></div></div></section>` : '');
const EJEMPLOS = [['¿Cuál es el río más largo de España?', '¿Qué producto nuestro nació de un error?'], ['Ordena estos planetas por tamaño', 'Ordena nuestras oficinas, de la primera a la última'], ['Mímica de películas', 'Mímica de situaciones que solo pasan en vuestra oficina'], ['Bingo de números', 'Bingo con vuestros productos, nombres y frases de siempre']];
// Sofarra, la aplicación hermana para casa. Solo se recomienda si tiene dirección, y nunca dentro de las aplicaciones.
export const SOFARRA = (() => { try { const u = new URL(process.env.SOFARRA_URL || ''); if (u.protocol !== 'https:') return null; u.search = '?de=hazpina&utm_source=hazpina&utm_medium=web'; return u.href; } catch { return null; } })();
const sofarra = () => (SOFARRA ? `<section class="sofarra ancho"><div><h2>¿Y en casa, con los de siempre?</h2><p>Para eso hicimos Sofarra: más de cien minijuegos en la tele del salón, hasta diez personas y el móvil como mando. No hay nada que preparar, y cambia con cada época del año.</p><p><a class="btn fuerte" href="${esc(SOFARRA)}" rel="noopener">Jugar a Sofarra</a></p></div></section>` : '');
const pie = (w) => `<footer class="piesitio"><div class="ancho">
<div class="marca"><a class="logo" href="/" aria-label="${MARCA}, inicio" data-logo></a><p>Concursos en directo para bares, celebraciones y empresas.</p>${boletin('pie')}</div>
<nav aria-label="Para quién"><h2>Para quién</h2>${Object.entries(CASOS).map(([k, c]) => `<a href="/para/${k}">${c.nav}</a>`).join('')}</nav>
<nav aria-label="${MARCA}"><h2>${MARCA}</h2><a href="/precios">Precios</a>${web().medida ? '<a href="/a-medida">Preparación a medida</a>' : ''}<a href="/blog">Blog</a><a href="/contacto">Contacto</a><a href="/desarrolladores">API y agentes de IA</a><a href="/panel">Mi cuenta</a>${SOFARRA ? `<a href="${esc(SOFARRA)}" rel="noopener">Sofarra, para jugar en casa</a>` : ''}${redes(w).map(([u, n]) => `<a href="${esc(u)}" rel="noopener">${n}</a>`).join('')}</nav>
<nav aria-label="Textos legales"><h2>Legal</h2><a href="/legal/aviso">Aviso legal</a><a href="/legal/privacidad">Privacidad</a><a href="/legal/cookies">Cookies</a><a href="/legal/condiciones">Condiciones</a><a href="/legal/denunciar">Denunciar contenido</a></nav>
</div></footer>`;

export function hoja(base, { ruta, title, desc, cuerpo, ld = '', imagen = '/og.png', actual = ruta, indexar = true, tipo = 'website', clase = '' }) {
  const w = web(), url = base + ruta;
  return vestida(PUBLIC, `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${indexar ? `<link rel="canonical" href="${esc(url)}">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#f6c90e"><meta property="og:type" content="${tipo}"><meta property="og:site_name" content="${MARCA}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(base + imagen)}"><meta property="og:url" content="${esc(url)}"><meta property="og:locale" content="es_ES"><meta name="twitter:card" content="summary_large_image">
${w.verificaGoogle ? `<meta name="google-site-verification" content="${esc(w.verificaGoogle)}">` : ''}${w.verificaBing ? `<meta name="msvalidate.01" content="${esc(w.verificaBing)}">` : ''}
<link rel="icon" href="/icono.svg" type="image/svg+xml"><link rel="manifest" href="/app.webmanifest"><link rel="apple-touch-icon" href="/iconos/180.png"><link rel="alternate" type="application/rss+xml" title="Blog de ${MARCA}" href="/blog/rss.xml">
<script src="/js/arranque.js"></script><link rel="stylesheet" href="/css/base.css"><link rel="stylesheet" href="/css/juego.css"><link rel="stylesheet" href="/css/sitio.css"><script type="module" src="/js/sitio.js"></script>${ld}</head>
<body class="sitio ${clase}"><a class="salta" href="#contenido">Ir al contenido</a>${w.aviso ? `<p class="franja">${/^(https:\/\/|\/(?!\/))/.test(w.avisoEnlace) ? `<a href="${esc(w.avisoEnlace)}">${esc(w.aviso)}</a>` : esc(w.aviso)}</p>` : ''}
${cabecera(actual)}<main id="contenido">${cuerpo}</main>${pie(w)}</body></html>`);
}

// ---------- precios ----------
const PARA = { fiesta: 'Para una fiesta', banquete: 'Para bodas y actos', local: 'Para bares y pubs', empresa: 'Para equipos' };
const TRAE = {
  payment: (p) => [`Hasta ${p.capacity} personas en tu evento`, 'Todos los juegos y todos los diseños', 'Fotos y anécdotas de los invitados', 'Un solo pago, sin suscripción'],
  subscription: (p) => [`Hasta ${p.capacity} personas cada vez`, p.kinds[0] === 'bar' ? 'Todas las noches que quieras' : 'Todas las sesiones que quieras', 'Tu logotipo y tu color', 'Sin permanencia'],
};
function tarjeta([k, p], destacado) {
  return `<article class="plan${destacado ? ' destacado' : ''}"><p class="para">${PARA[k] || ''}</p><h3>${esc(p.name)}</h3><p class="importe">${euros(p.price)} <small>${p.mode === 'payment' ? 'por evento' : 'al mes'}</small></p>${p.anual ? `<p class="anual">o ${euros(p.anual)} al año${p.anual < p.price * 12 ? `, ${euros(p.price * 12 - p.anual)} menos` : ''}</p>` : ''}
<ul>${TRAE[p.mode](p).map((t) => `<li>${t}</li>`).join('')}</ul><a class="btn fuerte" href="/entrar?nueva&amp;plan=${k}&amp;volver=/panel">${p.mode === 'payment' ? 'Preparar mi evento' : `Contratar ${esc(p.name)}`}</a></article>`;
}
const garantias = `<ul class="garantias"><li><strong>Pruébalo antes.</strong> Gratis con hasta ${FREE_CAPACITY} personas, sin tarjeta.</li><li><strong>Pago seguro.</strong> Con tarjeta a través de Stripe. Nosotros no vemos tus datos.</li><li><strong>Sin letra pequeña.</strong> Los precios de los planes llevan los impuestos incluidos.</li><li><strong>Si fallamos, devolvemos.</strong> Si un fallo nuestro impide un evento pagado, recuperas lo que pagaste por él.</li></ul>`;
const precios = (dest) => { const v = Object.entries(enVenta()); return `<div class="planes">${v.map((x) => tarjeta(x, x[0] === dest)).join('')}</div>`; };
const calculadora = () => {
  const p = PLANS.local;
  return p.oculto ? '' : `<section class="cuentas" aria-labelledby="cuentas"><div class="ancho"><div><h2 id="cuentas">¿Cuántas consumiciones lo pagan?</h2><p>Pon tus números. El plan ${esc(p.name)} cuesta ${euros(p.price)} al mes, hagas las noches que hagas.</p></div>
<form id="calculadora" data-precio="${p.price}"><label>Noches al mes <output name="vn">4</output><input type="range" name="noches" min="1" max="12" value="4"></label><label>Lo que te queda limpio por consumición <output name="vm">1,50 €</output><input type="range" name="margen" min="50" max="500" step="10" value="150"></label><p class="resulta" role="status"></p></form></div></section>`;
};

// ---------- opiniones: solo las de clientes con cuenta, revisadas en el panel ----------
const opiniones = (kind) => {
  const l = all(`SELECT * FROM opiniones WHERE status='publicada' ${kind ? 'AND kind=?' : ''} ORDER BY created DESC LIMIT 6`, ...(kind ? [kind] : []));
  return l.length ? `<section class="opiniones ancho"><h2>Lo que cuentan quienes ya lo han usado</h2><div>${l.map((o) => `<figure><blockquote><p>${esc(o.body)}</p></blockquote><figcaption><span role="img" aria-label="${o.nota} de 5">${'◆'.repeat(o.nota)}<i>${'◆'.repeat(5 - o.nota)}</i></span> ${esc(o.firma)}, ${esc((TIPOS[o.kind]?.short || '').toLowerCase())}</figcaption></figure>`).join('')}</div></section>` : '';
};

// ---------- blog ----------
const VIVO = "status='publicado' AND published<=?";
const publicados = (extra = '', ...a) => all(`SELECT * FROM articulos WHERE ${VIVO} ${extra} ORDER BY published DESC, title`, Date.now(), ...a);
const ficha = (a) => `<article class="entrada-blog"><a href="/blog/${a.slug}">${a.cover ? `<img src="${esc(a.cover)}" alt="" loading="lazy" width="960" height="540">` : ''}<p class="tema">${esc(a.category)}</p><h3>${esc(a.title)}</h3><p>${esc(a.excerpt)}</p></a></article>`;
const relacionados = (cat, menos = '') => [...publicados('AND category=? AND slug<>?', cat, menos), ...publicados('AND category<>? AND slug<>?', cat, menos)].slice(0, 3);
const delBlog = (l, t = 'Para preparar bien la noche') => (l.length ? `<section class="ancho"><h2>${t}</h2><div class="articulos">${l.map(ficha).join('')}</div></section>` : '');
const cierre = (t = 'Móntalo hoy y pruébalo esta noche', kind = '') => `<section class="cierre"><div class="ancho"><h2>${t}</h2><p>Crear la cuenta es gratis. Solo pagas si vais a ser más de ${FREE_CAPACITY}.</p><a class="btn fuerte grande" href="/entrar?nueva${kind ? `&amp;tipo=${kind}` : ''}&amp;volver=/panel">${esc(web().boton)}</a><div class="cuadrilla" data-cuadrilla aria-hidden="true"></div></div></section>`;

// ---------- páginas ----------
const demo = (kind, tabs) => `<div class="demo" id="demo" data-tipo="${kind}" aria-label="Demostración: contesta en el móvil">${tabs ? '<div class="tipos" id="tipos" role="group" aria-label="Tipo de evento"></div>' : ''}<div class="escenario"><div id="tele" class="visor"></div><div class="telefono"><div id="movil" class="movil"></div></div></div><p class="prueba" id="prueba" role="status">Pruébalo: contesta en el móvil</p></div>`;

const PAGINAS = {
  '/': (base) => {
    const w = web(), min = Object.values(enVenta()).filter((p) => p.mode === 'payment').sort((a, b) => a.price - b.price)[0];
    return hoja(base, { ruta: '/', title: `${MARCA}: concursos en directo para bares, bodas y empresas`, desc: 'Monta un quiz en la tele de tu bar, tu boda o tu oficina. La gente juega con su móvil, sin instalar nada. Gratis hasta 10 personas.',
      ld: jsonld({ '@type': 'Organization', name: MARCA, url: `${base}/`, logo: `${base}/iconos/512.png`, sameAs: redes(w).map(([u]) => u) }) + jsonld({ '@type': 'WebSite', name: MARCA, url: `${base}/`, inLanguage: 'es' }) + dudasLd(w.dudas),
      cuerpo: `<section class="hero"><div class="ancho"><div class="dice"><h1>${esc(w.titular)}</h1><p class="bajada">${esc(w.bajada)}</p>
<div class="acciones"><a class="btn fuerte grande" id="montar" href="${ENTRAR}">${esc(w.boton)}</a><a class="btn grande" href="#precios">Ver precios</a></div><p class="letrita">Gratis hasta ${FREE_CAPACITY} personas. Sin tarjeta.</p>
<form id="unirse"><label for="codigo">¿Vienes a jugar?</label><input id="codigo" class="codigo" name="codigo" maxlength="5" placeholder="CÓDIGO" autocomplete="off" autocapitalize="characters" spellcheck="false" required><button class="btn">Entrar</button><p id="fallo" class="error" role="alert"></p></form></div>${demo('bar', true)}</div></section>
<section class="ancho"><h2>Elige tu fiesta y empieza con las preguntas ya escritas</h2><ul class="casos">${Object.entries(CASOS).map(([k, c]) => `<li><a href="/para/${k}">${escena('lobby', c.kind)}<strong>${c.nav}</strong><span>${c.ficha}</span></a></li>`).join('')}</ul></section>
<section class="noche"><div class="ancho"><h2>Así va una noche</h2><ol class="pasos">
<li>${escena('lobby', 'bar', 'Pantalla de espera con el código QR y los nombres de quien va entrando')}<div><p class="hora">21:30</p><h3>Enciendes la tele y sale el QR</h3><p>Abres una página web en el ordenador de la tele. La gente apunta con la cámara, pone su nombre, elige su piña y ya está dentro.</p></div></li>
<li>${escena('resultado', 'bar', 'Resultado de una pregunta con los votos de la sala')}<div><p class="hora">21:45</p><h3>Empieza el pique</h3><p>La pregunta sale en grande y todos contestan a la vez. Lo llevas desde tu móvil, o pones el modo automático y sigues a lo tuyo.</p></div></li>
<li>${escena('podio', 'bar', 'Podio final con los tres primeros')}<div><p class="hora">22:40</p><h3>Podio, premio y otra ronda</h3><p>Los ganadores salen en grande. Al día siguiente duplicas el evento, cambias las preguntas y tienes lista la próxima.</p></div></li></ol></div></section>
<section class="juegos" id="juegos"><div class="ancho"><div><h2>Once juegos para que no sea siempre lo mismo</h2><div class="elige" role="group" aria-label="Juegos">${Object.entries(PRUEBAS).map(([k, p], i) => `<button type="button" data-juego="${k}" aria-pressed="${i === 0}"><strong>${p.name}</strong><span>${p.desc}</span></button>`).join('')}</div></div><div class="ve"><div class="visor" id="juego" role="img" aria-label="Ejemplo del juego elegido"></div></div></div></section>
${calculadora()}
<section class="invitados ancho"><div><h2>En las celebraciones, el concurso lo escriben los invitados</h2><p>Mandas un enlace por WhatsApp y cada invitado contesta a lo que le pides: una foto de pequeño, cómo conoció a la pareja. Con un toque lo conviertes en preguntas. Tú eliges qué sale, y al terminar te descargas todas las fotos juntas.</p><p><a class="btn" href="/para/bodas">Ver cómo queda en una boda</a></p></div>${escena('respuestas', 'boda', 'Respuestas de los invitados en pantalla')}</section>
${opiniones()}
<section class="ancho" id="precios"><h2>Paga por tu evento o por todo el mes</h2><p class="entradilla">Si es una fiesta suelta, desde ${min ? euros(min.price) : 'un solo pago'} y sin suscripción. Si lo haces cada semana, sale mejor el plan mensual.</p>${precios('local')}${garantias}</section>
${medida()}${sofarra()}
<section class="dudas ancho"><h2>Lo que suele preguntar la gente</h2><div>${dudasHtml(w.dudas)}<p>¿Te queda otra duda? <a href="/contacto">Escríbenos</a>.</p></div></section>
${delBlog(publicados().slice(0, 3))}${cierre()}` });
  },
  '/precios': (base) => {
    const d = [['¿Qué incluye la versión gratis?', `Todos los juegos, todos los diseños y los eventos que quieras, con hasta ${FREE_CAPACITY} personas en cada uno. No pide tarjeta.`], ['¿Cuándo se paga un evento suelto?', 'Lo preparas gratis con calma y pagas cuando sepas que vais a ser más. El aforo sube en cuanto se confirma el pago.'], ['¿Puedo pasar de un plan de evento a otro mayor?', 'Sí. Compras el plan mayor para ese mismo evento. Se cobra completo, así que si dudas espera a saber cuántos vais a ser.'],
      ['¿Hay permanencia?', 'No. Las suscripciones se cancelan desde el panel y siguen activas hasta el final del periodo pagado.'], ['¿Tengo derecho a cambiar de idea?', 'Si compras como particular, tienes 14 días para arrepentirte mientras no hayas celebrado un evento con el aforo ampliado.'], ['Tengo un cupón, ¿dónde lo pongo?', 'En la página de pago, en «Añadir código promocional».']];
    return hoja(base, { ruta: '/precios', title: `Precios de ${MARCA}`, desc: `Gratis hasta ${FREE_CAPACITY} personas. Un solo pago para fiestas y bodas, o un plan mensual para bares y empresas. Impuestos incluidos y sin permanencia.`,
      ld: dudasLd(d) + migas(base, [['Inicio', '/'], ['Precios', '/precios']]) + jsonld({ '@type': 'SoftwareApplication', name: MARCA, applicationCategory: 'EntertainmentApplication', operatingSystem: 'Web', offers: Object.values(enVenta()).map((p) => ({ '@type': 'Offer', name: p.name, price: (p.price / 100).toFixed(2), priceCurrency: 'EUR' })) }),
      cuerpo: `<section class="ancho tope"><h1>Empieza gratis. Paga cuando seáis más de ${FREE_CAPACITY}</h1><p class="entradilla">Todos los planes llevan los mismos juegos y diseños. Lo que cambia es cuánta gente cabe y cada cuánto lo usas.</p>${precios('local')}${garantias}</section>${medida()}${calculadora()}<section class="dudas ancho"><h2>Sobre los pagos</h2><div>${dudasHtml(d)}</div></section>${cierre('Prepáralo gratis y decide después')}` });
  },
  '/a-medida': (base) => {
    const d = [['¿Cuánto cuesta?', `${web().medidaDesde ? `Parte de ${euros(web().medidaDesde * 100)} más IVA. El` : 'El'} precio final depende de cuántas pruebas queráis, del material que haya que preparar y de la fecha. Te lo damos cerrado antes de empezar.`], ['¿Incluye la suscripción?', `No, va aparte. Para jugar con más de ${FREE_CAPACITY} personas hace falta un plan: por evento, si es algo puntual, o mensual, si vais a repetir.`],
      ['¿Qué tenemos que enviaros?', 'Lo que tengáis a mano: la web, una presentación, fotos, fechas señaladas, nombres de equipos o anécdotas. Nosotros lo convertimos en juego.'], ['¿Podemos cambiar algo después?', 'Sí. El juego se queda en vuestra cuenta y podéis editarlo, duplicarlo y volver a usarlo.'], ['¿Qué hacéis con lo que os enviemos?', 'Lo usamos solo para preparar vuestro juego.']];
    return hoja(base, { ruta: '/a-medida', title: `Juegos a medida para empresas · ${MARCA}`, desc: `Preparamos el concurso con la historia, los productos y la gente de tu empresa. ${importeMedida()}, con presupuesto a consultar.`, ld: dudasLd(d) + migas(base, [['Inicio', '/'], ['Preparación a medida', '/a-medida']]),
      cuerpo: `<section class="hero"><div class="ancho"><div class="dice"><h1>Un juego que solo entiende tu empresa</h1><p class="bajada">Nos cuentas quiénes sois y lo preparamos entero: preguntas sobre vuestra historia, retos con vuestras situaciones y vuestra imagen en la pantalla.</p><div class="acciones"><a class="btn fuerte grande" href="#pedir">Pedir presupuesto</a></div><p class="letrita">${importeMedida()}${web().medidaDesde ? ', a consultar' : ''}. Aparte de la suscripción.</p></div>${escena('bingoempresa', 'empresa', 'Bingo con las frases de una oficina')}</div></section>
<section class="ancho antes"><h2>Lo mismo, pero vuestro</h2><p class="entradilla">Unos ejemplos de cómo cambia una prueba cuando habla de vosotros.</p><table><thead><tr><th scope="col">Para cualquiera</th><th scope="col">Para vuestra empresa</th></tr></thead><tbody>${EJEMPLOS.map(([x, y]) => `<tr><td>${x}</td><td>${y}</td></tr>`).join('')}</tbody></table></section>
<section class="ancho"><h2>Cómo lo hacemos</h2><ol class="tramos"><li><h3>Nos lo cuentas</h3><p>Rellenas el formulario con la ocasión, la fecha y lo que quieres conseguir: dar la bienvenida, celebrar, formar o que la gente se conozca.</p></li><li><h3>Te mandamos la propuesta</h3><p>Por correo, con lo que incluye, el precio cerrado y la fecha de entrega. Si no te encaja, no pagas nada.</p></li><li><h3>Lo recibes listo para jugar</h3><p>Aparece en tu cuenta, con vuestro logotipo y vuestros equipos. Lo revisas, cambias lo que quieras y le das a empezar.</p></li></ol></section>
<section class="ancho contacto" id="pedir"><div><h2>Pide tu presupuesto</h2><p class="entradilla">Con un par de frases nos vale para empezar. Te contestamos por correo.</p></div>
<form id="contacto" class="caja"><input type="hidden" name="tipo" value="medida"><label class="campo">Empresa<input name="empresa" required maxlength="120" autocomplete="organization"></label><label class="campo">Tu nombre<input name="name" required maxlength="80" autocomplete="name"></label><label class="campo">Tu correo<input name="email" type="email" required maxlength="200" autocomplete="email"></label><label class="campo">Teléfono, si prefieres que te llamemos<input name="telefono" type="tel" maxlength="40" autocomplete="tel"></label><label class="campo">¿Para cuándo?<input name="cuando" maxlength="120" placeholder="La convención de marzo, sin fecha…"></label><label class="campo">¿Cuánta gente jugará?<select name="gente"><option>Hasta 25</option><option>De 25 a 100</option><option>De 100 a 200</option><option>Más de 200</option><option>Todavía no lo sé</option></select></label><label class="campo">Cuéntanos qué hace la empresa y qué queréis conseguir<textarea name="body" required minlength="5" rows="6" maxlength="4000"></textarea></label><input class="miel" name="web" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn fuerte">Pedir presupuesto</button><p class="letrita">Usamos estos datos solo para contestarte y preparar tu propuesta. <a href="/legal/privacidad">Privacidad</a>.</p><p class="dicho" role="status"></p></form></section>
<section class="dudas ancho"><h2>Antes de pedirlo</h2><div>${dudasHtml(d)}</div></section>${cierre('¿Prefieres montarlo tú? También puedes', 'empresa')}` });
  },
  '/contacto': (base) => hoja(base, { ruta: '/contacto', title: `Contacto · ${MARCA}`, desc: 'Escríbenos si tienes una duda, un evento grande o algo no funciona.', ld: migas(base, [['Inicio', '/'], ['Contacto', '/contacto']]),
    cuerpo: `<section class="ancho tope contacto"><div><h1>¿En qué te ayudamos?</h1><p class="entradilla">Dudas, eventos grandes, facturas o algo que no va. Te contestamos por correo.</p>${titular.correo ? `<p>También puedes escribir a <a href="mailto:${esc(titular.correo)}">${esc(titular.correo)}</a>.</p>` : ''}</div>
<form id="contacto" class="caja"><label class="campo">Tu nombre<input name="name" required maxlength="80" autocomplete="name"></label><label class="campo">Tu correo<input name="email" type="email" required maxlength="200" autocomplete="email"></label><label class="campo">¿Sobre qué es?<select name="tipo"><option value="duda">Una duda antes de contratar</option>${web().medida ? '<option value="medida">Juegos preparados para mi empresa</option>' : ''}<option value="grande">Un evento grande o varios locales</option><option value="ayuda">Ayuda con mi cuenta o mi evento</option><option value="factura">Pagos y facturas</option><option value="denuncia">Denunciar un contenido</option></select></label><label class="campo">Mensaje<textarea name="body" required rows="6" maxlength="4000"></textarea></label><input class="miel" name="web" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn fuerte">Enviar</button><p class="letrita">Usamos estos datos solo para contestarte. <a href="/legal/privacidad">Privacidad</a>.</p><p class="dicho" role="status"></p></form></section>` }),
  '/blog': (base) => {
    const l = publicados(), temas = [...new Set(l.map((a) => a.category).filter(Boolean))];
    return hoja(base, { ruta: '/blog', title: `Blog de ${MARCA}: ideas para quiz, bingos y fiestas`, desc: 'Guías para montar una noche de quiz en tu bar, juegos para bodas y cumpleaños y dinámicas de equipo, con preguntas listas para usar.', ld: migas(base, [['Inicio', '/'], ['Blog', '/blog']]),
      cuerpo: `<section class="ancho tope"><h1>Ideas para que la gente juegue</h1><p class="entradilla">Guías con pasos, tiempos y preguntas que puedes usar tal cual.</p>${temas.length > 1 ? `<div class="filtro" role="group" aria-label="Filtrar por tema"><button type="button" aria-pressed="true" data-tema="">Todo</button>${temas.map((t) => `<button type="button" aria-pressed="false" data-tema="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}<div class="articulos" id="fichas">${l.map((a) => ficha(a).replace('<article', `<article data-tema="${esc(a.category)}"`)).join('') || '<p>Todavía no hay artículos.</p>'}</div></section>${cierre()}` });
  },
};
function caso(base, k) {
  const c = CASOS[k], p = PLANS[c.plan], pon = (t) => t.replace('{capacidad}', p.capacity).replace('{gratis}', FREE_CAPACITY).replace('{plan}', () => p.name), d = [...(k === 'empresas' && web().medida ? [['¿Podéis prepararlo vosotros con cosas de nuestra empresa?', 'Sí. Es la preparación a medida: la pides en la web, te mandamos un presupuesto y recibes el juego hecho en tu cuenta. Va aparte de la suscripción.']] : []), ...c.dudas].filter(([, a]) => !p.oculto || !a.includes('{plan}')).map(([q, a]) => [pon(q), pon(a)]);
  return hoja(base, { ruta: `/para/${k}`, title: c.titulo, desc: c.desc, clase: `caso`, ld: dudasLd(d) + migas(base, [['Inicio', '/'], [c.nav, `/para/${k}`]]),
    cuerpo: `<section class="hero"><div class="ancho"><div class="dice"><h1>${c.h1}</h1><p class="bajada">${c.sub}</p><div class="acciones"><a class="btn fuerte grande" id="montar" href="/entrar?nueva&amp;tipo=${c.kind}&amp;volver=/panel">Montar el mío gratis</a><a class="btn grande" href="#precios">Ver precios</a></div><p class="letrita">Gratis hasta ${FREE_CAPACITY} personas. Sin tarjeta.</p></div>${demo(c.kind, false)}</div></section>
<section class="ancho puntos">${c.puntos.map(([t, x, e]) => `<div class="punto">${escena(e, c.kind)}<div><h2>${t}</h2><p>${x}</p></div></div>`).join('')}</section>
${k === 'bares' ? calculadora() : ''}${k === 'empresas' ? medida() : ''}${opiniones(c.kind)}
<section class="ancho" id="precios"><h2>${p.mode === 'payment' ? 'Un solo pago por tu evento' : 'Un precio fijo al mes'}</h2><div class="planes">${Object.entries(enVenta()).filter(([, x]) => x.kinds.includes(c.kind)).sort((a, b) => (b[0] === c.plan) - (a[0] === c.plan)).map((x) => tarjeta(x, x[0] === c.plan)).join('')}</div>${garantias}</section>
<section class="dudas ancho"><h2>Antes de decidirte</h2><div>${dudasHtml(d)}<p>¿Otra cosa? <a href="/contacto">Pregúntanos</a>.</p></div></section>${delBlog(relacionados(c.tema))}${cierre('Prepáralo gratis y mira cómo queda', c.kind)}` });
}
function articulo(base, a, borrador = false) {
  const ind = indice(a.body), k = Object.keys(CASOS).find((x) => CASOS[x].tema === a.category) || 'bares', c = CASOS[k], img = a.cover || '/og.png';
  return hoja(base, { ruta: `/blog/${a.slug}`, actual: '/blog', title: a.seo_title || a.title, desc: a.seo_desc || a.excerpt, imagen: img, tipo: 'article', indexar: !borrador,
    ld: jsonld({ '@type': 'BlogPosting', headline: a.title, description: a.seo_desc || a.excerpt, image: base + img, datePublished: new Date(a.published || a.created).toISOString(), dateModified: new Date(Math.max(a.updated, a.published || 0)).toISOString(), inLanguage: 'es', mainEntityOfPage: `${base}/blog/${a.slug}`, author: { '@type': 'Organization', name: MARCA }, publisher: { '@type': 'Organization', name: MARCA, logo: { '@type': 'ImageObject', url: `${base}/iconos/512.png` } } }) + migas(base, [['Inicio', '/'], ['Blog', '/blog'], [a.title, `/blog/${a.slug}`]]),
    cuerpo: `<article class="articulo ancho tope">${borrador ? '<p class="nota">Vista previa. Todavía no está publicado.</p>' : ''}<header><p class="tema"><a href="/blog">Blog</a>${a.category ? `, ${esc(a.category)}` : ''}</p><h1>${esc(a.title)}</h1><p class="entradilla">${esc(a.excerpt)}</p><p class="letrita"><time datetime="${new Date(a.published || a.created).toISOString()}">${fecha(a.published || a.created)}</time>, ${minutos(a.body)} min de lectura</p></header>
${a.cover ? `<img class="portada" src="${esc(a.cover)}" alt="${esc(a.cover_alt)}" width="1200" height="675">` : ''}<div class="lee">${ind.length > 2 ? `<nav class="indice" aria-label="En este artículo"><p>En este artículo</p><ol>${ind.map(([x, t]) => `<li><a href="#${x}">${esc(t)}</a></li>`).join('')}</ol></nav>` : ''}<div class="escrito">${md(a.body)}<aside class="empuje"><h2>Móntalo con ${MARCA}</h2><p>${c.sub}</p><a class="btn fuerte" href="/entrar?nueva&amp;tipo=${c.kind}&amp;volver=/panel">Montarlo gratis</a> <a href="/para/${k}">Ver cómo funciona</a></aside></div></div></article>${delBlog(relacionados(a.category, a.slug), 'Sigue leyendo')}` });
}
export const mensajePagina = (base, title, texto, extra = '') => hoja(base, { ruta: '/', actual: '', indexar: false, title: `${title} · ${MARCA}`, desc: '', cuerpo: `<section class="ancho tope aviso-pagina"><h1>${esc(title)}</h1><p class="entradilla">${esc(texto)}</p>${extra}</section>` });

// ---------- servir: cada página se genera y se comprime una vez, y se olvida cuando algo cambia ----------
const memoria = new Map();
export const olvida = () => memoria.clear();
function sirve(clave, base, haz) {
  const k = `${base}|${clave}`, m = memoria.get(k);
  if (m && Date.now() - m.t < 60e3) return m.f;
  if (memoria.size > 300) memoria.clear();
  const f = comprimido(haz(), clave.endsWith('.xml') ? 'application/xml' : 'text/html');
  memoria.set(k, { t: Date.now(), f });
  return f;
}
const rss = (base) => `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Blog de ${MARCA}</title><link>${esc(base)}/blog</link><description>Ideas para quiz, bingos y fiestas</description><language>es</language>${publicados().slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${esc(base)}/blog/${a.slug}</link><guid>${esc(base)}/blog/${a.slug}</guid><pubDate>${new Date(a.published).toUTCString()}</pubDate><description>${esc(a.excerpt)}</description></item>`).join('')}</channel></rss>`;
const mapa = (base) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[['/'], ['/precios'], ...(web().medida ? [['/a-medida']] : []), ['/desarrolladores'], ...Object.keys(CASOS).map((k) => [`/para/${k}`]), ['/blog'], ...publicados().map((a) => [`/blog/${a.slug}`, Math.max(a.updated, a.published)]), ['/contacto']].map(([u, t]) => `<url><loc>${esc(base + u)}</loc>${t ? `<lastmod>${new Date(t).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('')}</urlset>`;

export function montarWeb(app, { baseUrl, enApp, cuenta, fail }) {
  // En las aplicaciones no se vende: la web de venta lleva al inicio de la aplicación.
  const publica = (req, res, next) => { if (enApp(req)) return res.redirect('/app'); next(); };
  for (const ruta of ['/', '/precios', '/blog']) app.get(ruta, publica, (req, res) => { cuenta(req, ruta); sirve(ruta, baseUrl(req), () => PAGINAS[ruta](baseUrl(req)))(req, res); });
  app.get('/a-medida', publica, (req, res) => { if (!web().medida) fail(404, 'Esta página no existe'); cuenta(req, '/a-medida'); sirve('/a-medida', baseUrl(req), () => PAGINAS['/a-medida'](baseUrl(req)))(req, res); });
  app.get('/contacto', (req, res) => { cuenta(req, '/contacto'); sirve(enApp(req) ? '/contacto-app' : '/contacto', baseUrl(req), () => { const x = PAGINAS['/contacto'](baseUrl(req)); return enApp(req) ? x.replace(/<header class="cab">[^]*?<\/header>/, '').replace(/<footer[^]*<\/footer>/, '') : x; })(req, res); });
  app.get('/para/:caso', publica, (req, res) => {
    const k = req.params.caso;
    if (!Object.hasOwn(CASOS, k)) return Object.hasOwn(TIPO_DE, k) ? res.redirect(301, `/para/${TIPO_DE[k]}`) : fail(404, 'Esta página no existe');
    cuenta(req, `/para/${k}`); sirve(`/para/${k}`, baseUrl(req), () => caso(baseUrl(req), k))(req, res);
  });
  app.get('/blog/rss.xml', (req, res) => sirve('/blog/rss.xml', baseUrl(req), () => rss(baseUrl(req)))(req, res));
  app.get('/sitemap.xml', (req, res) => sirve('/sitemap.xml', baseUrl(req), () => mapa(baseUrl(req)))(req, res));
  app.get('/blog/:slug', publica, (req, res) => {
    const a = get(`SELECT * FROM articulos WHERE slug=? AND ${VIVO}`, req.params.slug, Date.now()) || fail(404, 'Ese artículo no existe');
    cuenta(req, `/blog/${a.slug}`); sirve(`/blog/${a.slug}`, baseUrl(req), () => articulo(baseUrl(req), a))(req, res);
  });
}
export const previa = (base, a) => articulo(base, a, true);

// ---------- los primeros artículos vienen con el programa. Si se cambian o se borran en el panel, no vuelven ----------
export function siembra() {
  const dir = path.join(import.meta.dirname, 'articulos'), ya = new Set(lee('sembrados') || []);
  const nuevos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !ya.has(f)).sort() : [];
  if (!nuevos.length) return;
  tx(() => nuevos.forEach((f, i) => {
    const [, cab, body] = /^---\n([^]*?)\n---\n([^]*)$/.exec(fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '')) || [];
    if (!cab) return;
    const d = Object.fromEntries(cab.split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()])), t = Date.now() - i * 60e3;
    run(`INSERT INTO articulos (id, slug, title, excerpt, body, category, cover, cover_alt, seo_title, seo_desc, status, published, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,'publicado',?,?,?) ON CONFLICT (slug) DO NOTHING`,
      id(), d.slug, d.title, d.excerpt || '', body.trim(), d.category || '', d.cover || '', d.cover_alt || '', d.seo_title || '', d.seo_desc || '', t, t, t);
    ya.add(f);
  }));
  guarda('sembrados', [...ya]);
}
// Las que ya están canceladas y solo agotan el periodo pagado no impiden borrar la cuenta.
export const hayActivas = (uid) => Boolean(get(`SELECT 1 x FROM subs WHERE user_id=? AND id NOT LIKE 'manual_%' AND fin=0 AND status IN (${ACTIVE.map(() => '?').join(',')})`, uid, ...ACTIVE));
