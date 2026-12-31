#!/usr/bin/env bash
# Mira si hay una versión nueva en la rama main de GitHub y la pone en marcha.
# Lo lanza solo el sistema cada cinco minutos (ver scripts/instalar-actualizador.sh). A mano: bash scripts/actualizar.sh
# Antes de cambiar nada hace una copia; si la versión nueva no arranca, vuelve a la anterior.
set -uo pipefail

principal() {
  cd "$(dirname "$0")/.." || exit 1
  exec 9> .git/actualizar.lock
  flock -n 9 || { echo 'Ya hay una actualización en marcha.'; exit 0; }
  local rama="${RAMA:-main}" viejo nuevo malo=.git/version-mala permiso
  avisa() { docker compose exec -T app node scripts/actualizacion.js "$@"; }
  sano() {
    local i
    for i in $(seq 1 "${ESPERA:-45}"); do docker compose exec -T app node scripts/salud.js > /dev/null 2>&1 && return 0; sleep 2; done
    return 1
  }

  if ! timeout 60 git fetch --quiet origin "$rama"; then avisa error 'No se ha podido preguntar a GitHub.' < /dev/null; exit 1; fi
  viejo=$(git rev-parse HEAD); nuevo=$(git rev-parse FETCH_HEAD)
  if [ "$viejo" = "$nuevo" ] || git merge-base --is-ancestor "$nuevo" "$viejo"; then avisa mirado igual < /dev/null; exit 0; fi
  # Una versión que ya falló no se vuelve a intentar: se espera a que main cambie
  # o a que alguien lo pida desde el panel.
  if [ -f "$malo" ] && [ "$(cat "$malo")" = "$nuevo" ] && [ "$(avisa pedida < /dev/null)" != si ]; then exit 0; fi
  git log --format=%s "$viejo..$nuevo" | avisa mirado nueva
  if ! git merge-base --is-ancestor "$viejo" "$nuevo"; then avisa error 'La copia del servidor tiene cambios que no están en GitHub. Hay que arreglarlo a mano.' < /dev/null; exit 1; fi
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then avisa error 'Hay ficheros del programa cambiados a mano en el servidor. No se ha tocado nada.' < /dev/null; exit 1; fi
  permiso=$(avisa permiso < /dev/null) || permiso='la aplicación no responde'
  if [ "$permiso" != si ]; then echo "Hay versión nueva, pero se espera: $permiso."; exit 0; fi

  echo "Actualizando de ${viejo:0:7} a ${nuevo:0:7}"
  if ! docker compose exec -T app node scripts/copia.js /copias < /dev/null; then avisa error 'No se ha podido hacer la copia de seguridad. No se ha actualizado.' < /dev/null; exit 1; fi
  falla() { # vuelve al programa anterior; los datos no se tocan
    git reset --quiet --keep "$viejo"; echo "$nuevo" > "$malo"
    if [ "${1:-}" = arrancada ]; then docker tag haz-pina:anterior haz-pina:actual && docker compose up -d --no-build app; sano; fi
    avisa error "$2" < /dev/null; exit 1
  }
  docker tag haz-pina:actual haz-pina:anterior 2> /dev/null || falla no 'No se encuentra la versión actual para poder volver a ella. Ejecuta antes: docker compose up -d --build'
  git merge --quiet --ff-only "$nuevo" || falla no 'No se han podido traer los cambios.'
  # Construir tarda; mientras tanto la versión de siempre sigue funcionando.
  VERSION="$nuevo" docker compose build app || falla no 'La versión nueva no se ha podido construir. Sigue funcionando la anterior.'
  permiso=$(avisa permiso < /dev/null) || permiso='la aplicación no responde'
  if [ "$permiso" != si ]; then # ha empezado una partida mientras se construía: se deja para luego
    git reset --quiet --keep "$viejo"; docker tag haz-pina:anterior haz-pina:actual; echo "Se espera: $permiso."; exit 0
  fi
  docker compose up -d --no-build app || falla arrancada 'La versión nueva no ha arrancado. Se ha vuelto a la anterior.'
  sano || falla arrancada 'La versión nueva no respondía. Se ha vuelto a la anterior.'
  docker compose up -d --no-build > /dev/null 2>&1 # por si ha cambiado algo de los demás servicios
  rm -f "$malo"; avisa hecha "$nuevo" < /dev/null; docker image prune -f > /dev/null 2>&1
  echo 'Actualizada.'
}
# Todo va dentro de una función para que el propio guion se pueda actualizar mientras corre.
principal "$@"; exit
