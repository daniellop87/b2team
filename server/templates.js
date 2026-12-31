const q = (text, options, correct, extra) => ({ type: 'quiz', text, options, correct, ...extra });
const poll = (text, options) => ({ type: 'poll', text, options });
const union = (text, options) => ({ type: 'union', text, options });
const near = (text, answer, unit, extra) => ({ type: 'numero', text, answer, unit, ...extra });
const order = (text, options, extra) => ({ type: 'orden', text, options, ...extra });
const buzz = (text, answer, extra) => ({ type: 'pulsador', text, answer, ...extra });
const cloud = (text) => ({ type: 'nube', text });
const open = (text) => ({ type: 'text', text });
const sample = { sample: true }, double = { double: true };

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
  const w = who || 'los protagonistas', [a, b] = (who || '').split(/\s+(?:y|e|&)\s+/);
  switch (kind) {
    case 'bar': return [
      q('¿Cuál es la capital de Australia?', ['Sídney', 'Canberra', 'Melbourne', 'Perth'], 1),
      q('¿Cuántos corazones tiene un pulpo?', ['Uno', 'Dos', 'Tres', 'Ocho'], 2),
      near('¿Cuántas teclas tiene un piano de cola moderno?', 88, 'teclas'),
      order('Ordena estos inventos, del más antiguo al más reciente', ['La imprenta de Gutenberg', 'La máquina de vapor de Watt', 'El teléfono', 'La televisión']),
      buzz('Suena una canción: ¿título y artista?', 'La que tú pongas'),
      q('¿Quién pintó «Las meninas»?', ['Goya', 'El Greco', 'Murillo', 'Velázquez'], 3, double),
      poll('¿De qué va la próxima ronda?', ['Cine', 'Música', 'Deportes', 'Cotilleos']),
      { type: 'bingo', text: 'Bingo musical', songs: SONGS },
    ];
    case 'empresa': return [
      poll('¿Cómo llegas hoy?', ['A tope', 'Con un café', 'Con dos cafés', 'No preguntes']),
      cloud('Una palabra para describir a este equipo'),
      open('Describe tu semana con el título de una película'),
      near('¿Cuántos años sumamos entre todos en la empresa?', null, 'años', sample),
      q('Dos verdades y una mentira: ¿cuál es la mentira?', ['Afirmación 1', 'Afirmación 2', 'Afirmación 3'], 2, sample),
      order('Ordena los hitos de la empresa, del primero al último', ['Hito 1', 'Hito 2', 'Hito 3'], sample),
      union('¿Qué pedimos para compartir?', ['Croquetas', 'Bravas', 'Calamares', 'Tortilla']),
      poll('¿Cuál es la mejor hora para una reunión?', ['A primera hora', 'Antes de comer', 'Después de comer', 'Que sea un correo']),
      open('Da las gracias a alguien del equipo y cuenta por qué'),
    ];
    case 'boda': return [
      q(`¿Cómo empezó la historia de ${w}?`, ['En una fiesta', 'En el trabajo', 'Por una app', 'Por un amigo'], 0, sample),
      poll('¿Quién dijo «te quiero» primero?', a && b ? [a, b] : ['Uno', 'La otra parte', 'Los dos a la vez']),
      near('¿Cuántos días han pasado desde su primera cita?', null, 'días', sample),
      q('¿A quién le toca siempre bajar la basura?', a && b ? [a, b] : ['Persona 1', 'Persona 2'], 0, sample),
      order('Ordena sus viajes, del primero al último', ['Destino 1', 'Destino 2', 'Destino 3', 'Destino 4'], sample),
      buzz('Tararead su canción. ¿Cuál es?', '', sample),
      cloud(`${w}, en una palabra`),
      open(`Un consejo para ${w}, en una frase`),
    ];
    case 'cumple': return [
      q(`¿Qué quería ser ${w} de mayor?`, ['Astronauta', 'Futbolista', 'Veterinaria', 'Estrella del pop'], 0, sample),
      q(`¿Cuántos años tiene ${w} en esta foto?`, ['3', '5', '7', '9'], 0, { ...sample, unveil: true }),
      near(`¿Cuántas velas soplarán ${w} y sus padres entre todos?`, null, 'velas', sample),
      q(`Verdad o mentira: ${w} suspendió Educación Física`, ['Verdad', 'Mentira'], 0, sample),
      poll('¿Quién va a cerrar la pista de baile?', ['La familia', 'Los del cole', 'Los del trabajo', 'El DJ, a solas']),
      cloud(`${w}, en una palabra`),
      open(`Tu mejor recuerdo con ${w}`),
    ];
    default: return [
      q(`Verdad o mentira: ${w} ha perdido las llaves en una fiesta`, ['Verdad', 'Mentira'], 0, sample),
      poll('¿Quién es más probable que pierda el móvil esta noche?', [w, 'Quien organiza esto', 'La persona más formal', 'Quien lee esto']),
      near(`¿Cuántas veces ha dicho ${w} «la última y nos vamos»?`, null, 'veces', sample),
      buzz(`Una frase típica de ${w}. El más rápido la imita`, 'Decide la sala'),
      order(`Ordena los trabajos de ${w}, del primero al último`, ['Trabajo 1', 'Trabajo 2', 'Trabajo 3'], sample),
      cloud(`${w}, en una palabra`),
      open(`Un consejo de matrimonio para ${w}`),
    ];
  }
}

