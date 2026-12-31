# Abrir Haz Piña al público

Calcula una tarde, más lo que tarden en verificarte Stripe y el proveedor de correo.

## 1. Lo que tienes que contratar

| Qué | Para qué |
| --- | --- |
| Dominio `hazpina.com` (y mejor también `hazpiña.com`) | La dirección de la web y de los QR |
| Un servidor Linux con 2 GB de memoria y Docker | Donde funciona la aplicación. Mejor en la Unión Europea, por los datos |
| Cuenta de Stripe | Cobrar con tarjeta |
| Un correo con envío SMTP | Recuperar contraseñas, contestar mensajes y mandar campañas |

En el dominio, crea un registro `A` que apunte a la IP del servidor. En el servidor, abre los puertos 80 y 443. Con un túnel de Cloudflare no hace falta ninguna de las dos cosas.

## 2. Poner en marcha

En el servidor, dentro de la carpeta del proyecto, crea el fichero de ajustes y rellénalo:

```bash
cp ajustes.ejemplo.txt ajustes.txt && chmod 600 ajustes.txt && nano ajustes.txt
```

Guarda el dominio, para no repetirlo en cada orden:

```bash
echo "DOMINIO=hazpina.com" > .env
```

Si la web sale a internet por un **túnel de Cloudflare**, ejecuta también esto. Así no se arranca Caddy ni se abren puertos, y la aplicación distingue a cada visitante. Si Caddy ya estaba en marcha en este servidor, quítalo antes, porque si no seguiría abierto a internet:

```bash
docker compose rm -sf caddy
```

Después activa el túnel:

```bash
echo "COMPOSE_FILE=compose.yml:compose.tunel.yml" >> .env
```

- En Cloudflare, el túnel tiene que apuntar a `http://localhost:3000`. Si ese puerto está ocupado, añade `PUERTO=3001` al mismo fichero y cámbialo también en el túnel.
- Si `cloudflared` está en un contenedor, conéctalo a la red de la aplicación y usa `http://app:3000`.
- No abras a internet el puerto de la aplicación: se fía de lo que dice Cloudflare sobre quién la visita.

Prepara la carpeta de las copias:

```bash
mkdir -p copias && sudo chown 1000:1000 copias
```

Arranca. El certificado HTTPS se pide y se renueva solo:

```bash
docker compose up -d --build
```

Crea tu cuenta en la web y dale acceso al panel de administración:

```bash
docker compose exec app npm run admin -- jefe tu@correo.es
```

Vuelve a entrar y abre `https://hazpina.com/admin`. En «Sistema», activa el segundo paso: esa cuenta ve los datos de todos.

## 3. Cobros

Haz primero todo esto en el modo de prueba de Stripe.

