// Ajustes que se cambian desde el panel de administración, guardados en la base de datos.
import { randomBytes } from 'node:crypto';
import { all, get, run } from './db.js';

const mem = new Map(all('SELECT clave, valor FROM ajustes').map((r) => [r.clave, JSON.parse(r.valor)]));
export const lee = (k) => mem.get(k);
export function guarda(k, v) {
  run('INSERT INTO ajustes (clave, valor) VALUES (?,?) ON CONFLICT (clave) DO UPDATE SET valor=excluded.valor', k, JSON.stringify(v));
  mem.set(k, v);
}
// Para lo que puede haber escrito otro proceso (las órdenes de scripts/).
export const relee = (k) => { const r = get('SELECT valor FROM ajustes WHERE clave=?', k); if (r) mem.set(k, JSON.parse(r.valor)); return mem.get(k); };
// Actualización pedida desde el panel y todavía sin atender: vale doce horas, a cualquier hora del día. La forzada, una: puede cortar una partida.
export function pedida() {
  const c = relee('actualizar') || {}, a = relee('actualizacion') || {};
  return c.ya > Math.max(a.hecha || 0, a.fallo || 0, a.atendida || 0) && Date.now() - c.ya < (c.forzar ? 36e5 : 432e5) ? { ya: c.ya, forzar: c.forzar === true } : null;
}
if (!lee('secreto')) guarda('secreto', randomBytes(32).toString('hex'));

const FABRICA = {
  titular: 'Pon a toda la sala a jugar',
  bajada: 'Concursos en directo para tu bar, tu boda o tu equipo. Tú enciendes la tele, la gente contesta con su móvil y nadie instala nada.',
  boton: 'Montar mi concurso gratis',
  aviso: '', avisoEnlace: '',
  altas: true,
  medida: true, medidaDesde: 295, // preparación a medida para empresas, en euros
  instagram: '', tiktok: '', facebook: '', linkedin: '', whatsapp: '',
  verificaGoogle: '', verificaBing: '',
  dudas: [
    ['¿Hace falta instalar algo?', 'No. La pantalla es una página web y la gente entra escaneando un QR con la cámara del móvil.'],
    ['¿Qué necesito en el local?', 'Una tele o un proyector conectado a un ordenador con internet, y un móvil para llevar el concurso. Los participantes pueden usar sus datos o la wifi.'],
    ['¿Tengo que inventarme las preguntas?', 'No. Al crear el evento ya vienen pruebas escritas para ese tipo de fiesta, y hay una biblioteca por temas. Cambias las que quieras.'],
    ['¿Puedo probarlo antes de pagar?', 'Sí. Es gratis con hasta 10 personas por evento, con todos los juegos y todos los diseños, y sin tarjeta.'],
    ['¿Y si alguien se queda sin conexión a mitad?', 'Al volver entra solo, con sus puntos y en la prueba que toque.'],
    ['¿La música del bingo está incluida?', 'No. La pones tú con tu equipo y tus licencias de siempre. Haz Piña saca las canciones, reparte los cartones y comprueba quién canta línea.'],
    ['¿Puedo cancelar la suscripción?', 'Sí, cuando quieras y desde tu panel. Sigue activa hasta el final del periodo que ya has pagado.'],
    ['¿Me dais factura?', 'Sí. Al pagar puedes poner tu NIF, y las facturas se descargan desde tu panel.'],
    ['¿Quién ve las fotos de los invitados?', 'Te llegan a ti y solo salen en pantalla las que apruebas. Si borras el evento, se borran.'],
  ],
};
export const web = () => ({ ...FABRICA, ...lee('web') });
export const TEXTOS = Object.keys(FABRICA);
