const q = (text, options, correct, extra) => ({ type: 'quiz', text, options, correct, time: 20, ...extra });
const poll = (text, options) => ({ type: 'poll', text, options, time: 20 });
const open = (text) => ({ type: 'text', text, time: 60 });
const sample = { sample: true };

export const SONGS = [
  'Mi gran noche – Raphael', 'La Macarena – Los del Río', 'Bailar pegados – Sergio Dalma', 'Devuélveme a mi chica – Hombres G',
  'Chiquilla – Seguridad Social', 'Chica de ayer – Nacha Pop', 'Maldito duende – Héroes del Silencio', 'Mujer contra mujer – Mecano',
  'Escuela de calor – Radio Futura', 'Insurrección – El Último de la Fila', 'Corazón partío – Alejandro Sanz', 'La flaca – Jarabe de Palo',
  'Aserejé – Las Ketchup', 'Colgando en tus manos – Carlos Baute y Marta Sánchez', 'Livin’ la vida loca – Ricky Martin', 'Bailando – Enrique Iglesias',
  'Waka Waka – Shakira', 'Gasolina – Daddy Yankee', 'Dragostea din tei – O-Zone', 'Dancing Queen – ABBA',
  'Billie Jean – Michael Jackson', 'Don’t Stop Me Now – Queen', 'Wannabe – Spice Girls', 'Livin’ on a Prayer – Bon Jovi',
  'Girls Just Want to Have Fun – Cyndi Lauper', 'I Will Survive – Gloria Gaynor', 'Sweet Caroline – Neil Diamond', 'Take On Me – a-ha',
  'Uptown Funk – Mark Ronson y Bruno Mars', 'La Bamba – Ritchie Valens',
];

export function template(kind, who) {
  if (kind === 'bar') return [
    q('¿Cuál es la capital de Australia?', ['Sídney', 'Canberra', 'Melbourne', 'Perth'], 1),
    q('¿En qué ciudad está el Museo Guggenheim que diseñó Frank Gehry en España?', ['Bilbao', 'Valencia', 'Málaga', 'Santander'], 0),
    q('¿Cuántos corazones tiene un pulpo?', ['Uno', 'Dos', 'Tres', 'Ocho'], 2),
    q('¿Quién pintó «Las meninas»?', ['Goya', 'El Greco', 'Murillo', 'Velázquez'], 3),
    q('¿Qué fruta se machaca para hacer guacamole?', ['Aguacate', 'Lima', 'Pepino', 'Kiwi'], 0),
    q('¿En qué año ganó España su primer Mundial masculino de fútbol?', ['2006', '2008', '2010', '2012'], 2),
    q('¿Qué planeta está más cerca del Sol?', ['Venus', 'Mercurio', 'Marte', 'La Tierra'], 1),
    poll('¿De qué va la próxima ronda?', ['Cine', 'Música', 'Deportes', 'Cotilleos']),
    { type: 'bingo', text: 'Bingo musical', songs: SONGS },
  ];
  if (kind === 'empresa') return [
    poll('¿Cómo llegas hoy?', ['A tope', 'Con un café', 'Con dos cafés', 'No preguntes']),
    open('Describe tu semana con el título de una película'),
    poll('¿Cuál es la mejor hora para una reunión?', ['A primera hora', 'Antes de comer', 'Después de comer', 'Que sea un correo']),
    q('¿Quién de vosotros ha vivido en más ciudades?', ['Persona 1', 'Persona 2', 'Persona 3', 'Persona 4'], 0, sample),
    q('Dos verdades y una mentira: ¿cuál es la mentira?', ['Afirmación 1', 'Afirmación 2', 'Afirmación 3'], 2, sample),
    open('Da las gracias a alguien del equipo y cuenta por qué'),
  ];
  const w = who || 'los protagonistas';
  return [
    q(`¿Cómo empezó la historia de ${w}?`, ['En una fiesta', 'En el trabajo', 'Por una app', 'Por un amigo'], 0, sample),
    q(`¿Cuál fue el primer viaje de ${w}?`, ['Destino 1', 'Destino 2', 'Destino 3', 'Destino 4'], 0, sample),
    q(`La manía de ${w} que conoce toda la sala`, ['Manía 1', 'Manía 2', 'Manía 3', 'Manía 4'], 0, sample),
    poll('¿Quién va a cerrar la pista de baile?', ['La familia', 'Los del cole', 'Los del trabajo', 'El DJ, a solas']),
    open(`Un consejo para ${w}, en una frase`),
  ];
}