1. Copia la clave secreta en `STRIPE_SECRET_KEY`.
2. Crea un webhook a `https://hazpina.com/api/stripe` con estos eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` y `charge.refunded`. Copia su secreto en `STRIPE_WEBHOOK_SECRET`.
3. Activa el portal de clientes y permite cancelar suscripciones, eligiendo que terminen al final del periodo pagado. Desde ahí se dan de baja y descargan sus facturas.
4. Rellena los datos de tu empresa y tu NIF, que salen en las facturas.
5. Vuelve a ejecutar `docker compose up -d`. Crea una cuenta solo para probar, compra un plan con la tarjeta de prueba `4242 4242 4242 4242` y mira que suba el aforo.
6. Borra esa cuenta con `docker compose exec app npm run admin -- borrar CORREO seguro`, para que no se quede con planes de mentira.
7. Repite los pasos del 1 al 4 con el modo real de Stripe, haz una compra de verdad y devuélvetela desde Stripe.

Los precios se cambian en el panel, en «Ventas y precios». Son finales, con impuestos incluidos. Allí también se crean los cupones.

**Pregunta a tu gestoría** por el alta de actividad, el IVA (sobre todo si vendes fuera de España) y si las facturas de Stripe te sirven o necesitas un programa de facturación. La aplicación no calcula ni declara impuestos.

## 4. Comprobar

Dice qué falta, sin enseñar ninguna clave:

```bash
docker compose exec app npm run comprobar
```

Antes de vender, haz un ensayo en un local real: la tele que vayas a usar, su wifi, varios móviles distintos y el volumen puesto.

La voz del presentador viene apagada. La pone el ordenador de la pantalla y en algunos suena mal: escúchala antes de activarla. En Windows, Edge suele traer las mejores voces en español. El mando avisa si no hay ninguna.

## 5. Copias de seguridad

Una copia a mano, que conserva las 14 últimas:

```bash
docker compose exec -T app npm run copia -- /copias
```

Para que se haga cada noche, añade esta línea en `crontab -e`, con la ruta de tu carpeta:

```
15 5 * * * cd /ruta/al/proyecto && docker compose exec -T app npm run copia -- /copias
```

Guarda también esas copias fuera del servidor. Si se rompe, las que estén dentro se pierden con él.

Para volver a una copia, para la aplicación, recupérala y arranca. Cambia `NOMBRE` por la carpeta de la copia. No se borra nada: los datos que había quedan apartados.

```bash
docker compose stop app
```

```bash
docker compose run --rm --no-deps app npm run recuperar -- /copias/NOMBRE
```

```bash
docker compose start app
```

Recupera los pagos que entraron después de esa copia, leyéndolos de Stripe:

```bash
docker compose exec app npm run repasar
```

Cuando compruebes que todo está bien, borra la carpeta `antes-…` que ha quedado en los datos: contiene información personal.

## 6. Actualizaciones automáticas

El servidor puede mirar cada cinco minutos si hay una versión nueva en la rama `main` de GitHub y ponerla solo. Para activarlo:

```bash
sudo bash scripts/instalar-actualizador.sh
```

- Solo se publica lo que esté en `main`. Protege esa rama en GitHub: quien pueda escribir en ella puede cambiar tu web.
- Actualiza entre las 4:00 y las 8:00 y nunca con gente jugando. El horario se cambia en el panel, en «Sistema», donde también hay dos botones para no esperar: «Actualizar ahora» lo hace en cuanto no juegue nadie, y «Forzar actualización» lo hace aunque haya partidas. Se cortan unos segundos y siguen donde estaban. El servidor atiende la petición en menos de cinco minutos.
- Antes hace una copia. Si la versión nueva no arranca, vuelve a la anterior y lo avisa en el panel.
- No toques a mano los ficheros del programa en el servidor: si encuentra cambios, no actualiza.
- La carpeta del servidor tiene que haberse descargado con `git clone` y estar en `main`. Si el repositorio es privado, dale antes una clave al servidor (más abajo).
- Al fusionar una propuesta de cambios en GitHub, usa «Create a merge commit». Con «Squash» o «Rebase», un servidor que ya tenga esos cambios no podría actualizarse solo.

Lo que ha hecho se ve con:

```bash
journalctl -u haz-pina-actualizar -n 50
```

### Con el repositorio privado

El servidor lee GitHub con una clave propia, que solo sirve para este repositorio y no puede cambiar nada. Hazlo en la carpeta del proyecto, con el usuario dueño de la carpeta y sin `sudo`.

Crea la clave y enseña la parte pública:

```bash
mkdir -p -m 700 ~/.ssh && ssh-keygen -t ed25519 -N "" -C "servidor hazpina.com" -f ~/.ssh/hazpina && cat ~/.ssh/hazpina.pub
```

Copia la línea que empieza por `ssh-ed25519`. En GitHub, dentro del repositorio, entra en «Settings», «Deploy keys», «Add deploy key». Pégala y deja sin marcar «Allow write access».

Haz que esta carpeta use la clave:

```bash
git config core.sshCommand "ssh -i ~/.ssh/hazpina -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new" && git remote set-url origin git@github.com:daniellop87/b2team.git
```

Comprueba que puede leerlo:

```bash
git fetch origin main && echo Conectado
```

## 7. Gestionarlo con un agente de IA

1. En Claude, abre los ajustes, entra en «Conectores», añade uno personalizado y pega `https://TU-DOMINIO/mcp`.
2. Entra con tu cuenta de administración y marca qué puede hacer. Empieza por «Ver toda la plataforma» y añade lo demás cuando lo necesites.
3. «Acciones delicadas» permite borrar, enviar campañas, contestar correos, abrir el portal de pagos y cancelar suscripciones. Márcalo solo si vas a revisar cada acción antes de aceptarla: los mensajes y nombres los escribe gente de fuera y podrían intentar engañar al agente.

Lo que cambie en la plataforma queda en «Sistema», en «Quién ha hecho qué», con el nombre de la conexión. Se quita desde `/conexiones`. Cambiar la contraseña quita todas las claves y agentes.

## 8. Día a día

Si ya vendías con una versión anterior al panel, ejecuta una vez `docker compose exec app npm run repasar`: apunta en «Ventas» los pagos de los últimos 30 días.

Casi todo se hace desde `/admin`: clientes, ventas, precios, cupones, blog, campañas, mensajes y textos de la web. Desde el servidor también puedes hacer lo siguiente.

Actualizar a mano. Hazlo cuando no haya eventos en marcha; si los hay, se cortan unos segundos y siguen donde estaban:

```bash
git pull && docker compose up -d --build
```

Ver los clientes y sus planes:

```bash
docker compose exec app npm run admin -- clientes
```

Activar un plan a quien te paga por transferencia:

```bash
docker compose exec app npm run admin -- plan correo@bar.es local
```

Ver los errores. Si aparece «COBRO SIN CUENTA» o «COBRO SIN EVENTO», alguien ha pagado algo que ya había borrado y hay que devolvérselo:

```bash
docker compose logs --tail 100 app
```

Usa un servicio de vigilancia que abra `https://hazpina.com/salud` cada pocos minutos y te avise si deja de responder.

Las aplicaciones de Android y iPhone se preparan aparte, cuando la web ya funciona: ver `APPS.md`.

## 9. Darte a conocer

1. Da de alta la web en Google Search Console, pega su código en «Textos de la web» y manda allí la dirección `/sitemap.xml`.
2. En «Visitas» hay un creador de enlaces. Usa uno distinto para cada anuncio, cartel o red social y verás cuál trae clientes.
3. Antes de mandar una campaña, configura SPF, DKIM y DMARC con tu proveedor de correo y mira cuántos envíos al día permite. Si te pide ir más despacio, cambia `CORREOS_POR_MINUTO` en los ajustes.
4. Las campañas solo llegan a quien ha pedido recibirlas y lo ha confirmado. No cargues listas compradas: es ilegal y estropea la reputación de tu correo.

## 10. Antes de anunciarte

- Haz que un abogado revise los textos de `server/legal.js`. Describen lo que hace la aplicación, pero son una base, no asesoramiento legal.
- Consulta la marca «Haz Piña» en la OEPM y regístrala si está libre.
- Firma o acepta los contratos de tratamiento de datos de tu servidor, de Stripe y del correo.
