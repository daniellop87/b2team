# Haz Piña

Concursos en directo para bares, celebraciones y empresas. Se proyecta en una pantalla y la gente juega con su móvil, escaneando un QR o escribiendo un código de 5 caracteres. Sin instalar nada.

## Arrancar

Necesita Node 22.13 o posterior.

```bash
npm install
npm start
```

Abre `http://localhost:3000`. Para probar con móviles de verdad en la misma wifi, entra desde el ordenador con su IP (`http://192.168.x.x:3000`) en vez de `localhost`: el QR lleva la dirección con la que tú has entrado.

Para abrirlo al público y cobrar, sigue [PUBLICAR.md](PUBLICAR.md).

## Páginas

| Ruta | Quién la usa |
| --- | --- |
| `/` | Web pública, precios y entrada con código |
| `/precios`, `/para/:tipo`, `/blog`, `/contacto` | Resto de la web pública. La escribe el servidor (`server/web.js`) |
| `/admin` | Panel de administración: clientes, ventas, precios, blog, campañas, mensajes y sistema |
| `/panel` | Eventos y suscripciones de quien organiza |
| `/cuenta` | Cambiar la contraseña y borrar la cuenta |
| `/legal/:texto` | Aviso legal, privacidad, cookies y condiciones (`server/legal.js`) |
| `/evento/:id` | Editor de pruebas, aportaciones de invitados y ajustes |
| `/directo/:id` | Mando para llevar el concurso, pensado para el móvil |
| `/pantalla/:codigo` | Tele o proyector |
| `/j/:codigo` | Participantes |
| `/aportar/:token` | Invitados que mandan fotos, anécdotas y preguntas |
| `/cartel/:id` | QR para imprimir y dejar en las mesas |

## Juegos

- **Pregunta**: 500 puntos por acertar, hasta 500 más por rapidez y una prima por racha de aciertos. Con foto, puede empezar borrosa y aclararse.
- **Pulsador**: quien pulsa primero responde en voz alta y el mando decide si vale (1000 puntos). Si falla, pasa a quien pulsó después.
- **A ojo**: una cifra. Los cinco más cercanos cobran de 1000 a 200 puntos.
- **Pon orden**: colocar de tres a cinco cosas; se puntúa cada una bien colocada.
- **Bingo**: un cartón de 3 × 4 por móvil. La primera línea vale 500 puntos y el bingo 2000. Hay tres: de números (del 1 al 90, con la pantalla sacando las bolas), con vuestras palabras (productos, nombres, frases de la empresa) y musical. Los dos primeros pueden avanzar solos. En el musical, la música la pone el local; la aplicación no reproduce canciones.
- **Haz piña**: hay que contestar lo mismo que tu equipo sin hablar. Cada equipo se lleva de 0 a 1000 puntos según cuánta gente haya coincidido. Sin equipos, juega la sala entera.
- **Votación**, **nube de palabras** y **respuesta libre**: sin puntos.
- **Reto por equipos**: juegos de pie (mímica, relevos, dibujar). La pantalla lleva reglas, turno, tiempo y marcador; el mando enseña las tarjetas y da los puntos. Cada acierto suma a todas las personas del equipo. En la biblioteca hay retos ya escritos para fiestas («Retos por equipos») y para hacer equipo («Para hacer equipo»), como la torre de papel, el nudo humano o la supervivencia en la Luna.
- **Foto o mensaje**: una diapositiva.

Las cuatro primeras pueden valer doble. Hay una biblioteca de preguntas ya escritas (`PACKS` en `server/templates.js`).

Con equipos, la puntuación es la media de sus miembros.

## Preparación a medida

Servicio aparte de los planes: se ofrece en `/a-medida`, se pide con un formulario que llega a «Mensajes», y el presupuesto se acuerda y se cobra fuera de la aplicación. El precio de partida se cambia o se quita en el panel, en los textos de la web. El juego se prepara en la cuenta de quien administra y se deja en la del cliente con «Entregar a un cliente», en la ficha del evento. También se puede hacer por API o MCP con `admin_evento_entregar`.

## Peticiones a los invitados

También se puede pedir «dos verdades y una mentira»: cada respuesta se convierte en una pregunta con la mentira como opción correcta. En «Añadir una prueba» hay accesos directos para los tres juegos de conocerse.

En la pestaña «Invitados» se escriben hasta diez peticiones, como «una foto tuya de pequeño». Salen de una en una en `/aportar/…`, sin crear cuenta. Lo que contestan se convierte en preguntas de «¿quién ha sido?» con otros invitados como respuestas falsas.

## Estilos por evento

Cada evento tiene estilo, color principal, logotipo y mensaje de bienvenida, y se aplican a la pantalla, los móviles, el cartel y la página de aportaciones. Los estilos y los tipos de evento están en `public/js/catalogo.js`; para añadir uno basta con otra entrada en `TEMAS`. Los tests comprueban que se lea bien.

La pantalla grande, la vista previa del editor y las escenas de la web son el mismo componente (`public/js/escena.js`).

## Sonido

La pantalla genera su propia música con Web Audio (`public/js/sonido.js`): cuatro estilos, con capas distintas para la espera, la pregunta, las pausas y el final. No hay ficheros ni canciones de terceros. Se calla en el bingo y cuando alguien responde al pulsador.

