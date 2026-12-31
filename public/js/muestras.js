// Escenas de ejemplo para la web: usan la pantalla de verdad, con datos inventados que se ven como ejemplo.
import { TIPOS } from './catalogo.js';

const G = [['Lucía', [0, 1, 1]], ['Dani', [2, 0, 4]], ['Mercè', [4, 4, 0]], ['Iker', [3, 2, 2]], ['Rocío', [1, 7, 6]], ['Anxo', [5, 3, 5]], ['Paula', [6, 1, 3]], ['Hugo', [7, 5, 2]], ['Nerea', [2, 6, 1]], ['Toni', [0, 3, 7]]];
const gente = G.map(([name, avatar]) => ({ name, avatar }));
const puntos = [6840, 6510, 6120, 5480, 5210, 4730, 4300, 3950];
const tabla = gente.slice(0, 8).map((p, i) => ({ ...p, place: i + 1, score: puntos[i], up: [0, 2, 0, 1, 0, 0, 3, 0][i] }));
export const PREGUNTA = {
  bar: { text: '¿Cuántos corazones tiene un pulpo?', options: ['Uno', 'Dos', 'Tres', 'Ocho'], correct: 2, counts: [4, 7, 15, 5] },
  boda: { text: '¿Quién se durmió en su primera cita?', options: ['Marta', 'Luis', 'Los dos', 'El camarero'], correct: 1, counts: [6, 31, 9, 4] },
  cumple: { text: '¿Qué quería ser Carmen de mayor?', options: ['Astronauta', 'Torera', 'Veterinaria', 'Cantante'], correct: 0, counts: [12, 3, 8, 6] },
  despedida: { text: 'Pablo una vez perdió el tren por quedarse mirando un perro', options: ['Verdad', 'Mentira'], correct: 0, counts: [8, 6] },
  empresa: { text: '¿Cuál es la mejor hora para una reunión?', options: ['A primera hora', 'Antes de comer', 'Después de comer', 'Que sea un correo'], poll: true, counts: [5, 6, 1, 22] },
};
const VOTA = {
  bar: ['La tortilla de patatas, ¿cómo?', ['Con cebolla', 'Sin cebolla'], [27, 11]],
  boda: ['¿Quién va a llorar primero?', ['La madre de Marta', 'El padre de Luis', 'Luis'], [14, 6, 22]],
  cumple: ['¿Playa o montaña?', ['Playa', 'Montaña', 'Sofá'], [12, 7, 10]],
  despedida: ['¿Quién va a perder el móvil esta noche?', ['Pablo', 'El padrino', 'El más formal', 'Quien lee esto'], [9, 4, 3, 2]],
  empresa: ['¿Qué nos vendría mejor?', ['Menos reuniones', 'Más foco', 'Más contacto', 'Mejor café'], [18, 9, 4, 7]],
};
const LIBRE = {
  boda: ['Un consejo de matrimonio para Marta y Luis', ['Dos mantas. Siempre dos mantas.', 'El mando, por turnos', 'Reíos mucho', 'Nunca montéis un mueble con hambre', 'Pedid perdón antes de cenar', 'Bailad en la cocina']],
  despedida: ['¿Qué estará haciendo Pablo dentro de diez años?', ['Buscando las llaves', 'Contando esta noche', 'Padre de tres gatos', 'Llegando tarde', 'De barbacoa', 'Igual que hoy, con menos pelo']],
  resto: ['¿Qué canción te levanta siempre?', ['Mi gran noche', 'La de los créditos', 'Cualquiera de ABBA', 'September', 'Paquito el chocolatero', 'La del verano']],
};
const NUBE = { empresa: ['Un compañero ideal es…', ['Puntual', 'Majo', 'Claro', 'Paciente', 'Generoso', 'Tranquilo', 'Sincero', 'Rápido', 'Curioso', 'Ordenado', 'Divertido']], resto: ['¿Dónde te irías ahora mismo?', ['Playa', 'Cádiz', 'Japón', 'Casa', 'Roma', 'Menorca', 'La cama', 'Islandia', 'Oporto', 'Pirineos', 'Lisboa']] };

