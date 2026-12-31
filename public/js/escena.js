// La pantalla grande. La usan la tele, las vistas previas del editor y la portada: lo que ves es lo que sale.
import { PRUEBAS, TEMAS, TIPOS } from './catalogo.js';
import { clock, h, LETTERS, num, plural, rombo, vestir } from './comun.js';
import { lideres } from './locutor.js';
import { avatar, decoracion, icono, logo } from './marca.js';

const size = (t) => (t.length > 130 ? 'xl' : t.length > 60 ? 'largo' : '');
const mote = (p, cls) => h('span', { class: `quien ${cls || ''}` }, avatar(p.avatar), h('span', {}, p.name));

// La foto que se descubre: el desenfoque avanza con el reloj, también si alguien entra tarde.
export function foto(s) {
  const it = s.item;
  if (!it.image) return null;
  const img = h('img', { src: it.src || `/media/${it.image}`, alt: '', onload: () => { const t = img.closest('.tele'); if (t) ajusta(t); } });
  if (it.unveil && s.phase === 'open') {
    img.classList.add('descubre');
    img.style.animationDuration = `${it.time}s`;
    if (s.deadline) img.style.animationDelay = `${(s.deadline - Date.now() - clock) / 1000 - it.time}s`;
    else img.style.animationPlayState = 'paused', img.style.animationDelay = `${-it.time * .6}s`;
  }
  return h('div', { class: 'foto' }, img);
}
export const extra = (it) => it.double && h('span', { class: 'doble' }, 'Vale doble');

// ctx: { count, people, onTick } nodos vivos que la tele actualiza en su sitio
export function escena(s, ctx = {}) {
  const t = TEMAS[s.look?.theme] || TEMAS.pina, quieto = s.phase === 'lobby' || s.phase === 'end' || s.phase === 'ready' || s.overlay;
  const over = s.overlay === 'ranking' ? clasificacion(s) : s.overlay === 'wall' && s.wall?.length ? h('section', { class: 'pared' }, ctx.wall || muro(s.wall[0])) : null;
  const el = h('div', { class: 'tele', 'data-deco': t.deco, 'data-fase': s.overlay ? 'overlay' : s.phase }, decoracion(t.deco),
    over || { lobby, ready: antesala, open: pregunta, reveal: resultado, end: final }[s.phase](s, ctx),
    s.phase !== 'lobby' && h('footer', {}, h('span', { class: 'evento' }, s.look?.logo && h('img', { src: s.look.logoSrc || `/media/${s.look.logo}`, alt: '' }), s.title),
      s.index > 0 && h('span', { class: 'marcha', 'aria-label': `Prueba ${s.index} de ${s.total}` }, s.total <= 24 ? Array.from({ length: s.total }, (_, i) => h('i', { class: i < s.index ? 'hecha' : '' })) : `Prueba ${s.index} de ${s.total}`),
      h('span', { class: 'acceso' }, `${s.host || location.host} `, h('b', { class: 'codigo' }, s.code))));
  el.dataset.quieto = quieto ? '1' : '';
  return el;
}
// Encoge el enunciado si no cabe en su hueco (foto apaisada, letra ancha, pregunta larga).
export function ajusta(root) {
  window.pinaMide?.(root);
  for (const e of root.querySelectorAll('.enunciado')) {
    const t = e.querySelector('.texto'), x = t.querySelector('h1');
    x.style.removeProperty('font-size');
    for (let i = 0; i < 24 && t.offsetHeight > e.clientHeight; i++) x.style.setProperty('font-size', `${parseFloat(getComputedStyle(x).fontSize) * .94}px`, 'important');
  }
  // Bingo: con frases largas se encoge un poco la que acaba de salir y, si no basta, se quitan las más antiguas.
  for (const e of root.querySelectorAll('.bingo:not(.numeros)')) {
    const x = e.querySelector('h1'), l = [...e.querySelectorAll('li')];
    x.style.removeProperty('font-size'); for (const y of l) y.hidden = false;
    const no = () => { const q = [...e.querySelectorAll('h1, p, li:not([hidden])')].map((y) => y.getBoundingClientRect()); return Math.max(...q.map((y) => y.bottom)) - Math.min(...q.map((y) => y.top)) > e.getBoundingClientRect().height; };
    const encoge = (n) => { for (let i = 0; i < n && no(); i++) x.style.setProperty('font-size', `${parseFloat(getComputedStyle(x).fontSize) * .94}px`, 'important'); };
    encoge(6); while (l.length && no()) l.pop().hidden = true; encoge(12);
  }
  // Las respuestas de todos: se encoge la letra hasta que caben, sin bajar de lo que se lee de lejos; si aún sobran, las vistas previas dicen cuántas faltan.
  for (const e of root.querySelectorAll('.nube, .notas')) {
    const no = () => e.scrollWidth > e.clientWidth + 1 || e.lastElementChild.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom + 1, alto = e.closest('.tele').clientHeight;
    if (e.matches('.nube')) { for (let z = 1; z > .4; z *= .95) { e.style.setProperty('--z', z); if (!no()) break; } continue; }
    e.style.removeProperty('font-size'); e.querySelector('.resto')?.remove(); for (const x of e.children) x.hidden = false;
    for (let i = 0; i < 30 && no() && parseFloat(getComputedStyle(e.firstElementChild).fontSize) * .95 >= alto * .025; i++) e.style.setProperty('font-size', `${parseFloat(getComputedStyle(e).fontSize) * .95}px`, 'important');
    if (!no() || e.closest('.marco.entera') || !e.closest('.marco')) continue; // la pantalla de verdad las pasa por páginas (pantalla.js)
    const todas = [...e.children], resto = h('li', { class: 'resto' }); e.append(resto);
    for (let n = todas.length - 1; n > 0 && no(); n--) { todas[n].hidden = true; resto.textContent = `y ${todas.length - n} más`; }
  }
}
export function marco(s, ctx) { return vestir(h('div', { class: 'marco' }, escena(s, ctx)), s.look); }

