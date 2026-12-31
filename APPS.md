# Haz Piña en Android y iPhone

Nadie necesita instalar nada para jugar: se escanea el QR y se juega en el navegador. Las aplicaciones sirven para organizar, para jugar a menudo y para poner el concurso en una tele con Android.

| Forma | Para quién | Qué cuesta |
|---|---|---|
| **Añadir a la pantalla de inicio** | Cualquier iPhone o Android. Funciona en cuanto la web esté publicada. | Nada |
| **APK de Android** | Se instala directamente, sin tienda. | Nada |
| **Google Play** | Quien busca en la tienda. | 25 $ una vez |
| **App Store** | Quien busca en la tienda. En iPhone es la única forma de instalar una aplicación de verdad. | 99 $ al año |

Las aplicaciones abren tu web, así que **la web tiene que estar publicada** (ver `PUBLICAR.md`). Cuando cambias la web, las aplicaciones cambian solas: no hay que volver a subirlas.

## Qué móviles valen

- **Android 5 o posterior**, con el componente «Android System WebView» en la versión 69 (2018) o más nueva. Se actualiza solo desde Play Store; si es demasiado viejo, la aplicación lo dice.
- **iPhone con iOS 15 o posterior** para la aplicación (iPhone 6s y posteriores). En Safari está preparada para iOS 13.4 en adelante.
- **Televisores y cajas con Android TV**: sale en el menú con su propio cartel.

## Probar ya el APK

El fichero `app-debug.apk` es la versión de prueba. Se instala junto a la definitiva y deja elegir qué servidor abrir.

1. Pásalo al móvil y ábrelo. Android pedirá permiso para instalar aplicaciones de ese origen.
   Si tienes una versión de prueba anterior a esta y no se deja instalar, desinstálala primero.
2. Escribe la dirección de tu web o la del ordenador que la tiene encendida, por ejemplo `http://192.168.1.20:3000`. El móvil y el ordenador tienen que estar en el mismo wifi.

El APK recién hecho está siempre en GitHub: pestaña **Actions**, flujo **Aplicaciones**, apartado **Artifacts**, `hazpina-prueba`.

## Versión definitiva de Android

Abre siempre `https://hazpina.com`. Si usas otro dominio, cámbialo en la segunda línea de código de `android/app/build.gradle` y en `ios/`.

### 1. Crear tu clave de firma (una sola vez)

La clave demuestra que las actualizaciones son tuyas. **Si la pierdes no podrás actualizar el APK que repartas; si te la roban, otros podrán hacerlo.** Guárdala en dos sitios y no la subas nunca a GitHub.

```bash
keytool -genkeypair -v -keystore hazpina.jks -alias hazpina -keyalg RSA -keysize 4096 -validity 10000
```

### 2. Compilar

**En GitHub**, sin instalar nada. En *Settings → Secrets and variables → Actions* crea dos secretos:

- `PINA_ALMACEN_BASE64`: el resultado de `base64 -w0 hazpina.jks`
- `PINA_ALMACEN_CLAVE`: la contraseña que pusiste

Después, en **Actions → Android para la tienda → Run workflow**. Salen dos ficheros: `app-release.aab` para Google Play y `app-release.apk` para repartirlo tú.

**En tu ordenador**, con Android Studio: abre la carpeta `android` y usa *Build → Generate Signed App Bundle / APK*. Google Play rechaza un número de versión repetido: antes de cada subida, cambia el `1` de `versionCode` en `android/app/build.gradle` por uno mayor que el último que subiste. En GitHub sube solo, a partir de 1001.

### 3. Que los QR se abran en la aplicación

Copia la huella SHA-256 de tu clave en `ANDROID_SHA256`, dentro de `ajustes.txt`, y reinicia el servidor:

```bash
keytool -list -v -keystore hazpina.jks -alias hazpina
```

Google Play vuelve a firmar con otra clave: añade también su huella (*Play Console → Integridad de la aplicación*), separada por una coma.

### 4. Subirla a Google Play

1. Crea la cuenta en [play.google.com/console](https://play.google.com/console). Con una cuenta **personal** nueva, Google exige una prueba cerrada con 12 personas durante 14 días antes de publicar. Con una cuenta **de empresa** no.
2. Crea la aplicación, sube el `.aab` y rellena la ficha. La política de privacidad está en `/legal/privacidad`.
3. En *Seguridad de los datos* declara: correo y nombre de quien organiza, y nombre y fotos de quien participa. La dirección para pedir el borrado de la cuenta es `https://hazpina.com/legal/privacidad#borrar-cuenta`.
4. En *Clasificación de contenido* di que hay contenido de usuarios. Se puede denunciar desde la propia aplicación (`/legal/denunciar`), como piden Google y Apple. Mira ese correo a menudo.
5. En *Acceso a la aplicación* da un usuario de prueba para que puedan revisarla.

## iPhone

### Sin App Store

En Safari: **Compartir → Añadir a pantalla de inicio**. Queda con su icono y a pantalla completa. Es lo recomendable para empezar.

### Con App Store

Apple solo permite crear la aplicación instalable con una cuenta de desarrollador y un Mac.

1. Date de alta en [developer.apple.com](https://developer.apple.com/programs/) (99 $ al año).
2. En el Mac, con Xcode instalado:

```bash
brew install xcodegen
```

```bash
cd ios && xcodegen && open HazPina.xcodeproj
```

3. En *Signing & Capabilities* elige tu equipo. Conecta el iPhone y dale a ▶ para probarla.
4. *Product → Archive → Distribute App* la envía a App Store Connect. En cada subida nueva aumenta `CURRENT_PROJECT_VERSION` en `ios/project.yml` y vuelve a ejecutar `xcodegen`.
5. En la ficha de la App Store:
   - **Privacidad de la app**: marca nombre, correo, fotos y otro contenido del usuario, vinculados a la persona y sin seguimiento.
   - **Política de privacidad**: `https://hazpina.com/legal/privacidad`.
   - **Información para la revisión**: un usuario y una contraseña de prueba.
6. Pon tu Team ID en `APPLE_EQUIPO`, dentro de `ajustes.txt`, para que los QR se abran en la aplicación.

**Aviso:** Apple rechaza a veces las aplicaciones que son «solo una web» (norma 4.2). Esta tiene lector de QR, cámara, voz, impresión y pantalla grande, pero no hay garantía de que la acepten.

## Por qué no se venden planes dentro de las aplicaciones

Apple y Google obligan a cobrar con su propio sistema, que se queda entre un 15 y un 30 %. Para cumplir sus normas, dentro de las aplicaciones no aparecen precios ni botones de compra. Los planes se contratan en la web y valen también en la aplicación.

## Cómo se prueba

En cada cambio, GitHub enciende el servidor y juega una partida entera dentro de la aplicación en Android 9, 11, 14 y 16, y otra en el simulador de iPhone. Además repasa todas las pantallas buscando textos cortados, montados o demasiado pequeños, también con el Safari de iOS 15. Las capturas quedan en **Actions → Aplicaciones → Artifacts**.

Para probar en un móvil o emulador conectado a tu ordenador, con el servidor en el puerto 3000:

```bash
test/moviles/aparato.sh android/app/build/outputs/apk/debug/app-debug.apk capturas
```