// ---------- biblioteca de preguntas listas ----------
const RETOS = [
  { type: 'reto', text: 'Mímica de películas', rules: 'Una persona del equipo sale y hace la película con gestos, sin hablar. Su equipo la adivina. Una película tras otra, hasta que se acabe el tiempo.', script: 'Enseña la tarjeta de tu móvil solo a quien hace la mímica.', time: 60, points: 200,
    cards: ['Titanic', 'Tiburón', 'El rey león', 'Parque Jurásico', 'Rocky', 'Star Wars', 'Spiderman', 'Piratas del Caribe', 'Harry Potter', 'Frozen', 'El exorcista', 'Buscando a Nemo', 'Toy Story', 'King Kong', 'Dirty Dancing', 'Gladiator', 'E. T.', 'Mary Poppins', 'Superman', 'Matrix', 'Grease', 'Pinocho', 'Ghost', 'Cazafantasmas', 'La bella y la bestia', 'Shrek', 'Ratatouille', 'El planeta de los simios', 'Solo en casa', 'Los pájaros'] },
  { type: 'reto', text: 'Tararea la canción', rules: 'Una persona del equipo tararea la canción sin decir la letra. Su equipo tiene que acertar el título.', script: 'Enseña la tarjeta de tu móvil solo a quien tararea.', time: 60, points: 200, cards: SONGS },
  { type: 'reto', text: 'Dilo sin decirlo', rules: 'Una persona explica la palabra a su equipo sin decirla y sin las palabras prohibidas de la tarjeta.', script: 'Enseña tu móvil a quien explica. Si se le escapa una palabra prohibida, toca «Pasar».', time: 60, points: 200,
    cards: ['Playa (sin mar, arena ni sol)', 'Pizza (sin comida, Italia ni queso)', 'Boda (sin casarse, novia ni iglesia)', 'Fútbol (sin balón, gol ni equipo)', 'Café (sin taza, desayuno ni leche)', 'Móvil (sin llamar, teléfono ni pantalla)', 'Navidad (sin diciembre, árbol ni regalos)', 'Médico (sin enfermo, hospital ni bata)', 'Avión (sin volar, aeropuerto ni viaje)', 'Tortilla (sin huevo, patata ni cebolla)', 'Perro (sin animal, ladrar ni mascota)', 'Paraguas (sin lluvia, mojarse ni abrir)', 'Dentista (sin muela, boca ni diente)', 'Siesta (sin dormir, sofá ni tarde)', 'Playlist (sin música, canción ni lista)', 'Gimnasio (sin deporte, pesas ni sudar)', 'Reloj (sin hora, tiempo ni muñeca)', 'Resaca (sin beber, alcohol ni cabeza)', 'Suegra (sin madre, familia ni pareja)', 'Karaoke (sin cantar, micro ni canción)'] },
  { type: 'reto', text: 'Dibuja y adivina', rules: 'Una persona dibuja lo que pone en la tarjeta, sin letras ni números. Su equipo lo adivina.', script: 'Hace falta papel grande y rotulador. Enseña la tarjeta solo a quien dibuja.', time: 90, points: 200,
    cards: ['Un astronauta', 'Una mudanza', 'Un karaoke', 'Un camello', 'Un atasco', 'Una sirena', 'Un dentista', 'Una paella', 'Un volcán', 'Una boda', 'Un pirata', 'Una tormenta', 'Un pulpo', 'Una montaña rusa', 'Un vampiro', 'Un camping', 'Una bruja', 'Un partido de tenis', 'Un cocodrilo', 'La torre Eiffel'] },
  { type: 'reto', text: '¡Busca y corre!', rules: 'Cuando salga el objeto en la pantalla, traedlo al centro. Gana el primer equipo que llegue con él.', script: 'Deja libre el centro de la sala. Al llegar el primero, para el tiempo y súmale un punto. «Otra ronda» saca otro objeto.', time: 45, points: 300, together: true, visible: true,
    cards: ['Algo rojo', 'Unas gafas de sol', 'Un calcetín', 'Una moneda de 20 céntimos', 'Un pintalabios', 'Una servilleta doblada en triángulo', 'Un cinturón', 'Un tique de compra', 'Tres relojes', 'Un zapato del 43', 'Una foto de un perro en el móvil', 'Un bolígrafo que funcione', 'Dos personas que cumplan años el mismo mes', 'Unas llaves con llavero'] },
  { type: 'reto', text: 'Relevos con cuchara', rules: 'Por relevos: llevad la pelota en la cuchara hasta la meta y volved. Si se cae, se empieza ese tramo. Gana el primer equipo que termine.', script: 'Hacen falta una cuchara y una pelota de pimpón por equipo. Marca la salida y la meta con sillas.', time: 180, points: 1000, together: true },
  { type: 'reto', text: 'La torre más alta', rules: 'Levantad la torre más alta que podáis con los vasos. Tiene que aguantar en pie cuando se acabe el tiempo.', script: 'Reparte los mismos vasos de plástico a cada equipo, unos 20.', time: 120, points: 1000, together: true },
];
const JUNTOS = [
  { type: 'reto', text: '¿Qué tenemos en común?', rules: 'Encontrad cinco cosas que tengáis en común todos los del equipo y que no se vean a simple vista. Gana el primer equipo que las tenga.', script: 'Cuando un equipo levante la mano, para el tiempo y que las lea en voz alta. Si valen, súmale un punto.', time: 180, points: 1000, together: true },
  { type: 'reto', text: 'Contad hasta veinte', rules: 'Contad en voz alta hasta veinte, un número cada persona y sin acordar turnos. Si dos habláis a la vez, se empieza de cero.', script: 'Que cierren los ojos: es más difícil y más divertido. Si llegan a veinte, toca «¡Conseguido!».', time: 90, points: 1000 },
  { type: 'reto', text: 'En fila y sin hablar', rules: 'Sin decir ni una palabra, poneos en fila por el día de vuestro cumpleaños, de enero a diciembre. Gana el primer equipo que acierte.', script: 'Para el tiempo cuando un equipo levante la mano y que diga cada uno su fecha. Si alguien está mal, siguen jugando los demás.', time: 180, points: 1000, together: true },
  { type: 'reto', text: 'La estatua', rules: 'Entre todo el equipo, formad con el cuerpo lo que sale en la pantalla. Tenéis que participar todos.', script: 'Al acabar el tiempo, que se queden quietos. Dale el punto a la estatua que más te guste.', time: 45, points: 500, together: true, visible: true,
    cards: ['Una piña', 'Un barco', 'La torre Eiffel', 'Un helicóptero', 'Un dragón', 'Una moto', 'Un castillo', 'Un pulpo', 'Una fuente', 'Un tren'] },
  { type: 'reto', text: 'Dibujo a ciegas', rules: 'Una persona describe el dibujo sin decir qué es. El resto del equipo lo dibuja en el mismo papel, turnándose el rotulador. Vale si se reconoce.', script: 'Enseña la tarjeta solo a quien describe. Hacen falta papel y un rotulador por equipo.', time: 90, points: 300,
    cards: ['Un gato con sombrero', 'Una casa con piscina', 'Un robot bailando', 'Un pez en bicicleta', 'Una vaca en la luna', 'Un pirata comiendo un helado', 'Un árbol con gafas', 'Un elefante con paraguas'] },
  { type: 'reto', text: 'Busca a alguien que…', rules: 'Traed al centro a una persona de otro equipo que cumpla lo que sale en la pantalla. Gana el primer equipo que la encuentre.', script: 'Al llegar la primera pareja, para el tiempo, que lo cuente y súmale un punto. «Otra ronda» saca otra tarjeta.', time: 60, points: 300, together: true, visible: true,
    cards: ['Hable tres idiomas', 'Toque un instrumento', 'Haya vivido en otro país', 'Tenga más de tres hermanos', 'No tome café', 'Haya corrido una carrera', 'Sepa hacer pan', 'Cumpla años este mes', 'Haya salido en la tele', 'Tenga un animal que no sea perro ni gato', 'Haya trabajado de camarero o camarera', 'Sepa silbar con los dedos'] },
  { type: 'reto', text: 'La torre de papel', rules: 'Levantad la torre más alta que podáis solo con folios. Se pueden doblar y rasgar, pero no pegar. Tiene que aguantar en pie al acabar el tiempo.', script: 'Reparte diez folios a cada equipo. Al acabar, mide las torres y dale el punto a la más alta.', time: 300, points: 1000, together: true },
  { type: 'reto', text: 'Espaguetis y una nube', rules: 'Construid la estructura más alta que se sostenga sola, con la nube de azúcar entera en lo alto.', script: 'Por equipo: 20 espaguetis, un metro de cinta adhesiva, un metro de cuerda y una nube de azúcar. Mejor de cuatro a seis personas. Avisa cuando quede poco: la nube pesa más de lo que parece.', time: 600, points: 2000, together: true },
  { type: 'reto', text: 'La vara que flota', rules: 'Poneos en dos filas y sujetad la vara con los dedos índices estirados. Bajadla hasta el suelo sin que nadie despegue el dedo. Si alguien lo despega, se empieza de nuevo.', script: 'Hace falta una vara larga y ligera por turno, y de 6 a 14 personas. Parece fácil, pero la vara tiende a subir.', time: 180, points: 1000 },
  { type: 'reto', text: 'El nudo humano', rules: 'En círculo, dad cada mano a una persona distinta que no tengáis al lado. Deshaced el nudo sin soltaros.', script: 'De 7 a 12 personas por círculo. Se puede girar la mano, pero no soltarla. Que nadie tire: si alguien está incómodo, se suelta y sigue. Dale el punto al primero que lo deshaga.', time: 300, points: 1000, together: true },
  { type: 'reto', text: 'Campo de minas', rules: 'Una persona cruza la sala con los ojos cerrados. Su equipo la guía solo con la voz. Si toca un obstáculo, vuelve a empezar.', script: 'Reparte por el suelo vasos de plástico o cojines, nada con lo que se pueda tropezar. Acompaña a quien cruza. Cada persona que llega es un acierto.', time: 120, points: 500 },
  { type: 'reto', text: 'La historia de una palabra', rules: 'Contad una historia entre todos, diciendo una sola palabra cada persona. Tiene que tener sentido y acabar antes de que se termine el tiempo.', script: 'La pantalla enseña cómo empieza. Si la historia llega al final, toca «¡Conseguido!».', time: 60, points: 500, visible: true,
    cards: ['Aquel lunes, la jefa…', 'Nadie sabía por qué el ascensor…', 'En el fondo de la nevera…', 'El día que se fue la luz…', 'Todo empezó con un correo…', 'La maleta que no era nuestra…'] },
  { type: 'reto', text: 'Preséntalo sin saber nada', rules: 'Una persona del equipo presenta en serio lo que sale en la pantalla, como si llevara años trabajando en ello. Gana la que más convenza.', script: 'Cuando acabe cada turno, que la sala aplauda. Con más aplausos, dale el punto con los botones del marcador.', time: 60, points: 500, visible: true,
    cards: ['Un paraguas para peces', 'La reunión de cinco segundos', 'Una silla que da consejos', 'Zapatos para trabajar tumbado', 'Un café que se bebe mañana', 'La grapadora inteligente', 'Vacaciones en la fotocopiadora', 'Un despertador que pide perdón'] },
  { type: 'reto', text: 'Torneo de piedra, papel o tijera', rules: 'Jugad contra gente de otros equipos. Quien pierde se pone detrás de quien le ha ganado y le anima. Al final quedan dos filas y una gran final.', script: 'Sirve para mucha gente a la vez y no hace falta nada. El punto es para el equipo de quien gane la final.', time: 180, points: 1000, together: true },
  order('Os habéis quedado en la Luna. ¿Qué es más importante para sobrevivir? De más a menos, según la NASA', ['Botellas de oxígeno', 'Agua', 'Comida concentrada', 'Cuerda de nailon', 'Una caja de cerillas']),
  union('Elegid el mismo color', ['Rojo', 'Azul', 'Verde', 'Amarillo']),
  union('¿Qué pedimos para compartir?', ['Croquetas', 'Bravas', 'Calamares', 'Tortilla']),
  union('Si nos perdemos, ¿dónde nos esperamos?', ['En la puerta', 'En la barra', 'En el baño', 'Donde lo dejamos']),
  union('A una isla desierta nos llevamos…', ['Un cuchillo', 'Una cuerda', 'Un mechero', 'Una guitarra']),
  union('Nos toca un premio entre todos. ¿Qué hacemos?', ['Un viaje', 'Una cena', 'Repartirlo', 'Otra fiesta']),
];
const bingo = (text, songs) => ({ type: 'bingo', text, modo: 'palabras', songs });
const OFICINA = ['¿Se me oye?', 'Estás en silencio', 'Lo vemos en otra reunión', 'Te lo paso por correo', 'Para ayer', 'Es solo un momento', 'La impresora no va', '¿Quién ha dejado la taza?', 'Lo hablamos con un café', 'Comparto pantalla', 'Le doy una vuelta', 'A primera hora', 'Se ha caído la red', 'Estoy en otra llamada', 'Lo dejo por escrito', '¿Has probado a reiniciar?', 'Por alusiones', 'Cambio de última hora', 'Mañana sin falta', 'Eso siempre se ha hecho así', 'Una reunión corta', 'La contraseña ha caducado', 'Quedan cinco minutos', 'Feliz viernes'];
const BODA = ['El primer baile', 'Una abuela bailando', 'Corbata en la cabeza', 'Alguien llora', '¡Que se besen!', 'Un brindis largo', 'Zapatos en la mano', 'El tío de los chistes', 'La conga', 'Foto con filtro', 'El ramo por los aires', 'Se acaba el jamón', 'Un vals', 'Alguien pide otra', 'El cuñado al micrófono', 'Un niño dormido', 'Foto de grupo', '«Paquito el Chocolatero»', 'Los del cole', 'Un discurso con papel'];
export const PACKS = [
  { id: 'bingos', name: 'Bingos', for: ['bar', 'empresa', 'cumple', 'boda', 'despedida'], items: [{ type: 'bingo', text: 'Bingo', modo: 'numeros' }, bingo('Bingo de la oficina', OFICINA), bingo('Bingo de la boda', BODA), { type: 'bingo', text: 'Bingo musical', songs: SONGS }] },
  { id: 'juntos', name: 'Para hacer equipo', for: ['empresa', 'cumple', 'despedida', 'boda', 'bar'], items: JUNTOS },
  { id: 'retos', name: 'Retos por equipos', for: ['cumple', 'despedida', 'empresa', 'boda'], items: RETOS },
  { id: 'general', name: 'Cultura general', for: ['bar', 'empresa', 'cumple', 'despedida'], items: [
    q('¿Qué planeta está más cerca del Sol?', ['Venus', 'Mercurio', 'Marte', 'La Tierra'], 1),
    q('¿Cuál es el océano más grande?', ['Atlántico', 'Índico', 'Pacífico', 'Ártico'], 2),
    q('¿Cuál es el símbolo químico del oro?', ['Or', 'Au', 'Ag', 'Go'], 1),
    q('¿Cuántos lados tiene un heptágono?', ['Seis', 'Siete', 'Ocho', 'Nueve'], 1),
    q('¿En qué año llegó el ser humano a la Luna?', ['1965', '1969', '1972', '1975'], 1),
    q('¿Quién escribió «La casa de Bernarda Alba»?', ['Antonio Machado', 'Federico García Lorca', 'Miguel Delibes', 'Rafael Alberti'], 1),
    near('¿En qué año cayó el Muro de Berlín?', 1989, ''),
    order('Ordena de menor a mayor tamaño', ['La Luna', 'Marte', 'La Tierra', 'Júpiter']),
  ] },
  { id: 'espana', name: 'España', for: ['bar', 'empresa', 'cumple'], items: [
    q('¿En qué ciudad está el Museo Guggenheim que diseñó Frank Gehry en España?', ['Bilbao', 'Valencia', 'Málaga', 'Santander'], 0),
    q('¿Cuál es el río más largo que discurre entero por España?', ['Tajo', 'Ebro', 'Duero', 'Guadalquivir'], 1),
    q('¿En qué isla está el Teide?', ['Gran Canaria', 'La Palma', 'Tenerife', 'Lanzarote'], 2),
    q('¿En qué ciudad se celebran los Sanfermines?', ['Logroño', 'Pamplona', 'Vitoria', 'Zaragoza'], 1),
    q('¿Cuál de estas provincias no tiene mar?', ['Huelva', 'Jaén', 'Castellón', 'Lugo'], 1),
    near('¿Cuántas provincias tiene España?', 50, 'provincias'),
    order('Ordena de norte a sur', ['Santander', 'Madrid', 'Córdoba', 'Cádiz']),
  ] },
  { id: 'cine', name: 'Cine y series', for: ['bar', 'cumple', 'despedida', 'empresa'], items: [
    q('¿Quién dirigió «Volver»?', ['Alejandro Amenábar', 'Pedro Almodóvar', 'Icíar Bollaín', 'Álex de la Iglesia'], 1),
    q('¿Cómo se llama el león protagonista de «El rey león»?', ['Mufasa', 'Scar', 'Simba', 'Kion'], 2),
    q('En «La casa de papel», ¿qué usan los atracadores como nombre?', ['Colores', 'Ciudades', 'Planetas', 'Números'], 1),
    q('¿Qué actor es Jack en «Titanic»?', ['Brad Pitt', 'Leonardo DiCaprio', 'Matt Damon', 'Johnny Depp'], 1),
    q('¿De qué color es la pastilla que se toma Neo en «Matrix»?', ['Azul', 'Roja', 'Verde', 'Blanca'], 1),
    order('Ordena por fecha de estreno', ['Tiburón', 'E. T.', 'Parque Jurásico', 'Avatar']),
    near('¿En qué año se estrenó «Titanic» en Estados Unidos?', 1997, ''),
  ] },
  { id: 'deporte', name: 'Deportes', for: ['bar', 'empresa', 'despedida'], items: [
    q('¿En qué año ganó España su primer Mundial masculino de fútbol?', ['2006', '2008', '2010', '2012'], 2),
    q('¿Cuántos jugadores por equipo hay en la pista en un partido de baloncesto?', ['Cuatro', 'Cinco', 'Seis', 'Siete'], 1),
    q('¿En qué ciudad se juega Roland Garros?', ['Londres', 'París', 'Madrid', 'Nueva York'], 1),
    q('¿Qué ciudad española organizó unos Juegos Olímpicos de verano?', ['Madrid', 'Sevilla', 'Barcelona', 'Valencia'], 2),
    near('¿Cuántos minutos dura un partido de balonmano, sin contar descansos?', 60, 'minutos'),
    order('Ordena estos Juegos Olímpicos, del más antiguo al más reciente', ['Los de Barcelona', 'Los de Sídney', 'Los de Pekín', 'Los de Río de Janeiro']),
  ] },
  { id: 'comida', name: 'Comer y beber', for: ['bar', 'boda', 'cumple', 'empresa'], items: [
    q('¿Qué fruta se machaca para hacer guacamole?', ['Aguacate', 'Lima', 'Pepino', 'Kiwi'], 0),
    q('¿De qué se hace el tofu?', ['Trigo', 'Soja', 'Arroz', 'Garbanzo'], 1),
    q('¿Qué especia da color al arroz de la paella?', ['Comino', 'Canela', 'Azafrán', 'Clavo'], 2),
    q('¿Qué lleva un gazpacho andaluz clásico?', ['Tomate', 'Calabaza', 'Zanahoria', 'Espárrago'], 0),
    q('¿De qué país es originario el sushi que comemos hoy?', ['China', 'Tailandia', 'Japón', 'Corea'], 2),
  ] },
  { id: 'musica', name: 'Música', for: ['bar', 'cumple', 'despedida', 'boda'], items: [
    q('¿De qué país es ABBA?', ['Noruega', 'Suecia', 'Dinamarca', 'Países Bajos'], 1),
    q('¿Quién cantaba en Queen?', ['David Bowie', 'Freddie Mercury', 'Mick Jagger', 'Elton John'], 1),
    q('¿Cuántas cuerdas tiene una guitarra española normal?', ['Cuatro', 'Cinco', 'Seis', 'Siete'], 2),
    q('¿Quién canta «Mi gran noche»?', ['Julio Iglesias', 'Raphael', 'Camilo Sesto', 'Nino Bravo'], 1),
    q('¿De qué ciudad eran los Beatles?', ['Londres', 'Mánchester', 'Liverpool', 'Leeds'], 2),
    buzz('Suena una canción: ¿título y artista?', 'La que tú pongas'),
  ] },
  { id: 'hielo', name: 'Romper el hielo', for: ['empresa', 'boda', 'cumple', 'despedida', 'bar'], items: [
    poll('¿Playa o montaña?', ['Playa', 'Montaña', 'Sofá']),
    poll('La tortilla de patatas, ¿cómo?', ['Con cebolla', 'Sin cebolla']),
    poll('Un superpoder para mañana', ['Volar', 'Ser invisible', 'Parar el tiempo', 'No madrugar']),
    cloud('¿Dónde te irías ahora mismo?'),
    open('¿Qué canción te levanta siempre?'),
    open('El peor regalo que te han hecho'),
  ] },
  { id: 'equipo', name: 'Trabajo en equipo', for: ['empresa'], items: [
    cloud('Un compañero ideal es…'),
    poll('Si esta semana fuera el tiempo, sería…', ['Sol', 'Nubes y claros', 'Tormenta', 'Niebla']),
    poll('¿Qué nos vendría mejor?', ['Menos reuniones', 'Más foco', 'Más contacto', 'Mejor café']),
    open('Una cosa que deberíamos dejar de hacer'),
    open('Algo que ha salido bien este mes'),
  ] },
  { id: 'pareja', name: 'La pareja', for: ['boda', 'despedida'], items: [
    q('¿Quién cocina mejor?', ['Persona 1', 'Persona 2'], 0, sample),
    q('¿Quién tarda más en arreglarse?', ['Persona 1', 'Persona 2'], 0, sample),
    q('¿Quién conduce en los viajes largos?', ['Persona 1', 'Persona 2'], 0, sample),
    q('¿Dónde fue la pedida?', ['Lugar 1', 'Lugar 2', 'Lugar 3', 'Lugar 4'], 0, sample),
    near('¿Cuántos invitados hay hoy aquí?', null, 'invitados', sample),
    open('¿Qué estarán haciendo dentro de diez años?'),
  ] },
];
