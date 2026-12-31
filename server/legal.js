// Textos legales. Describen lo que hace la aplicación de verdad: si cambia qué datos guarda, hay que cambiarlos aquí.
import { MARCA } from '../public/js/catalogo.js';
import { enVenta, FREE_CAPACITY } from './plans.js';

const E = process.env;
export const titular = { nombre: E.LEGAL_NOMBRE || '', nif: E.LEGAL_NIF || '', direccion: E.LEGAL_DIRECCION || '', correo: E.LEGAL_CORREO || '', alojamiento: E.LEGAL_ALOJAMIENTO || '' };
export const legalOk = Object.values(titular).every(Boolean);
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const v = (k, falta) => (titular[k] ? esc(titular[k]) : `<mark>[falta: ${falta}]</mark>`);
const quien = () => `${v('nombre', 'nombre o razón social')}, con NIF ${v('nif', 'NIF')} y domicilio en ${v('direccion', 'dirección')}`;
const contacto = () => (titular.correo ? `<a href="mailto:${esc(titular.correo)}">${esc(titular.correo)}</a>` : v('correo', 'correo de contacto'));
const FECHA = '31 de diciembre de 2026';
const precios = () => Object.values(enVenta()).map((p) => `<li>${p.name}: ${(p.price / 100).toLocaleString('es-ES')} € ${p.per === 'mes' ? 'al mes' : 'por evento'}${p.anual ? ` o ${(p.anual / 100).toLocaleString('es-ES')} € al año` : ''}, hasta ${p.capacity} personas.</li>`).join('');

const planes = (enApp) => (enApp ? '<p>Los planes contratados en la web valen también en la aplicación.</p>' : `<p>Para más, hay estos planes:</p><ul>${precios()}</ul><p>Son precios finales, con impuestos incluidos.</p>`);

