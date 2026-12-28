# Haz Piña

Concursos en directo para bares, celebraciones y empresas. Se proyecta en una pantalla y la gente juega con su móvil, escaneando un QR o escribiendo un código de 5 caracteres. Sin instalar nada.

## Arrancar

Necesita Node 22.13 o posterior.

```bash
npm install
npm start
```

Abre `http://localhost:3000`. Para probar con móviles de verdad en la misma wifi, entra desde el ordenador con su IP (`http://192.168.x.x:3000`) en vez de `localhost`: el QR lleva la dirección con la que tú has entrado.

## Páginas

| Ruta | Quién la usa |
| --- | --- |
| `/` | Web pública, precios y entrada con código |
| `/panel` | Eventos y suscripciones de quien organiza |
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
- **Bingo musical**: un cartón de 3 × 4 por móvil. La primera línea vale 500 puntos y el bingo 2000. La música la pone el local; la aplicación no reproduce canciones.
- **Votación**, **nube de palabras** y **respuesta libre**: sin puntos.
- **Foto o mensaje**: una diapositiva.

Las cuatro primeras pueden valer doble. Hay una biblioteca de preguntas ya escritas (`PACKS` en `server/templates.js`).

Con equipos, la puntuación es la media de sus miembros.

## Estilos por evento

Cada evento tiene estilo, color principal, logotipo y mensaje de bienvenida, y se aplican a la pantalla, los móviles, el cartel y la página de aportaciones. Los estilos y los tipos de evento están en `public/js/catalogo.js`; para añadir uno basta con otra entrada en `TEMAS`. Los tests comprueban que se lea bien.

La pantalla grande, la vista previa del editor y la demostración de la portada son el mismo componente (`public/js/escena.js`).

## Configuración

Variables de entorno, todas opcionales:

| Variable | Para qué |
| --- | --- |
| `PORT` | Puerto (3000) |
| `BASE_URL` | Dirección pública, por ejemplo `https://midominio.es`. Es la que llevan los QR |
| `DATA_DIR` | Carpeta de la base de datos SQLite y las fotos (`./data`). Es lo que hay que copiar como respaldo |
| `INTRO_MS` | Cuenta atrás antes de cada prueba, en milisegundos (4000; 0 la quita) |
| `TRUST_PROXY` | `1` si hay un proxy inverso delante (Caddy, nginx). Tiene que dejar pasar WebSocket en `/ws` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Activan los cobros |

## Cobros

Precios y aforos están en `server/plans.js`. Sin las claves de Stripe todo funciona, pero nadie puede pasar del aforo gratuito pagando en la web.

Para activarlos, crea en Stripe un webhook a `https://tu-dominio/api/stripe` con estos eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated` y `customer.subscription.deleted`. Activa también el portal de clientes, para que puedan cancelar.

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

## Límites conocidos

- Un solo proceso: las salas en directo viven en memoria, con copia en disco para sobrevivir a un reinicio.
- No envía correos. Las contraseñas olvidadas se cambian con `npm run admin -- clave`.

## Tests

```bash
npm test
```
