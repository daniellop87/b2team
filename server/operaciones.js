// Todo lo que se puede hacer desde fuera con una clave de acceso. De esta lista salen los permisos de la API,
// las herramientas del servidor MCP y la documentación. Lo que no está aquí no se puede hacer con una clave.
import { BINGOS, MUSICAS, PRUEBAS, TEMAS, TIPOS } from '../public/js/catalogo.js';

export const PERMISOS = {
  leer: ['Ver mis eventos', 'Preguntas, resultados y lo que mandan los invitados.'],
  eventos: ['Crear, cambiar y dirigir mis eventos', 'También en directo: pasar de pregunta, sacar canciones o terminar.'],
  'admin-leer': ['Ver toda la plataforma', 'Clientes, ventas, contactos, mensajes y visitas. Incluye datos personales.'],
  admin: ['Gestionar la plataforma', 'Precios, cupones, blog, textos de la web, borradores de campañas y opiniones.'],
  delicado: ['Acciones delicadas', 'Borrar, reiniciar, suspender cuentas, cancelar suscripciones, enviar campañas y contestar correos.'],
};
export const DE_ADMIN = ['admin-leer', 'admin'];

const t = (description, x = {}) => ({ type: 'string', description, ...x }), n = (description, x = {}) => ({ type: 'integer', description, ...x }), si = (description) => ({ type: 'boolean', description });
const de = (o, description) => ({ type: 'string', enum: Object.keys(o), description }), uno = (l, description) => ({ type: 'string', enum: l, description }), obj = (properties, description, x = {}) => ({ type: 'object', description, properties, ...x });
const ID = { id: t('Identificador del evento') }, pag = n('Página, empezando por 0', { minimum: 0 }), q = t('Texto que buscar'), dias = { type: 'integer', enum: [7, 30, 90, 365], description: 'Cuántos días hacia atrás' };
const ITEM = obj({
  type: de(PRUEBAS, 'Tipo de prueba'), text: t('Pregunta o texto (hasta 240 letras)'), options: { type: 'array', items: { type: 'string' }, description: 'Opciones: de 2 a 4 en quiz, poll y union; de 3 a 5 en orden, ya en el orden correcto' },
  correct: n('En quiz: posición de la respuesta correcta, empezando por 0'), answer: { type: ['string', 'number'], description: 'En numero, la cifra. En pulsador, la respuesta que ve quien presenta' }, unit: t('En numero: unidad, como «metros»'),
  time: n('Segundos para contestar'), double: si('Vale el doble de puntos'), songs: { type: 'array', items: { type: 'string' }, description: 'En bingo musical, 16 canciones o más, como «Título – Artista». En el de palabras, 16 palabras o frases cortas o más, por ejemplo de la empresa. En el de números no hace falta' }, modo: uno(Object.keys(BINGOS), 'Tipo de bingo. Si falta, es musical'), image: t('Nombre de la foto que devuelve evento_foto'),
  rules: t('En reto: reglas que salen en la pantalla (hasta 240 letras)'), script: t('En reto: qué hace falta y qué decir. Solo lo ve quien presenta'), cards: { type: 'array', items: { type: 'string' }, description: 'En reto: tarjetas, una por acierto (películas, palabras…)' },
  visible: si('En reto: enseñar las tarjetas en la pantalla'), together: si('En reto: todos los equipos a la vez, en lugar de por turnos'), points: n('En reto: puntos por acierto, de 50 a 2000'),
}, 'Una prueba del concurso', { required: ['type'] });
const CONFIG = obj({
  teams: { type: 'array', items: { type: 'string' }, description: 'Nombres de los equipos. Vacío, se juega por libre' }, auto: si('Que avance solo'),
  peticiones: { type: 'array', maxItems: 10, description: 'Lo que se pide a cada invitado antes del evento. Lista completa: sustituye a la que haya', items: obj({ id: t('El que tenga, para no perder lo ya contestado'), tipo: uno(['foto', 'texto', 'mentira'], 'Qué se le pide. mentira: dos verdades y una mentira'), text: t('La petición (hasta 140 letras)') }, 'Una petición', { required: ['tipo', 'text'] }) },
  look: obj({ theme: de(TEMAS, 'Estilo'), accent: t('Color principal, como #0c3a2d'), welcome: t('Mensaje de bienvenida'), logo: t('Foto subida con evento_foto') }, 'Aspecto'),
  sound: obj({ music: si('Música'), voice: si('Presentador con voz'), volume: n('De 0 a 10'), style: de(MUSICAS, 'Tipo de música') }, 'Sonido'),
}, 'Ajustes. Solo cambian los que mandes');