function lobby(s, ctx) {
  const tipo = TIPOS[s.kind] || TIPOS.bar, n = s.count || 0;
  return h('section', { class: 'lobby' },
    h('div', { class: 'izq' }, s.look?.logo && h('img', { class: 'logocliente', src: s.look.logoSrc || `/media/${s.look.logo}`, alt: '' }),
      h('h1', { class: s.title.length > 26 ? 'largo' : '' }, s.title), s.look?.welcome && h('p', { class: 'bienvenida' }, s.look.welcome),
      s.wall?.length > 0 && (ctx.wall || muro(s.wall[0])), ctx.people || gente(s.people || []),
      h('p', { class: 'cuantos' }, ctx.count || (n ? plural(n, ...tipo.gente) : 'Esperando a la primera persona'))),
    h('div', { class: 'der' }, h('div', { class: 'qr' }, h('img', { src: s.qr || `/qr/jugar/${s.code}`, alt: 'Código QR para entrar a jugar' })),
      h('p', {}, 'Escanea con el móvil'), h('p', { class: 'o' }, `o entra en ${s.host || location.host}`), h('p', { class: 'codigo' }, s.code), logo(null, 'firma')));
}
export const gente = (list) => h('div', { class: 'gente' }, list.map((p) => mote(p)));
export const muro = (w) => h('figure', { class: `muro ${w.image ? '' : 'solotexto'}` }, w.image && h('img', { src: `/media/${w.image}`, alt: '' }), h('figcaption', {}, w.text && h('span', {}, w.text), h('small', {}, w.author)));

