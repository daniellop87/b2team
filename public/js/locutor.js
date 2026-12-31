// Lo que dice el presentador en cada momento. Funciones puras: reciben el estado de la pantalla y devuelven una frase.
import { num, plural } from './texto.js';
import { bingoDe } from './catalogo.js';

const pick = (list, i = 0) => list[Math.abs(i) % list.length];
const lista = (a) => (a.length < 2 ? a[0] : `${a.slice(0, -1).join(', ')} y ${a.at(-1)}`);
const primeros = (l) => (l || []).filter((x) => x.place === 1).map((x) => x.name);

export const INVITA = ['Saca el móvil, escanea el código y entra a jugar.', 'Todavía estás a tiempo. Escanea el código de la pantalla.', '¿A qué esperas? Apunta con la cámara y ponte un nombre.'];

export function anuncia(s) {
  const it = s.item, saludo = s.index === 1 ? '¡Empezamos!' : s.index === s.total && s.total > 2 ? 'Última prueba.' : '';
  const regla = { pulsador: 'Al pulsador.', numero: 'A ojo.', orden: 'Pon orden.', bingo: `${bingoDe(it).regla}.`, nube: 'En una palabra.', union: 'Haz piña. Sin hablar, contesta lo mismo que tu equipo.' }[it.type] || '';
  return [saludo, it.double && 'Esta vale doble.', it.type === 'bingo' ? `${it.text}.` : regla, it.type === 'bingo' ? regla : it.text].filter(Boolean).join(' ');
}
// Lo que sale en el bingo. Los números de dos cifras se repiten cifra a cifra, como en las salas.
export const bola = (s) => { const x = s.songs?.at(-1); return !x || !s.shown || !['numeros', 'palabras'].includes(s.item.modo) ? '' : s.item.modo === 'numeros' && x > 9 ? `${x}. ${[...x].join(', ')}.` : `${x}.`; };
// Un reto presencial: las reglas al empezar, y de quién es el turno.
export const reto = (s) => { const r = s.reto, e = r.equipos[r.turno]; return `${s.item.text}. ${r.rules} ${!r.together && e ? `Empieza ${e}.` : ''}`; };
export const turno = (s) => { const r = s.reto; return r.estado === 'fin' ? '¡Tiempo!' : r.estado === 'antes' && r.equipos[r.turno] ? `Turno de ${r.equipos[r.turno]}.` : ''; };
export const lideres = (r) => { const max = Math.max(...r.puntos); return max ? r.equipos.filter((e, i) => e && r.puntos[i] === max) : []; };
export function resultado(s) {
  const it = s.item, n = s.index || 0;
  switch (it.type) {
    case 'quiz': {
      const ok = s.counts[s.correct], quien = !ok ? 'No ha acertado nadie.' : ok === s.count && ok > 1 ? '¡Habéis acertado todos!' : ok === 1 ? 'Solo ha acertado una persona.' : `Han acertado ${ok}.`;
      return `${pick(['La respuesta era', 'La buena era', 'Era'], n)}: ${it.options[s.correct]}. ${quien}`;
    }
    case 'numero': return `Eran ${num(s.answer)} ${it.unit || ''}. ${s.near?.[0] ? (s.near[0].value === s.answer ? `¡${s.near[0].name} lo ha clavado!` : `Quien más se ha acercado es ${s.near[0].name}.`) : ''}`;
    case 'orden': return s.perfect ? `${plural(s.perfect, 'persona lo ha clavado', 'personas lo han clavado')}.` : 'Nadie ha acertado el orden completo.';
    case 'pulsador': return s.winner ? `¡Correcto! Punto para ${s.winner.name}.` : `Nadie lo ha sabido. ${s.answer ? `Era: ${s.answer}.` : ''}`;
    case 'poll': { const max = Math.max(...s.counts); if (!max) return ''; const g = it.options.filter((_, i) => s.counts[i] === max); return g.length > 1 ? `Hay empate entre ${lista(g)}.` : `La sala ha elegido: ${g[0]}.`; }
    case 'union': {
      const u = s.union || [], g = u.filter((x) => x.points && x.points === u[0].points);
      if (!g.length) return u.length ? 'Hoy cada cual va por su lado.' : '';
      if (!g[0].name) return g[0].juntos === g[0].de ? '¡Habéis hecho piña! Todos lo mismo.' : `Habéis coincidido ${g[0].juntos} de ${g[0].de}.`;
      return g.length > 3 ? `${g.length} equipos empatan en cabeza.` : g[0].juntos === g[0].de ? `¡${lista(g.map((x) => x.name))} ${g.length > 1 ? 'hacen' : 'hace'} piña! Todos lo mismo.` : `Quien más coincide: ${lista(g.map((x) => x.name))}.`;
    }
    case 'nube': return s.cloud?.[0]?.n > 1 ? `La palabra más repetida: ${s.cloud[0].w}.` : '';
    case 'reto': { const g = lideres(s.reto); return !g.length ? '' : g.length > 1 ? `Empate entre ${lista(g.slice(0, 4))}.` : `¡Gana ${g[0]}!`; }
    case 'bingo': return s.bingo ? `¡Bingo! ¡Bingo de ${s.bingo}!` : '';
    default: return '';
  }
}
export function cabeza(s) {
  const g = primeros(s.teamRanking?.length ? s.teamRanking : s.ranking);
  return !g.length || g.length > 3 ? '' : g.length > 1 ? `Empate en cabeza entre ${lista(g)}.` : `En cabeza va ${g[0]}.`;
}
export function despide(s) {
  const l = s.teamRanking?.length ? s.teamRanking : s.ranking, g = primeros(l);
  if (!g.length) return '¡Hasta la próxima!';
  return g.length > 1 ? `¡Se acabó! Empate en lo más alto entre ${lista(g.slice(0, 4))}. ¡Enhorabuena!` : `¡Se acabó! Y gana… ¡${g[0]}, con ${num(l[0].score)} puntos! ¡Un aplauso!`;
}
// Tiempo de la cuenta atrás para que dé tiempo a leer la pregunta antes de que corra el reloj.
export const lectura = (s) => Math.min(17000, 1600 + anuncia(s).length * 68);
