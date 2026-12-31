// Datos puros: los usan tanto el servidor como el navegador.
export const MARCA = 'Haz Piña';
export const MAX_EQUIPOS = 60, MAX_NOMBRE_EQUIPO = 24, MAX_PETICIONES = 10;

// Acepta "1.234,5", "1234.5" y "1,234,567". Devuelve null si no es un número.
export function number(v) {
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < 1e12 ? v : null;
  let s = (typeof v === 'string' ? v : '').replace(/\s/g, '').slice(0, 24);
  if (/^-?\d{1,3}(,\d{3}){2,}$/.test(s)) s = s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d{1,12}(\.\d+)?$/.test(s) ? Number(s) : null;
}

// ---------- tipos de evento ----------
export const TIPOS = {
  bar: { name: 'Noche en el local', short: 'Bar o pub', desc: 'Quiz por mesas, pulsador y bingo musical, listos para jugar.', theme: 'pina', title: 'Quiz de los martes', gente: ['persona en la sala', 'personas en la sala'], bienvenida: '¡Coge sitio y saca el móvil!' },
  boda: { name: 'Boda', short: 'Boda', desc: 'Un concurso sobre la pareja, con fotos y anécdotas de los invitados.', theme: 'jardin', title: 'Boda de Marta y Luis', who: 'Marta y Luis', gente: ['invitado dentro', 'invitados dentro'], bienvenida: '¿Quién conoce mejor a la pareja?' },
  cumple: { name: 'Cumpleaños', short: 'Cumpleaños', desc: 'Fotos de pequeño, anécdotas y retos sobre quien cumple.', theme: 'confeti', title: 'Los 40 de Carmen', who: 'Carmen', gente: ['invitado dentro', 'invitados dentro'], bienvenida: '¡Que empiece la fiesta!' },
  despedida: { name: 'Despedida', short: 'Despedida', desc: 'Verdades, mentiras y quién es más probable que…', theme: 'noche', title: 'Despedida de Pablo', who: 'Pablo', gente: ['persona dentro', 'personas dentro'], bienvenida: 'Lo que pase aquí, sale en pantalla' },
  empresa: { name: 'Equipo de empresa', short: 'Empresa', desc: 'Rompehielos, votaciones y retos por equipos, en sala o por videollamada.', theme: 'oficina', title: 'Encuentro de equipo', gente: ['persona conectada', 'personas conectadas'], bienvenida: 'Entra con tu móvil u ordenador' },
};

// Lo que cada persona cuenta de sí misma y los demás adivinan: se pide, se contesta desde el móvil y se convierte en preguntas.
export const CONOCERSE = [
  { icono: 'slide', name: '¿Quién es de pequeño?', desc: 'Cada persona manda una foto suya de pequeño y los demás adivinan quién es.', pide: ['foto', 'Una foto tuya de pequeño'] },
  { icono: 'poll', name: 'Dos verdades y una mentira', desc: 'Cada persona cuenta tres cosas de sí misma. Hay que pillar la mentira.', pide: ['mentira', 'Dos verdades y una mentira sobre ti'] },
  { icono: 'text', name: '¿Quién ha dicho esto?', desc: 'Cada persona cuenta algo que nadie sepa. A ver quién lo adivina.', pide: ['texto', 'Cuenta algo de ti que nadie sepa'] },
];
// Ideas para pedir a cada invitado antes del evento.
export const IDEAS = {
  bar: [['texto', '¿Qué canción no puede faltar?'], ['texto', 'Cuenta algo de ti que nadie se crea'], ['foto', 'Una foto tuya de hace diez años']],
  boda: [['foto', 'Una foto tuya con la pareja'], ['texto', '¿Cómo conociste a la pareja?'], ['foto', 'Una foto tuya de pequeño'], ['texto', 'Un consejo para la pareja']],
  cumple: [['foto', 'Una foto tuya con quien cumple'], ['texto', '¿Cuál es tu mejor recuerdo juntos?'], ['foto', 'Una foto tuya de pequeño'], ['texto', '¿Qué le regalarías si el dinero diera igual?']],
  despedida: [['foto', 'La peor foto que tengas de quien se casa'], ['texto', 'Cuenta una anécdota que se pueda contar'], ['foto', 'Una foto tuya de pequeño'], ['texto', '¿Qué no hará nunca después de casarse?']],
  empresa: [['foto', 'Una foto tuya de pequeño'], ['mentira', 'Dos verdades y una mentira sobre ti'], ['texto', '¿Cuál fue tu primer trabajo?'], ['texto', 'Cuenta algo de ti que nadie sepa'], ['foto', 'Una foto de tu mesa de trabajo']],
};