function antesala(s, ctx) {
  const p = PRUEBAS[s.item.type];
  return h('section', { class: 'antesala' }, h('div', { class: 'ficha' }, icono(s.item.type)), h('div', {}, h('p', { class: 'tipo' }, `${p.name}${s.total ? `, ${s.index} de ${s.total}` : ''}`), h('h1', { class: size(s.item.text) }, s.item.text || p.name), h('p', { class: 'regla' }, p.regla), extra(s.item)),
    s.deadline && rombo({ deadline: s.deadline, total: s.intro / 1000, onTick: ctx.onIntro }));
}
function cabecera(s, ctx) {
  const it = s.item;
  return h('div', { class: `enunciado ${it.image ? 'confoto' : ''}` }, h('div', { class: 'texto' }, extra(it), h('h1', { class: size(it.text) }, it.text)), foto(s),
    s.phase === 'open' && it.time && h('div', { class: 'reloj' }, rombo({ deadline: s.deadline, total: it.time, frozen: s.frozen, onTick: ctx.onTick }), h('p', {}, ctx.count || `${s.answered || 0} de ${s.count || 0}`, h('small', {}, 'han contestado'))));
}
function opciones(s) {
  const votos = s.counts?.reduce((a, b) => a + b, 0) || 1, q = s.correct !== undefined && s.phase === 'reveal';
  return h('div', { class: `opciones ${s.phase}` }, s.item.options.map((o, i) => h('div', { class: `r${i} ${q ? (s.correct === i ? 'buena' : 'mala') : ''}` }, h('b', {}, q && s.correct === i ? '✓' : LETTERS[i]), h('span', { class: o.length > 34 ? 'largo' : '' }, o),
    s.phase === 'reveal' && s.counts && h('strong', {}, q ? s.counts[i] : `${Math.round(s.counts[i] / votos * 100)} %`), s.phase === 'reveal' && s.counts && !q && h('i', { vars: { '--p': s.counts[i] / votos } }))));
}
const pista = (t, tipo) => h('p', { class: 'pista' }, icono(tipo), t);
function pregunta(s, ctx) {
  const it = s.item;
  switch (it.type) {
    case 'bingo': return bingo(s);
    case 'slide': return h('section', { class: `diapo ${it.image ? '' : 'solotexto'}` }, it.image && h('img', { src: it.src || `/media/${it.image}`, alt: '' }), it.text && h('h1', { class: size(it.text) }, it.text));
    case 'pulsador': return pulsador(s, ctx);
    case 'reto': return reto(s, ctx);
    case 'orden': return h('section', { class: 'juego' }, cabecera(s, ctx), h('ul', { class: `fichas ${it.options.length === 4 ? 'cuatro' : ''}` }, it.options.map((o, i) => h('li', { class: `r${i % 4}` }, o))), pista('Tócalas en orden en tu móvil', 'orden'));
    case 'numero': return h('section', { class: 'juego' }, cabecera(s, ctx), pista(`Escribe tu cifra${it.unit ? ` (${it.unit})` : ''} en el móvil`, 'numero'));
    case 'text': case 'nube': return h('section', { class: 'juego' }, cabecera(s, ctx), pista(it.type === 'nube' ? 'Escribe una palabra en el móvil' : 'Escribe tu respuesta en el móvil', it.type));
    case 'union': return h('section', { class: 'juego' }, cabecera(s, ctx), opciones(s), pista('Sin hablar: elige lo mismo que tu equipo', 'union'));
    default: return h('section', { class: 'juego' }, cabecera(s, ctx), opciones(s));
  }
}
const marcador = (r, actual) => {
  const l = r.equipos.map((name, i) => ({ name, n: r.puntos[i], i }));
  if (l.length > 7) l.sort((a, b) => b.n - a.n || a.i - b.i);
  return l[0].name && h('ol', { class: 'marcador' }, l.slice(0, 7).map((e) => h('li', { class: e.i === actual ? 'ahora' : '' }, h('span', {}, e.name), h('b', {}, e.n))));
};
function reto(s, ctx) {
  const r = s.reto, equipo = !r.together && r.equipos[r.turno], corre = r.estado === 'corre';
  return h('section', { class: 'reto' }, h('div', { class: 'cancha' },
    h('h1', { class: corre ? 'menor' : s.item.text.length > 26 ? 'largo' : '' }, s.item.text), !corre && r.estado !== 'fin' && r.rules && h('p', { class: `reglas ${r.rules.length > 130 ? 'largas' : ''}` }, r.rules),
    r.estado === 'fin' && h('p', { class: 'grita' }, '¡Tiempo!'),
    corre && s.tarjeta && h('p', { class: 'tarjeta' }, s.tarjeta),
    h('div', { class: 'juega' }, corre && rombo({ deadline: s.deadline, total: s.item.time, frozen: s.frozen, onTick: ctx.onTick }),
      h('div', {}, equipo ? [h('p', {}, r.estado === 'antes' ? 'Le toca a' : corre ? 'Juega' : 'Ha jugado'), h('strong', { class: equipo.length > 14 ? 'largo' : '' }, equipo)] : h('strong', { class: 'largo' }, r.together ? 'Juegan todos a la vez' : 'Jugáis todos juntos'),
        !r.together && r.estado !== 'antes' && h('p', {}, r.hechas === 1 ? '1 acierto' : `${r.hechas} aciertos`)))),
  marcador(r, r.together ? -1 : r.turno));
}
function pulsador(s, ctx) {
  const [first, ...rest] = s.buzz || [];
  return h('section', { class: 'juego pulsa' }, cabecera(s, ctx), first ? h('div', { class: 'primero' }, avatar(first.avatar), h('div', {}, h('p', {}, 'Responde'), h('strong', {}, first.name), rest.length > 0 && h('small', {}, `Después: ${rest.map((r) => r.name).join(', ')}`)))
    : h('div', { class: 'boton' }, h('span', {}, '¡Pulsa!')));
}
function resultado(s, ctx) {
  const it = s.item;
  switch (it.type) {
    case 'bingo': return h('section', { class: 'cartela' }, h('h1', {}, s.bingo ? '¡Bingo!' : 'Fin del bingo'), s.bingo && h('p', {}, s.bingo));
    case 'reto': { const g = lideres(s.reto); return h('section', { class: 'reto fin' }, h('div', { class: 'cancha' }, h('p', { class: 'reglas' }, it.text), h('h1', {}, !s.reto.equipos[0] ? '¡Bien jugado!' : !g.length ? 'Nadie ha puntuado' : g.length > 1 ? 'Empate' : `Gana ${g[0]}`), g.length > 0 && h('p', { class: 'reglas' }, `${g.length > 1 ? `${g.slice(0, 3).join(', ')}: ` : ''}+${num(Math.max(...s.reto.puntos) * s.reto.valor)} puntos por persona`)), marcador(s.reto, -1)); }
    case 'pulsador': return h('section', { class: 'cartela' }, s.winner && avatar(s.winner.avatar), h('h1', {}, s.winner ? s.winner.name : 'Nadie lo ha sabido'), s.answer && h('p', {}, s.answer));
    case 'numero': return h('section', { class: 'juego' }, cabecera(s, ctx), h('div', { class: 'cifra' }, h('div', {}, h('strong', {}, num(s.answer)), it.unit && h('span', {}, it.unit)),
      h('ol', { class: 'tabla' }, (s.near || []).map((p, i) => h('li', { vars: { '--i': i } }, avatar(p.avatar), h('span', {}, p.name, p.points > 0 && h('small', {}, `+${num(p.points)}`)), h('b', {}, num(p.value)))))));
    case 'orden': return h('section', { class: 'juego' }, cabecera(s, ctx), h('ol', { class: 'solucion' }, (s.solution || it.options).map((o, i) => h('li', { class: `r${i % 4}`, vars: { '--i': i } }, h('b', {}, i + 1), o))), h('p', { class: 'pista' }, s.perfect ? `${plural(s.perfect, 'persona lo ha clavado', 'personas lo han clavado')}` : 'Nadie lo ha clavado del todo'));
    case 'text': return h('section', { class: 'juego' }, h('h1', { class: 'menor' }, it.text), s.texts?.length ? h('ul', { class: `notas ${s.texts.length > 12 ? 'muchas' : s.texts.length < 7 ? 'pocas' : ''}` }, s.texts.map((x, i) => h('li', { class: `r${i % 4}`, vars: { '--i': i % 14 } }, x.text, h('small', {}, x.name)))) : h('p', { class: 'pista' }, 'Nadie se ha atrevido'));
    case 'union': {
      const u = s.union || [], sala = u.length && !u[0].name;
      return h('section', { class: 'juego une' }, cabecera(s, ctx), sala || !u.length ? opciones(s) : h('ol', { class: 'marcador' }, u.slice(0, 5).map((e, i) => h('li', { class: e.points && e.points === u[0].points ? 'ahora' : '' }, h('span', {}, e.name, h('small', {}, `${e.juntos} de ${e.de} han coincidido`)), h('b', {}, e.points ? `+${num(e.points * (it.double ? 2 : 1))}` : '0')))),
        sala ? h('p', { class: 'pista' }, `${u[0].juntos} de ${u[0].de} habéis coincidido`) : !u.length && h('p', { class: 'pista' }, 'No ha contestado nadie'));
    }
    case 'nube': { const max = s.cloud?.[0]?.n || 1; return h('section', { class: 'juego' }, h('h1', { class: 'menor' }, it.text), s.cloud?.length ? h('p', { class: `nube ${s.cloud.length > 18 ? 'llena' : ''}` }, [...s.cloud].sort((a, b) => (a.w < b.w ? -1 : 1)).map((x, i) => h('span', { class: `c${i % 3}`, vars: { '--w': max === 1 ? .45 : x.n / max } }, x.w))) : h('p', { class: 'pista' }, 'Nadie se ha atrevido')); }
    default: return h('section', { class: 'juego' }, cabecera(s, ctx), opciones(s));
  }
}
function bingo(s) {
  const modo = s.item.modo || 'musica';
  if (modo !== 'musica') {
    const l = s.songs || [], ultima = l.at(-1), dice = h('p', { class: 'pista' }, s.line ? `Línea de ${s.line}. ¡Falta el bingo!` : 'La primera fila completa canta línea');
    if (modo === 'numeros') return h('section', { class: 'bingo numeros' }, h('div', {}, h('div', { class: 'bola' }, ultima ? h('b', {}, ultima) : icono('bingo')), dice),
      h('ol', { class: 'panel', 'aria-label': 'Números que han salido' }, Array.from({ length: 90 }, (_, i) => h('li', { class: String(i + 1) === ultima ? 'ya ultima' : l.includes(String(i + 1)) ? 'ya' : '' }, i + 1))));
    return h('section', { class: 'bingo palabras' }, h('h1', { class: 'largo' }, ultima || s.item.text || 'Bingo'), dice, l.length > 1 && h('ul', {}, l.slice(0, -1).slice(-8).reverse().map((x) => h('li', {}, x))));
  }
  const last = s.shown ? s.songs?.at(-1) : null, past = (s.shown ? s.songs.slice(0, -1) : s.songs || []).slice(-10).reverse();
  return h('section', { class: 'bingo' }, h('div', { class: 'bola' }, s.drawn ? h('b', {}, s.drawn) : icono('nota')),
    h('div', {}, h('h1', { class: last ? 'largo' : '' }, last || (s.drawn ? '¿Qué canción es?' : s.item.text || 'Bingo musical')), h('p', {}, s.line ? `Línea de ${s.line}. ¡Falta el bingo!` : 'La primera fila completa canta línea'), past.length > 0 && h('ul', {}, past.map((x) => h('li', {}, x)))));
}
const filas = (list, cls) => h('ol', { class: `tabla ${cls || ''}` }, list.map((p, i) => h('li', { vars: { '--i': i } }, h('em', {}, p.place), p.avatar && avatar(p.avatar), h('span', {}, p.name, (p.team || p.members) && h('small', {}, p.team || plural(p.members, 'persona', 'personas'))),
  p.up > 0 && h('small', { class: 'sube' }, `▲ ${p.up}`), h('b', {}, num(p.score)))));
const clasificacion = (s) => h('section', { class: 'rank' }, h('h1', {}, 'Clasificación'), h('div', {}, s.teamRanking && filas(s.teamRanking.slice(0, 7), 'eq'), filas((s.ranking || []).slice(0, 7))));
function final(s) {
  const eq = s.teamRanking?.length ? s.teamRanking : null, list = eq || s.ranking || [];
  if (!list.length) return h('section', { class: 'cartela' }, h('h1', {}, '¡Hasta la próxima!'));
  const top = list.slice(0, 3), rest = eq ? (s.ranking || []).slice(0, 5) : list.slice(3, 8);
  // Orden de podio: segundo, primero, tercero.
  return h('section', { class: `final ${rest.length ? '' : 'solo'}` }, h('div', { class: 'podio' }, [top[1], top[0], top[2]].map((p) => p && h('div', { class: `p${list.indexOf(p) + 1}` }, p.avatar && avatar(p.avatar), h('strong', { class: p.name.length > 12 ? 'largo' : '' }, p.name), h('div', {}, h('b', {}, p.place), h('small', {}, `${num(p.score)} puntos`))))),
    rest.length > 0 && h('div', {}, h('h2', {}, eq ? 'Mejores jugadores' : 'Y también'), filas(rest)));
}
