import { MARCA } from './catalogo.js';
import { act, api, app, conFoco, connect, failPage, h, keepAwake, lastPath, show, vestir } from './comun.js';
import { avatar, azar, logo } from './marca.js';
import { movil } from './movil.js';

const code = lastPath().toUpperCase(), KEY = `pina-${code}`, mem = {};
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return mem[k]; } }, set: (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); } catch { /* navegación privada */ } }, del: (k) => { delete mem[k]; try { localStorage.removeItem(k); } catch { /* nada */ } } };
app.className = 'movil';
let carton = null;
let send;

async function join(notice) {
  let room;
  try { room = await api(`/api/sala/${code}`); } catch (e) { return failPage(e.message, '/', 'Probar otro código'); }
  document.title = `${room.title} · ${MARCA}`;
  vestir(document.documentElement, room.look);
  let cara; try { cara = JSON.parse(store.get('pina-avatar')); } catch { /* sin guardar */ }
  if (!Array.isArray(cara)) cara = azar();
  const muestra = h('div', { class: 'muestra' });
  const pinta = () => muestra.replaceChildren(avatar(cara, 'grande'));
  const cambia = (i) => () => { cara[i] = (cara[i] + 1) % 8; pinta(); };
  pinta();
  const f = h('form', { class: 'entrar', onsubmit: act(async () => {
    const { token } = await api(`/api/sala/${code}/unirse`, { name: f.name.value, team: new FormData(f).get('team'), avatar: cara });
    store.set(KEY, token); store.set('pina-avatar', JSON.stringify(cara)); store.set('pina-nombre', f.name.value); play(token);
  }) },
  h('div', { class: 'portadilla' }, room.look.logo && h('img', { src: `/media/${room.look.logo}`, alt: '' }), h('h1', {}, room.title), h('p', {}, notice || room.look.welcome)),
  h('div', { class: 'disfraz' }, muestra, h('div', { role: 'group', 'aria-label': 'Cambia tu piña' }, [['Color', 0], ['Cara', 1], ['Gorro', 2]].map(([l, i]) => h('button', { type: 'button', class: 'btn chico', onclick: cambia(i) }, l)))),
  h('label', { class: 'campo' }, 'Tu nombre', h('input', { name: 'name', required: true, maxlength: 20, autocomplete: 'nickname', enterkeyhint: 'go', value: store.get('pina-nombre') || '' })),
  room.teams.length > 0 && h('fieldset', { class: 'equipos' }, h('legend', {}, 'Tu equipo'), room.teams.map((t) => h('label', {}, h('input', { type: 'radio', name: 'team', value: t, required: true }), h('span', {}, t)))),
  h('button', { class: 'btn fuerte grande' }, 'Entrar a jugar'), h('p', { class: 'letrapequena' }, h('a', { href: '/legal/privacidad', target: '_blank' }, 'Privacidad')), logo(null, 'firma'));
  show(f);
}
function play(token) {
  show(h('p', { class: 'espera' }, 'Entrando…'));
  keepAwake();
  const cartones = { get: (id) => store.get(`${KEY}-${id}-${token.slice(0, 8)}`), set: (id, v) => store.set(`${KEY}-${id}-${token.slice(0, 8)}`, v) };
  send = connect({ role: 'player', code, token }, {
    state: (s) => { document.title = `${s.title} · ${MARCA}`; vestir(document.documentElement, s.look);
      // Al salir una bola solo cambia la cabecera: si se rehiciera el cartón, se perdería el toque de quien está marcando.
      const c = s.item?.type === 'bingo' && s.phase === 'open' && s.card ? JSON.stringify([s.item, s.round, s.card, s.line, s.me, s.look, s.pide]) : null;
      if (c && c === carton && app.querySelector('.bingocab')) return app.querySelector('.bingocab').replaceWith(h('div', {}, movil(s, send, cartones)).querySelector('.bingocab'));
      carton = c; conFoco(app, () => show(movil(s, send, cartones))); },
    gone: () => { store.del(KEY); join('La partida anterior ha terminado. Entra otra vez para jugar.'); },
  });
}
const saved = store.get(KEY);
if (saved) play(saved); else join();