El presentador viene apagado y se activa en cada evento. Usa las voces en español del navegador que proyecta; las frases están en `public/js/locutor.js`. Si hay voz, la cuenta atrás se alarga lo justo para que lea la pregunta. La música, la voz y el volumen se manejan desde el mando, que avisa si la pantalla está sin sonido o sin voces.

## Configuración

Variables de entorno, todas opcionales:

| Variable | Para qué |
| --- | --- |
| `PORT` | Puerto (3000) |
| `BASE_URL` | Dirección pública, por ejemplo `https://midominio.es`. Es la que llevan los QR |
| `DATA_DIR` | Carpeta de la base de datos SQLite y las fotos (`./data`). Es lo que hay que copiar como respaldo |
| `INTRO_MS` | Cuenta atrás antes de cada prueba, en milisegundos (4000; 0 la quita) |
| `TRUST_PROXY` | `1` si hay un proxy inverso delante (Caddy, nginx). `cloudflare` si se llega por un túnel de Cloudflare, y solo si no hay otro camino al servidor. Tiene que dejar pasar WebSocket en `/ws` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Activan los cobros |
| `SMTP_URL`, `CORREO_DE` | Envían los correos: contraseñas, avisos, respuestas y campañas. Necesitan también `BASE_URL` |
| `CORREOS_POR_MINUTO` | Ritmo de envío de correos (30) |
| `LEGAL_NOMBRE`, `LEGAL_NIF`, `LEGAL_DIRECCION`, `LEGAL_CORREO`, `LEGAL_ALOJAMIENTO` | Datos del titular en los textos legales |

`npm run comprobar` dice qué falta para abrir al público.

## Cobros

Los precios y aforos de partida están en `server/plans.js` y se cambian desde el panel. Sin las claves de Stripe todo funciona, pero nadie puede pasar del aforo gratuito pagando en la web.

Para activarlos, crea en Stripe un webhook a `https://tu-dominio/api/stripe` con estos eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` y `charge.refunded`. Activa también el portal de clientes, para que puedan cancelar.

Para vender por transferencia o ayudar a un cliente:

```bash
npm run admin -- plan correo@bar.es local
```

```bash
npm run admin -- evento ABC23 banquete
```

```bash
npm run admin -- clave correo@bar.es
```

La primera activa una suscripción (`quitar` la retira), la segunda sube el aforo de un evento y la tercera genera una contraseña nueva.

## Administración

El primer acceso se da desde el servidor, a una cuenta que ya exista:

```bash
npm run admin -- jefe tu@correo.es
```

`nojefe` lo quita y `sin2fa` quita el segundo paso a quien ha perdido el móvil. Lo que se cambia en el panel se guarda en la tabla `ajustes`, por encima de lo que traen `server/plans.js`, `server/ajustes.js` y `server/marketing.js`. Los artículos de `server/articulos` se cargan una sola vez, la primera que arranca.

Los correos de publicidad exigen confirmación, llevan enlace de baja y salen por una cola (`server/marketing.js`). Las visitas se cuentan sin cookies.

## API y agentes de IA

- Cada cuenta crea claves en `/conexiones` y elige sus permisos: `leer`, `eventos`, `delicado` y, si es de administración, `admin-leer` y `admin`. Solo se guarda su huella.
- API en `/api/v1`, descrita en `/desarrolladores` y en `/openapi.json`.
- Servidor MCP en `/mcp`. Los agentes se conectan con OAuth (PKCE y registro automático) o con una clave.
- `server/operaciones.js` es la única lista: de ella salen los permisos, las herramientas MCP y la documentación. Una ruta que no esté ahí no se puede usar con una clave. Al añadir una ruta de administración, añádela también; hay una prueba que lo comprueba.

## Móviles con mala conexión

- El turno del pulsador es de quien pulsa antes, no de quien llega antes. El servidor mide la red de cada móvil y descuenta lo que tarda, con un tope de 250 ms para que nadie gane mintiendo.
- Los puntos por rapidez cuentan desde que la pregunta aparece en cada móvil.
- Lo pulsado durante un corte se guarda y se envía solo al volver, si la prueba sigue abierta.
- Los topes están al principio de `server/live.js`.

## Límites conocidos

- Un solo proceso: las salas en directo viven en memoria, con copia en disco para sobrevivir a un reinicio.
- El presentador depende de las voces del equipo que proyecta.

## Aplicaciones para Android y iPhone

En `android/` y `ios/`. Cómo instalarlas y publicarlas: `APPS.md`. La página de inicio de las aplicaciones es `/app`, que también se puede instalar desde el navegador.

Los ficheros de `public/js` y `public/css` se escriben en moderno; `server/estaticos.js` los adapta al arrancar a navegadores de 2018 en adelante, y `public/js/arranque.js` añade lo que les falta. Después de tocarlos hay que reiniciar el servidor.

## Tests

```bash
npm test
```

Una sala de 300 móviles con redes distintas, con tiempos de respuesta y reparto de turnos (el número es opcional):

```bash
node test/carga.js 300
```

Cortes de wifi en un navegador de verdad (necesita Playwright):

```bash
node test/moviles/cortes.cjs
```