export function muestra(nombre, kind = 'bar') {
  const t = TIPOS[kind], p = PREGUNTA[kind], item = (type, text, x) => ({ id: nombre, type, text, time: 20, ...x });
  const s = (x) => ({ kind, look: { theme: t.theme, welcome: t.bienvenida }, title: t.title, code: 'PNA23', host: location.host, qr: '/muestra-qr.svg', index: 4, total: 12, count: 31, answered: 24, frozen: 13, people: [], ...x });
  const cloud = ([, w]) => w.map((x, i) => ({ w: x, n: [9, 7, 6, 5, 4, 4, 3, 3, 2, 2, 1][i] }));
  switch (nombre) {
    case 'lobby': return s({ phase: 'lobby', people: gente.slice(0, 8), count: 23 });
    case 'pregunta': case 'quiz': return s({ phase: 'open', item: item(p.poll ? 'poll' : 'quiz', p.text, { options: p.options }) });
    case 'resultado': return s({ phase: 'reveal', item: item('quiz', p.text, { options: p.options }), counts: p.counts, correct: p.correct });
    case 'votacion': case 'poll': { const [text, options, counts] = VOTA[kind]; return s({ phase: 'reveal', item: item('poll', text, { options }), counts }); }
    case 'bingoempresa': return s({ phase: 'open', item: { ...item('bingo', 'Bingo de la oficina'), modo: 'palabras' }, drawn: 6, shown: true, line: 'Rocío', songs: ['La impresora no va', '¿Se me oye?', 'Lo hablamos en un café', 'Reunión corta', 'Para ayer', 'Te lo paso por correo'] });
    case 'union': return s({ phase: 'reveal', item: item('union', '¿Qué pedimos para compartir?', { options: ['Croquetas', 'Bravas', 'Calamares', 'Tortilla'] }), counts: [9, 6, 3, 5], union: (kind === 'empresa' ? ['Soporte', 'Ventas', 'Producto', 'Diseño'] : ['Las primas', 'La barra', 'Mesa 7', 'Los del billar']).map((name, i) => ({ name, ...[{ juntos: 5, de: 5, points: 1000 }, { juntos: 5, de: 6, points: 800 }, { juntos: 3, de: 5, points: 500 }, { juntos: 3, de: 7, points: 350 }][i] })) });
    case 'ranking': return s({ phase: 'reveal', overlay: 'ranking', item: item('quiz', ''), ranking: tabla.slice(0, 7), teamRanking: [['La barra', 5, 5920], ['Mesa del fondo', 4, 5610], ['Los del billar', 6, 5180], ['Las primas', 3, 4890], ['Mesa 7', 5, 4420]].map(([name, members, score], i) => ({ name: kind === 'empresa' ? ['Ventas', 'Soporte', 'Producto', 'Finanzas', 'Diseño'][i] : name, members, score, place: i + 1 })) });
    case 'podio': return s({ phase: 'end', ranking: tabla });
    case 'bingo': return s({ phase: 'open', item: item('bingo', 'Bingo musical'), drawn: 9, shown: true, line: 'Rocío', songs: ['Dancing Queen', 'Mi gran noche', 'La Macarena', 'Billie Jean', 'Take On Me', 'September', 'Waka Waka', 'Livin’ la vida loca', 'Eye of the Tiger'] });
    case 'pulsador': return s({ phase: 'open', item: item('pulsador', kind === 'despedida' ? '¿En qué bar se conocieron?' : 'Suena una canción: ¿título y artista?', { time: 0 }), buzz: [gente[4], gente[1], gente[7]] });
    case 'orden': return s({ phase: 'open', item: kind === 'cumple' ? item('orden', 'Ordena los trabajos de Carmen, del primero al último', { options: ['Camarera', 'Profesora', 'Dependienta', 'Traductora'] }) : item('orden', 'Ordena de menor a mayor', { options: ['Júpiter', 'La Luna', 'La Tierra', 'Marte'] }) });
    case 'numero': return s({ phase: 'reveal', item: item('numero', '¿En qué año cayó el Muro de Berlín?'), answer: 1989, near: [[1989, 1000], [1990, 800], [1987, 600], [1985, 400]].map(([value, points], i) => ({ ...gente[i + 2], value, points })) });
    case 'nube': { const n = NUBE[kind] || NUBE.resto; return s({ phase: 'reveal', item: item('nube', n[0]), cloud: cloud(n) }); }
    case 'respuestas': case 'text': { const [text, l] = LIBRE[kind] || LIBRE.resto; return s({ phase: 'reveal', item: item('text', text), texts: l.map((x, i) => ({ text: x, name: G[i][0] })) }); }
    case 'reto': return s({ phase: 'open', item: item('reto', 'Mímica de películas', { time: 60 }), frozen: 38, reto: { rules: '', valor: 200, equipos: kind === 'empresa' ? ['Ventas', 'Soporte', 'Almacén'] : ['La barra', 'Las primas', 'Mesa 7'], puntos: [4, 3, 2], turno: 1, estado: 'corre', hechas: 3 } });
    case 'slide': return s({ phase: 'open', index: 0, item: item('slide', 'Diez minutos de descanso. ¡La barra está abierta!') });
    default: return s({ phase: 'lobby' });
  }
}