export const LEGAL = {
  aviso: ['Aviso legal', () => `
<p>Esta web es de ${quien()}. Puedes escribir a ${contacto()}.</p>
<h2>Uso de la web</h2><p>${MARCA} sirve para crear y dirigir concursos en directo. Quien organiza un evento responde de lo que publica en él: preguntas, fotos, nombres y logotipos.</p>
<h2>Propiedad</h2><p>El programa, el diseño, la marca ${MARCA}, la música de fondo y las preguntas de la biblioteca son del titular o se usan con permiso. Puedes usarlos dentro de tus eventos. Lo que subas sigue siendo tuyo.</p>
<h2>Enlaces</h2><p>El mando puede abrir búsquedas en YouTube, que tiene sus propias condiciones.</p>`],
  privacidad: ['Política de privacidad', () => `
<p>Responsable: ${quien()}. Para cualquier duda o para ejercer tus derechos, escribe a ${contacto()}.</p>
<h2>Si organizas eventos</h2><p>Guardamos tu nombre, tu correo, tu contraseña cifrada, tus eventos y qué plan tienes. Los usamos para darte el servicio que has contratado y para cumplir las obligaciones fiscales. Los conservamos mientras tengas la cuenta. Puedes borrarla desde «Mi cuenta» y se elimina todo, salvo las facturas, que hay que guardar el plazo que marca la ley, y las copias de seguridad, que se borran solas al renovarse. Si nunca has confirmado tu correo, los mensajes que hayas mandado desde el formulario de contacto no se borran solos, porque no sabemos si son tuyos: pídelo desde ese correo.</p><p>Si conectas un agente de IA u otro programa, podrá ver y cambiar lo que tú le permitas, y lo que haga con esos datos depende de quien lo ofrece. Puedes quitarlo en cualquier momento desde «Conexiones».</p>
<h2>Si participas en un concurso</h2><p>Guardamos el nombre que escribes, tu avatar, tu equipo, tus respuestas y tus puntos. No pedimos correo ni teléfono. Lo ven quien organiza y la gente de la sala, y se borra cuando quien organiza reinicia o elimina el evento.</p>
<h2>Si mandas fotos, anécdotas o preguntas</h2><p>Guardamos lo que envías y tu nombre. Le llega a quien organiza, que decide si se muestra en pantalla y puede descargarlo. Manda solo fotos que puedas compartir. Para retirar algo, pídeselo a quien organiza o escríbenos.</p>
<h2 id="borrar-cuenta">Borrar tu cuenta</h2><p>Entra, abre «Mi cuenta» y pulsa «Borrar la cuenta»: se eliminan tus datos y tus eventos en el momento. Si no puedes entrar, escribe a ${contacto()} desde el correo de la cuenta y la borramos nosotros.</p>
<h2>Si nos escribes</h2><p>Guardamos tu nombre, tu correo y el mensaje para contestarte. Puedes pedirnos que lo borremos cuando quieras.</p>
<h2>Si pides recibir novedades</h2><p>Guardamos tu correo y te mandamos ideas y ofertas de ${MARCA}. Solo lo hacemos con tu consentimiento, después de que confirmes desde tu correo, y puedes darte de baja con el enlace que lleva cada mensaje o desde «Mi cuenta». Si te das de baja, conservamos solo la dirección para no volver a escribirte. Los mensajes imprescindibles de tu cuenta llegan aunque no te apuntes.</p>
<h2>Si nos das tu opinión</h2><p>Guardamos el texto, la nota y la firma que elijas. Si la publicamos en la web, sale tal como la has escrito. Puedes pedir que la retiremos.</p>
<h2>Estadísticas de la web</h2><p>Contamos cuántas personas ven cada página al día y desde qué web llegan. No usamos cookies ni servicios de otros. Para no contar dos veces a la misma persona, combinamos su dirección IP y su navegador en una clave que solo está en la memoria del servidor y se tira cada día: en los informes quedan sumas. Si creas una cuenta, anotamos por qué web o campaña llegaste. Lo hacemos por nuestro interés en saber qué funciona. Si tu navegador pide que no te sigan, no te contamos.</p>
<h2>Quién puede verlo por dentro</h2><p>El equipo de ${MARCA} puede consultar cuentas y contenidos para dar soporte, atender denuncias o cumplir la ley. Queda apuntado cada vez que se abre el contenido de un evento.</p>
<p>En los concursos y los envíos de fotos, quien organiza el evento es responsable de los datos y ${MARCA} los trata por encargo suyo, según las condiciones de uso.</p>
<h2>Con quién se comparten</h2><ul><li>Alojamiento: ${v('alojamiento', 'proveedor del servidor y país')}.</li><li>Pagos: Stripe, que recibe los datos de pago. Nosotros no vemos tu tarjeta.</li><li>Correo: el proveedor que envía nuestros mensajes.</li><li>Voz del presentador: la pone el navegador de la pantalla grande. Algunos navegadores envían el texto que se lee, que puede incluir nombres de participantes, a su propio servicio de voz. Viene apagada y la activa quien organiza.</li></ul><p>No vendemos datos ni los cedemos para publicidad de otros.</p>
<h2>Tus derechos</h2><p>Puedes pedir acceder a tus datos, corregirlos, borrarlos, llevártelos, limitar su uso, oponerte o retirar un consentimiento. Si crees que no lo hemos hecho bien, puedes reclamar ante la <a href="https://www.aepd.es" rel="noreferrer">Agencia Española de Protección de Datos</a>.</p>`],
  denunciar: ['Denunciar contenido', () => `
<p>Si has visto en un concurso un nombre, una foto o un texto ofensivo, ilegal o que muestra a alguien sin su permiso:</p>
<ul><li>Díselo a quien organiza. Puede quitarlo de la pantalla y expulsar a quien lo puso en el momento.</li><li>Escríbenos desde <a href="/contacto?tipo=denuncia">el formulario</a> o a ${contacto()}. Dinos el código del concurso, que sale en la pantalla grande, y qué has visto. Lo revisamos y podemos retirar el contenido y cerrar el evento o la cuenta.</li></ul>`],
  cookies: ['Cookies', () => `
<p>${MARCA} no usa cookies de publicidad ni de estadísticas. Las visitas se cuentan en nuestro servidor, sin guardar nada en tu dispositivo. Por eso no verás un aviso pidiendo permiso.</p>
<h2>Lo que sí se guarda en tu dispositivo</h2><ul><li><b>sid</b>: una cookie que mantiene tu sesión abierta si tienes cuenta. Dura 30 días como mucho o hasta que salgas.</li><li><b>Datos del juego</b>: tu nombre, tu avatar, tu cartón de bingo y la clave para volver a entrar si pierdes la conexión. Se quedan en tu navegador.</li></ul><p>Son necesarios para que funcione. Puedes borrarlos desde los ajustes del navegador.</p><p>Al pagar pasas a la web de Stripe, que usa sus propias cookies.</p>`],
  condiciones: ['Condiciones de uso', (enApp) => `
<p>Contrato entre tú y ${quien()}. Contacto: ${contacto()}.</p>
<h2>El servicio</h2><p>Creas concursos, los proyectas y la gente participa con su móvil. Es gratis hasta ${FREE_CAPACITY} personas por evento.</p>${planes(enApp)}
${enApp ? '' : '<h2>Preparación a medida</h2><p>Si nos encargas un juego a medida, antes de empezar te mandamos por escrito qué incluye, el precio, el IVA y la fecha de entrega. Solo lo preparamos si lo aceptas. No incluye el plan que haga falta para jugar.</p>'}
<h2>Pagos y bajas</h2><p>Los pagos por evento se hacen una vez y suben el aforo de ese evento. Las suscripciones se renuevan solas cada mes o cada año, según lo que elijas. Puedes cancelarlas cuando quieras desde tu panel y siguen activas hasta el final del periodo pagado. Si cambiamos un precio, quien ya está suscrito sigue pagando lo que contrató; para cambiárselo le avisaríamos antes con tiempo para cancelar. Los cupones valen mientras no caduquen o se agoten.</p>
<h2>Derecho de desistimiento</h2><p>Si compras como particular, tienes 14 días para arrepentirte y recuperar el dinero, siempre que no hayas celebrado ya el evento con el aforo ampliado. Escríbenos a ${contacto()} indicando el correo de tu cuenta y el evento.</p>
<h2>Lo que te pedimos</h2><ul><li>Que tengas permiso para usar las fotos, logotipos y nombres que pongas.</li><li>Que revises lo que mandan los invitados antes de mostrarlo.</li><li>Que no uses el servicio para insultar, acosar o publicar contenido ilegal. Podemos cerrar los eventos que lo hagan.</li><li>Que tengas las licencias que necesites para la música que pongas en el bingo.</li></ul>
<h2>Datos de participantes e invitados</h2><p>Tú decides para qué se recogen y nosotros los tratamos por encargo tuyo: solo para hacer funcionar tu evento, con acceso limitado y conexión cifrada. Usamos los proveedores que figuran en la <a href="/legal/privacidad">política de privacidad</a>. Te avisaremos sin demora si hay un problema de seguridad que les afecte, te ayudaremos a responder a quien ejerza sus derechos y borraremos los datos cuando borres el evento o la cuenta.</p>
<h2>Disponibilidad</h2><p>Trabajamos para que funcione siempre, pero depende también de la conexión del local. Si un fallo nuestro impide celebrar un evento pagado, te devolvemos lo que pagaste por él. Nada de esto limita los derechos que la ley te da como consumidor.</p>
<h2>Ley aplicable</h2><p>Se aplica la ley española. Si eres consumidor, puedes acudir a los tribunales de tu domicilio.</p>`],
};
export const paginaLegal = (k, enApp) => {
  const [titulo, cuerpo] = LEGAL[k];
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titulo} · ${MARCA}</title><link rel="icon" href="/icono.svg" type="image/svg+xml"><script src="/js/arranque.js"></script><link rel="stylesheet" href="/css/base.css"><link rel="stylesheet" href="/css/web.css"></head><body><main id="app" class="legal"><p><a href="/">Volver a ${MARCA}</a></p><h1>${titulo}</h1>${cuerpo(enApp)}<p class="suave">Última actualización: ${FECHA}.</p><nav>${Object.entries(LEGAL).filter(([x]) => x !== k).map(([x, [t]]) => `<a href="/legal/${x}">${t}</a>`).join('')}</nav></main></body></html>`;
};