// Orden que ve quien usa la API → orden interna de la partida.
export const MANDO = {
  empezar: 'start', siguiente: 'next', ir_a: 'go', resultado: 'reveal', ranking: 'overlay', album: 'overlay', automatico: 'auto', sonido: 'sound', terminar: 'end', reiniciar: 'reset',
  expulsar: 'kick', ocultar: 'hide', sacar_cancion: 'draw', bolas_solas: 'solas', mostrar_titulo: 'song', acierto: 'right', fallo: 'wrong',
  reto_tiempo: 'crono', reto_acierto: 'punto', reto_pasar: 'pasa', reto_parar: 'para', reto_turno: 'turno', reto_sumar: 'marca', reto_restar: 'marca',
};

// [nombre, qué hace, permiso, método, ruta, parámetros, { req: obligatorios, borra: destruye algo, delicado: true o función, api: solo por la API }]
const L = [
  ['mi_cuenta', 'Tu nombre, correo y planes activos.', 'leer', 'GET', '/yo'],
  ['planes_a_la_venta', 'Precios y aforos que se ofrecen, y el aforo gratuito.', 'leer', 'GET', '/planes'],
  ['eventos_listar', 'Todos tus eventos con su código y estado.', 'leer', 'GET', '/eventos'],
  ['evento_ver', 'Un evento completo: pruebas, ajustes y aportaciones de los invitados. El campo issue dice qué le falta a cada prueba.', 'leer', 'GET', '/eventos/:id', ID],
  ['evento_crear', 'Crea un evento con pruebas de ejemplo ya escritas según el tipo. Devuelve su id.', 'eventos', 'POST', '/eventos', { kind: de(TIPOS, 'Qué se celebra'), title: t('Nombre del evento'), who: t('Para quién es: «Marta y Luis», «Carmen»…'), theme: de(TEMAS, 'Estilo') }, { req: ['kind', 'title'] }],
  ['evento_editar', 'Cambia título, ajustes o pruebas. Si mandas items, sustituye la lista entera de pruebas; si no, se quedan como están. No se puede con el concurso en marcha.', 'eventos', 'PUT', '/eventos/:id', { ...ID, title: t('Nombre'), config: CONFIG, items: { type: 'array', items: ITEM, maxItems: 100, description: 'Lista completa y ordenada de pruebas' }, rev: t('El rev que leíste con evento_ver. Si alguien lo ha cambiado después, avisa en vez de pisarlo') }],
  ['evento_duplicar', 'Copia un evento con sus pruebas y sin participantes.', 'eventos', 'POST', '/eventos/:id/duplicar', ID],
  ['evento_borrar', 'Borra un evento con sus fotos y resultados. No se puede recuperar.', 'eventos', 'DELETE', '/eventos/:id', ID, { borra: true }],
  ['evento_foto', 'Sube una foto y devuelve su nombre, para usarlo en image o en logo.', 'eventos', 'POST', '/eventos/:id/foto', { ...ID, photo: t('Imagen como data:image/jpeg;base64,…') }, { req: ['photo'] }],
  ['evento_resultados', 'Clasificación final en CSV: nombre, equipo y puntos.', 'leer', 'GET', '/eventos/:id/resultados.csv', ID],
  ['evento_fotos_zip', 'Descarga las fotos de los invitados en un ZIP.', 'leer', 'GET', '/eventos/:id/fotos.zip', ID, { api: true }],
  ['aportacion_revisar', 'Aprueba, retira o borra lo que ha mandado un invitado.', 'eventos', 'PATCH', '/eventos/:id/aportaciones/:cid', { ...ID, cid: t('Identificador de la aportación'), status: uno(['approved', 'pending', 'deleted'], 'approved sale en pantalla; pending no; deleted la borra') }, { req: ['status'], borra: (b) => b.status === 'deleted' }],
  ['aportaciones_enlace_nuevo', 'Cambia el enlace para invitados y borra lo que estaba sin aprobar.', 'eventos', 'POST', '/eventos/:id/enlace', ID, { borra: true }],
  ['biblioteca', 'Preguntas ya escritas, por temas, para añadirlas a un evento.', 'leer', 'GET', '/biblioteca'],
  ['directo_ver', 'Cómo va el concurso ahora: fase, prueba, participantes y clasificación.', 'leer', 'GET', '/eventos/:id/directo', ID],
  ['directo_mando', 'Dirige el concurso como desde el mando. Mira antes directo_ver. acierto y fallo son del pulsador; sacar_cancion (saca la canción, la bola o la palabra) y mostrar_titulo son del bingo, y bolas_solas hace que salgan sin tocar nada; las que empiezan por reto_, de los retos por equipos.', 'eventos', 'POST', '/eventos/:id/mando', { ...ID, accion: uno(Object.keys(MANDO), 'Qué hacer'), objeto: t('Con ir_a, el id de la prueba. Con expulsar u ocultar, el id del participante. Con reto_sumar y reto_restar, el nombre del equipo'), activo: si('Con automatico: ponerlo o quitarlo'), sonido: CONFIG.properties.sound }, { req: ['accion'], borra: (b) => b.accion === 'reiniciar' }],
  ['pagar', 'Crea un enlace de pago de Stripe para que lo abra una persona. No cobra nada por sí solo.', 'eventos', 'POST', '/pagar', { plan: t('Plan, de planes_a_la_venta'), event: t('Evento, si el plan es por evento'), anual: si('Pagar el año entero') }, { req: ['plan'] }],
  ['facturas_enlace', 'Enlace al portal de Stripe con tus facturas. Quien lo abra también puede cancelar tus suscripciones.', 'eventos', 'POST', '/facturacion', {}, { delicado: true }],

  ['admin_resumen', 'Ingresos, cuentas nuevas, visitas, embudo, partidas en marcha y lo que está pendiente. Importes en céntimos.', 'admin-leer', 'GET', '/admin/resumen', { dias }],
  ['admin_clientes', 'Busca clientes por nombre o correo.', 'admin-leer', 'GET', '/admin/clientes', { q, filtro: uno(['todos', 'pago', 'suscritos', 'impago', 'sinevento', 'suspendidos', 'equipo'], 'Grupo'), pag }],
  ['admin_clientes_csv', 'Descarga la lista de clientes.', 'admin-leer', 'GET', '/admin/clientes.csv', { filtro: t('Grupo') }, { api: true }],
  ['admin_cliente_ver', 'Ficha de un cliente: planes, pagos, eventos y notas.', 'admin-leer', 'GET', '/admin/clientes/:id', { id: t('Identificador del cliente') }],
  ['admin_cliente_cambiar', 'Cambia las notas internas de un cliente, o lo suspende y reactiva. Al suspenderlo no puede entrar y se cortan sus concursos.', 'admin', 'PATCH', '/admin/clientes/:id', { id: t('Identificador del cliente'), notas: t('Notas internas. Sustituyen a las que haya'), suspendido: si('true lo suspende, false lo reactiva') }, { borra: (b) => b.suspendido !== undefined }],
  ['admin_cliente_plan', 'Activa o quita a mano una suscripción, sin cobrar.', 'admin', 'POST', '/admin/clientes/:id/plan', { id: t('Identificador del cliente'), plan: t('Plan de suscripción: local o empresa'), activo: si('true lo activa') }, { req: ['plan', 'activo'] }],
  ['admin_cliente_clave', 'Manda al cliente un correo para que ponga una contraseña nueva.', 'admin', 'POST', '/admin/clientes/:id/clave', { id: t('Identificador del cliente') }, { delicado: true }],
  ['admin_cliente_borrar', 'Borra la cuenta de un cliente con todos sus eventos. No se puede recuperar.', 'admin', 'POST', '/admin/clientes/:id/borrar', { id: t('Identificador del cliente') }, { borra: true }],
  ['admin_eventos', 'Busca eventos de cualquier cliente por nombre, código o correo.', 'admin-leer', 'GET', '/admin/eventos', { q, filtro: uno(['todos', 'vivos'], 'vivos: solo los que están en juego'), pag }],
  ['admin_evento_ver', 'Contenido de un evento de un cliente, para atender una denuncia o dar soporte. Queda apuntado quién lo mira.', 'admin-leer', 'GET', '/admin/eventos/:id', ID],
  ['admin_evento_terminar', 'Termina un concurso en marcha de un cliente.', 'admin', 'POST', '/admin/eventos/:id/terminar', ID, { borra: true }],
  ['admin_evento_aforo', 'Cambia cuánta gente cabe en un evento.', 'admin', 'POST', '/admin/eventos/:id/aforo', { ...ID, aforo: n('Personas, de 0 a 2000') }, { req: ['aforo'] }],
  ['admin_evento_entregar', 'Deja una copia de un evento tuyo en la cuenta de un cliente y le avisa por correo. Es el último paso de una preparación a medida: créalo antes en tu propia cuenta.', 'admin', 'POST', '/admin/eventos/:id/entregar', { ...ID, email: t('Correo de la cuenta del cliente') }, { req: ['email'], delicado: true }],
  ['admin_evento_borrar', 'Borra el evento de un cliente. No se puede recuperar.', 'admin', 'POST', '/admin/eventos/:id/borrar', ID, { borra: true }],
  ['admin_ventas', 'Pagos y suscripciones. Importes en céntimos.', 'admin-leer', 'GET', '/admin/ventas', { pag }],
  ['admin_ventas_csv', 'Descarga todas las ventas.', 'admin-leer', 'GET', '/admin/ventas.csv', {}, { api: true }],
  ['admin_suscripcion_cancelar', 'Cancela una suscripción de Stripe.', 'admin', 'POST', '/admin/subs/:id/cancelar', { id: t('Identificador de la suscripción (sub_…)'), ya: si('true la corta ahora; si no, al final del periodo pagado') }, { borra: true }],
  ['admin_cupones', 'Cupones de descuento y cuántas veces se han usado.', 'admin-leer', 'GET', '/admin/cupones'],
  ['admin_cupon_crear', 'Crea un cupón de descuento.', 'admin', 'POST', '/admin/cupones', { code: t('Código, solo letras y números'), tipo: uno(['porciento', 'importe'], 'Porcentaje o euros'), valor: { type: 'number', description: 'Cuánto' }, dura: uno(['once', 'repeating', 'forever'], 'En suscripciones: un cobro, varios meses o siempre'), meses: n('Con repeating'), max: n('Máximo de usos'), caduca: t('Fecha AAAA-MM-DD') }, { req: ['code', 'tipo', 'valor'] }],
  ['admin_cupon_activar', 'Activa o desactiva un cupón.', 'admin', 'POST', '/admin/cupones/:id', { id: t('Identificador (promo_…)'), activo: si('true lo activa') }, { req: ['activo'] }],
  ['admin_planes', 'Planes con precios en céntimos, aforo, y si están ocultos.', 'admin-leer', 'GET', '/admin/planes'],
  ['admin_planes_cambiar', 'Cambia los precios y planes de la web. Manda solo los planes y los campos que cambien. Quien ya está suscrito mantiene su precio.', 'admin', 'PUT', '/admin/planes', Object.fromEntries(['fiesta', 'banquete', 'local', 'empresa'].map((k) => [k, obj({ name: t('Nombre'), price: n('Precio en céntimos'), anual: n('Precio al año en céntimos, 0 si no se ofrece'), capacity: n('Personas'), blurb: t('Descripción corta'), oculto: si('Fuera de la venta') }, `Plan ${k}`)]))],
  ['admin_articulos', 'Artículos del blog, con borradores y lecturas.', 'admin-leer', 'GET', '/admin/articulos'],
  ['admin_articulo_ver', 'Un artículo con su texto en Markdown.', 'admin-leer', 'GET', '/admin/articulos/:id', { id: t('Identificador del artículo') }],
  ['admin_articulo_guardar', 'Crea un artículo o cambia uno. Para cambiarlo, manda su id y solo los campos que cambien.', 'admin', 'POST', '/admin/articulos', { id: t('Solo para cambiar uno que ya existe'), updated: n('El updated que leíste. Si alguien lo ha cambiado después, avisa en vez de pisarlo'), title: t('Título'), slug: t('Dirección, detrás de /blog/'), excerpt: t('Resumen'), body: t('Texto en Markdown'), category: t('Tema: Bares, Bodas, Fiestas, Empresas…'), cover: t('Imagen de portada, de admin_foto'), cover_alt: t('Qué se ve en la portada'), seo_title: t('Título para buscadores'), seo_desc: t('Descripción para buscadores'), status: uno(['borrador', 'publicado'], 'Estado'), published: n('Fecha de publicación en milisegundos; si es futura, queda programado') }],
  ['admin_articulo_borrar', 'Borra un artículo.', 'admin', 'DELETE', '/admin/articulos/:id', { id: t('Identificador del artículo') }, { borra: true }],
  ['admin_foto', 'Sube una imagen para el blog y devuelve su dirección.', 'admin', 'POST', '/admin/foto', { photo: t('Imagen como data:image/jpeg;base64,…') }, { req: ['photo'] }],
  ['admin_web', 'Textos de la web: titular, aviso, preguntas, redes y si se admiten cuentas nuevas.', 'admin-leer', 'GET', '/admin/web'],
  ['admin_web_cambiar', 'Cambia los textos de la web. Manda solo los que cambien; las dudas van siempre todas juntas.', 'admin', 'PUT', '/admin/web', { titular: t('Titular de la portada'), bajada: t('Texto de debajo'), boton: t('Botón principal'), aviso: t('Franja de aviso'), avisoEnlace: t('Enlace del aviso'), altas: si('Se pueden crear cuentas'), medida: si('Se ofrece la preparación a medida'), medidaDesde: n('Precio desde el que parte la preparación a medida, en euros y sin IVA. 0: solo «a consultar»'), dudas: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'Preguntas de la portada: [[pregunta, respuesta], …]' }, ...Object.fromEntries(['instagram', 'tiktok', 'facebook', 'linkedin', 'whatsapp', 'verificaGoogle', 'verificaBing'].map((k) => [k, t(k)])) }],
  ['admin_marketing', 'Grupos de contactos, campañas y correos automáticos con sus resultados.', 'admin-leer', 'GET', '/admin/marketing'],
  ['admin_contactos', 'Contactos del boletín.', 'admin-leer', 'GET', '/admin/contactos', { q, pag }],
  ['admin_contactos_csv', 'Descarga los contactos.', 'admin-leer', 'GET', '/admin/contactos.csv', {}, { api: true }],
  ['admin_contacto_borrar', 'Borra un contacto del boletín.', 'admin', 'DELETE', '/admin/contactos/:id', { id: t('Identificador del contacto') }, { borra: true }],
  ['admin_campana_ver', 'Una campaña con su texto.', 'admin-leer', 'GET', '/admin/campanas/:id', { id: t('Identificador de la campaña') }],
  ['admin_campana_guardar', 'Guarda el borrador de una campaña. No la envía.', 'admin', 'POST', '/admin/campanas', { id: t('Solo para cambiar una que ya existe'), subject: t('Asunto'), body: t('Texto en Markdown. {nombre} se cambia por el de cada persona'), segment: t('Grupo, de los que devuelve admin_marketing') }],
  ['admin_campana_prueba', 'Manda la campaña solo a tu propio correo, para ver cómo queda.', 'admin', 'POST', '/admin/campanas/:id/prueba', { id: t('Identificador de la campaña') }],
  ['admin_campana_enviar', 'Envía o programa una campaña a todo su grupo. Un correo enviado no se puede recoger: confirma antes con una persona.', 'admin', 'POST', '/admin/campanas/:id/enviar', { id: t('Identificador de la campaña'), cuando: n('Para programarla: fecha en milisegundos') }, { borra: true }],
  ['admin_campana_parar', 'Para una campaña programada o a medio enviar.', 'admin', 'POST', '/admin/campanas/:id/parar', { id: t('Identificador de la campaña') }],
  ['admin_campana_borrar', 'Borra una campaña.', 'admin', 'DELETE', '/admin/campanas/:id', { id: t('Identificador de la campaña') }, { borra: true }],
  ['admin_automatico_cambiar', 'Activa, apaga o reescribe un correo automático.', 'admin', 'PUT', '/admin/autos/:k', { k: uno(['bienvenida', 'sinevento', 'pagoamedias', 'opinion'], 'Cuál'), activo: si('Encendido'), asunto: t('Asunto'), texto: t('Texto en Markdown') }, { delicado: true }],
  ['admin_visitas', 'De dónde viene la gente, qué páginas ve y quién acaba pagando.', 'admin-leer', 'GET', '/admin/visitas', { dias }],
  ['admin_mensajes', 'Mensajes recibidos desde la web.', 'admin-leer', 'GET', '/admin/mensajes', { filtro: uno(['nuevo', 'contestado', 'cerrado'], 'Estado'), pag }],
  ['admin_mensaje_responder', 'Contesta por correo a quien escribió. Sale de verdad.', 'admin', 'POST', '/admin/mensajes/:id/responder', { id: t('Identificador del mensaje'), texto: t('Respuesta') }, { req: ['texto'], delicado: true }],
  ['admin_mensaje_estado', 'Cierra o reabre un mensaje.', 'admin', 'PATCH', '/admin/mensajes/:id', { id: t('Identificador del mensaje'), status: uno(['nuevo', 'contestado', 'cerrado'], 'Estado') }, { req: ['status'] }],
  ['admin_mensaje_borrar', 'Borra un mensaje.', 'admin', 'DELETE', '/admin/mensajes/:id', { id: t('Identificador del mensaje') }, { borra: true }],
  ['admin_opiniones', 'Opiniones de clientes, publicadas y por revisar.', 'admin-leer', 'GET', '/admin/opiniones'],
  ['admin_opinion_estado', 'Publica o retira una opinión. El texto no se puede cambiar.', 'admin', 'PATCH', '/admin/opiniones/:id', { id: t('Identificador de la opinión'), status: uno(['pendiente', 'publicada', 'rechazada'], 'Estado') }, { req: ['status'] }],
  ['admin_sistema', 'Versión, disco, copias, avisos de fallos y registro de lo que ha hecho cada persona.', 'admin-leer', 'GET', '/admin/sistema'],
  ['admin_actualizar', 'Cambia cuándo se actualiza sola la plataforma, o pide que se actualice ya a lo que haya en main. Con «forzar» no espera a que acaben las partidas: se cortan unos segundos y siguen donde estaban.', 'admin', 'PUT', '/admin/actualizar', { auto: si('Actualizar sola'), desde: n('Hora, de 0 a 23'), hasta: n('Hora, de 0 a 24'), ya: si('Hacerlo cuanto antes, cuando no haya nadie jugando'), forzar: si('Hacerlo cuanto antes, aunque haya gente jugando') }, { delicado: true }],
];
export const OPERACIONES = L.map(([nombre, que, permiso, metodo, ruta, props = {}, x = {}]) => {
  const enRuta = [...ruta.matchAll(/:(\w+)/g)].map((m) => m[1]);
  return { nombre, que, permiso, metodo, ruta, props, enRuta, obligatorios: [...enRuta, ...(x.req || [])], delicada: x.borra ?? x.delicado ?? false, destruye: Boolean(x.borra), api: Boolean(x.api), re: new RegExp(`^${ruta.replace(/\./g, '\\.').replace(/:\w+/g, '[^/]+')}$`) };
});
// Primero las rutas fijas: /admin/clientes.csv no es la ficha de un cliente.
const buscadas = [...OPERACIONES].sort((a, b) => a.enRuta.length - b.enRuta.length);
export const operacionDe = (metodo, ruta) => buscadas.find((o) => o.metodo === metodo && o.re.test(ruta));
export const esDelicada = (o, cuerpo) => (typeof o.delicada === 'function' ? o.delicada(cuerpo || {}) : o.delicada);
export const puede = (permisos, o) => permisos.includes(o.permiso) || (o.permiso === 'leer' && permisos.includes('eventos')) || (o.permiso === 'admin-leer' && permisos.includes('admin'));
