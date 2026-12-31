#!/bin/bash
# Instala la aplicación en el emulador o móvil conectado y juega una partida dentro de ella.
#   test/moviles/aparato.sh <apk> <carpeta de capturas>     (con el servidor en el puerto 3000 de este ordenador)
set -e
apk=$1 dir=$2 app=com.hazpina.app.prueba
adb install -r -g "$apk"
adb logcat -c || true
adb reverse tcp:3000 tcp:3000 # el "localhost" del aparato es este ordenador
adb shell am start -W -n $app/com.hazpina.app.Principal --es servidor http://localhost:3000
for i in $(seq 30); do pid=$(adb shell pidof $app | tr -d '\r'); [ -n "$pid" ] && adb shell cat /proc/net/unix | grep -q "webview_devtools_remote_$pid" && break; sleep 1; done
adb forward tcp:9333 "localabstract:webview_devtools_remote_$pid"
mkdir -p "$dir"
fallo=0
EXIGE_VOZ=1 FOTO_ADB=1 node test/moviles/partida.js http://127.0.0.1:9333 http://localhost:3000 "$dir" http://localhost:3000 || fallo=1
# Los enlaces a la pantalla grande la ponen en horizontal; volver atrás no cierra la aplicación.
adb shell input keyevent 4; sleep 2
adb shell pidof $app > /dev/null || { echo "La aplicación se cierra al volver atrás"; fallo=1; }
adb logcat -d | grep -A25 "FATAL EXCEPTION" | tee "$dir/errores.txt" | head -40
grep -q "$app" "$dir/errores.txt" && fallo=1
exit $fallo
