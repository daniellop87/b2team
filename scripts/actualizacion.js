// Lo usa scripts/actualizar.sh para entenderse con el panel de administración. No hace falta ejecutarlo a mano.
//   permiso                  responde «si» o el motivo para esperar
//   pedida                   si alguien ha pulsado «Actualizar ahora» o «Forzar actualización»
//   mirado <nueva|igual>     apunta la comprobación; los títulos de los cambios llegan por la entrada
//   hecha <versión>          apunta que ha salido bien
//   error <texto>            apunta por qué no se ha podido mirar o empezar, y da por atendida la petición si era forzada
//   fallida <texto>          lo mismo, y da por atendida la petición de «Actualizar ahora»
import fs from 'node:fs';
import { asegura, run } from '../server/db.js';
import { guarda, pedida as laPedida, relee } from '../server/ajustes.js';

const [que, ...resto] = process.argv.slice(2), dato = resto.join(' ').slice(0, 500), antes = relee('actualizacion') || {}, c = { auto: true, desde: 4, hasta: 8, ...relee('actualizar') };
const pon = (x) => { guarda('actualizacion', { ...antes, ...x }); asegura(); };
const pedida = laPedida();
if (que === 'pedida') console.log(pedida ? 'si' : 'no');
else if (que === 'permiso') {
  const salas = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/ocupado`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).then((r) => r.salas, () => null, () => 0);
  const h = Number(new Intl.DateTimeFormat('es-ES', { hour: 'numeric', hourCycle: 'h23', timeZone: process.env.TZ || 'Europe/Madrid' }).format());
  const dentro = c.desde === c.hasta || (c.desde < c.hasta ? h >= c.desde && h < c.hasta : h >= c.desde || h < c.hasta);
  console.log(pedida?.forzar ? 'si' : salas ? 'hay gente jugando' : pedida ? 'si' : !c.auto ? 'las actualizaciones automáticas están desactivadas' : !dentro ? 'fuera del horario' : 'si');
} else if (que === 'mirado') {
  pon({ mirado: Date.now(), nueva: dato === 'nueva', cambios: dato === 'nueva' ? fs.readFileSync(0, 'utf8').split('\n').filter(Boolean).slice(0, 15).map((x) => x.slice(0, 200)) : [], ...(dato !== 'nueva' && { error: '', atendida: Date.now() }) });
} else if (que === 'hecha') {
  pon({ hecha: Date.now(), mirado: Date.now(), nueva: false, cambios: [], error: '', version: dato });
  run('INSERT INTO registro (created, quien, accion, detalle) VALUES (?,?,?,?)', Date.now(), 'servidor', 'Programa actualizado', dato); asegura();
} else if (que === 'error' || que === 'fallida') {
  pon({ mirado: Date.now(), ...(que === 'fallida' && { fallo: Date.now() }), ...(pedida?.forzar && { atendida: Date.now() }), error: dato });
  if (antes.error !== dato) run('INSERT INTO avisos (created, texto) VALUES (?,?)', Date.now(), `Actualización: ${dato}`); asegura();
} else process.exit(1);