// ---------- juegos ----------
export const PRUEBAS = {
  quiz: { name: 'Pregunta', desc: 'Con respuesta correcta. Cuenta la rapidez.', regla: 'Cuanto antes aciertes, más puntos' },
  pulsador: { name: 'Pulsador', desc: 'El más rápido pulsa y responde en voz alta. Tú decides si vale.', regla: 'Pulsa el primero y responde en voz alta' },
  numero: { name: 'A ojo', desc: 'Una cifra. Gana quien más se acerque.', regla: 'Gana quien más se acerque' },
  orden: { name: 'Pon orden', desc: 'Colocar de tres a cinco cosas en su orden.', regla: 'Toca las opciones en el orden correcto' },
  bingo: { name: 'Bingo', desc: 'De números, de canciones o con vuestras palabras. Un cartón distinto en cada móvil.', regla: 'Marca en tu cartón lo que vaya saliendo' },
  poll: { name: 'Votación', desc: 'Sin respuesta correcta: a ver qué vota la sala.', regla: 'No hay respuesta mala: vota' },
  union: { name: 'Haz piña', desc: 'Sin hablar, contesta lo mismo que tu equipo. Cuantos más coincidáis, más puntos.', regla: 'Sin hablar: elige lo que creas que elegirá tu equipo' },
  nube: { name: 'Nube de palabras', desc: 'Una palabra cada uno. Las repetidas crecen.', regla: 'Una o dos palabras' },
  text: { name: 'Respuesta libre', desc: 'Frases cortas que salen juntas en pantalla.', regla: 'Escribe lo que quieras' },
  reto: { name: 'Reto por equipos', desc: 'Mímica, relevos y juegos de pie. La pantalla lleva las reglas, el turno, el tiempo y los puntos.', regla: 'Se juega de pie, con tu equipo' },
  slide: { name: 'Foto o mensaje', desc: 'Una pausa para enseñar algo.', regla: '' },
};
// Los tres bingos: qué sale, cómo se llama y cómo se cuenta. Los eventos antiguos no llevan modo y son musicales.
export const BINGOS = {
  numeros: { name: 'De números', title: 'Bingo', uno: 'Bola', otra: 'Siguiente bola', primera: 'Primera bola', plural: 'bolas', regla: 'Marca en tu cartón los números que salgan', falso: 'Has marcado algún número que todavía no ha salido' },
  palabras: { name: 'Con vuestras palabras', title: 'Bingo de palabras', uno: 'Palabra', otra: 'Siguiente palabra', primera: 'Primera palabra', plural: 'palabras', regla: 'Marca en tu cartón lo que vaya saliendo', falso: 'Has marcado algo que todavía no ha salido' },
  musica: { name: 'Musical', title: 'Bingo musical', uno: 'Canción', otra: 'Siguiente canción', primera: 'Primera canción', plural: 'canciones', regla: 'Marca las canciones que reconozcas', falso: 'Has marcado alguna canción que todavía no ha sonado' },
};
export const bingoDe = (it) => BINGOS[it?.modo] || BINGOS.musica;
// ---------- sonido ----------
export const MUSICAS = { concurso: 'De concurso', fiesta: 'De fiesta', elegante: 'Elegante', noche: 'Nocturna' };
export const musicaDe = (sound, look) => (Object.hasOwn(MUSICAS, sound?.style || '') ? sound.style : (TEMAS[look?.theme] || TEMAS.pina).musica);
export const REACCIONES = ['👏', '😂', '❤️', '🔥'];

// ---------- temas ----------
const PALETA = [['#cf3420', '#ffffff'], ['#2458e6', '#ffffff'], ['#f6c90e', '#10231c'], ['#f5a9c5', '#10231c']];
export const TEMAS = {
  pina: { name: 'Piña', desc: 'La de la casa', musica: 'concurso', letra: 'archivo', deco: 'pina', fondo: '#0c3a2d', fondo2: '#14523f', texto: '#ffffff', acento: '#f6c90e', r: PALETA },
  jardin: { name: 'Jardín', desc: 'Bodas de día', musica: 'elegante', letra: 'bodoni', deco: 'hojas', fondo: '#eaf0ea', fondo2: '#d6e2d8', texto: '#4a1a2c', acento: '#8c2f4b', r: [['#8c2f4b', '#ffffff'], ['#3f6b57', '#ffffff'], ['#e8c4b8', '#4a1a2c'], ['#b9cfe0', '#1e2f40']] },
  gala: { name: 'Gala', desc: 'Bodas de noche', musica: 'elegante', letra: 'bodoni', deco: 'marco', fondo: '#12263a', fondo2: '#1d3a55', texto: '#f7f3ea', acento: '#dfc48a', r: [['#dfc48a', '#12263a'], ['#7fa8c9', '#0c1b2a'], ['#f7f3ea', '#12263a'], ['#a8485a', '#ffffff']] },
  confeti: { name: 'Confeti', desc: 'Cumpleaños', musica: 'fiesta', letra: 'shrikhand', deco: 'confeti', fondo: '#ffe15a', fondo2: '#ffd21f', texto: '#3b1258', acento: '#d81e6b', r: [['#d81e6b', '#ffffff'], ['#3b1258', '#ffffff'], ['#0a7a83', '#ffffff'], ['#ffffff', '#3b1258']] },
  noche: { name: 'Noche', desc: 'Despedidas y pubs', musica: 'noche', letra: 'condensada', deco: 'focos', fondo: '#2b0f3f', fondo2: '#431a60', texto: '#ffffff', acento: '#ff8a5c', r: [['#ff8a5c', '#2b0f3f'], ['#66d9c2', '#17302b'], ['#ffd9f0', '#2b0f3f'], ['#7a4bff', '#ffffff']] },
  verbena: { name: 'Verbena', desc: 'Fiestas del pueblo', musica: 'fiesta', letra: 'bowlby', deco: 'banderines', fondo: '#b3261e', fondo2: '#8f1a14', texto: '#ffffff', acento: '#ffcf33', r: [['#ffcf33', '#4a0d08'], ['#14508c', '#ffffff'], ['#ffffff', '#7a140e'], ['#1d6b46', '#ffffff']] },
  oficina: { name: 'Oficina', desc: 'Empresas', musica: 'concurso', letra: 'normal', deco: 'bloques', fondo: '#f4f6f9', fondo2: '#e2e8f1', texto: '#152238', acento: '#1f4fd1', r: [['#1f4fd1', '#ffffff'], ['#0e7a6b', '#ffffff'], ['#f2b632', '#152238'], ['#c23b5a', '#ffffff']] },
};
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const HEX = /^#[0-9a-f]{6}$/i;

// Un acento casi igual que el fondo haría desaparecer botones y reloj: se acerca al color del texto lo justo para que se vea.
function visible(hex, t) {
  let out = hex;
  for (let k = 1; k <= 10 && contraste(out, t.fondo) < 1.6; k++) out = `#${[1, 3, 5].map((i) => { const a = parseInt(hex.slice(i, i + 2), 16), b = parseInt(t.texto.slice(i, i + 2), 16); return Math.round(a + (b - a) * k / 10).toString(16).padStart(2, '0'); }).join('')}`;
  return out;
}

// Variables CSS de un evento. El texto siempre se lee, sea cual sea el color que elija el cliente.
export function variables(look = {}) {
  const t = TEMAS[look.theme] || TEMAS.pina;
  const acento = visible(HEX.test(look.accent || '') ? look.accent : t.acento, t);
  const v = {
    '--fondo': t.fondo, '--fondo2': t.fondo2, '--texto': t.texto, '--acento': acento,
    '--sobre-acento': contraste(acento, '#ffffff') >= contraste(acento, '#10231c') ? '#ffffff' : '#10231c',
    '--acento-texto': contraste(acento, t.fondo) >= 3.2 ? acento : t.texto,
  };
  t.r.forEach(([bg, fg], i) => { v[`--r${i}`] = bg; v[`--s${i}`] = fg; });
  return v;
}
