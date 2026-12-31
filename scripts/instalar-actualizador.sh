#!/usr/bin/env bash
# Deja el servidor mirando cada cinco minutos si hay una versión nueva en GitHub.   sudo bash scripts/instalar-actualizador.sh
# Para quitarlo: sudo systemctl disable --now haz-pina-actualizar.timer
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(id -u)" = 0 ] || { echo 'Ejecútalo con sudo.'; exit 1; }
ruta=$(pwd); de=$(stat -c %U .)
command -v systemctl > /dev/null || { echo "Este servidor no usa systemd. Añade esta línea en crontab -e:"; echo "*/5 * * * * cd '$ruta' && bash scripts/actualizar.sh"; exit 1; }
sudo -u "$de" docker compose version > /dev/null || { echo "El usuario $de no puede usar docker. Añádelo con: sudo usermod -aG docker $de"; exit 1; }
sudo -u "$de" git fetch origin main || { echo 'Este servidor no puede leer el repositorio de GitHub. Si es privado, crea una clave de despliegue de solo lectura.'; exit 1; }
cat > /etc/systemd/system/haz-pina-actualizar.service <<FIN
[Unit]
Description=Actualiza Haz Piña desde GitHub
After=network-online.target docker.service
[Service]
Type=oneshot
User=$de
WorkingDirectory=$ruta
ExecStart=/bin/bash scripts/actualizar.sh
TimeoutStartSec=30min
FIN
cat > /etc/systemd/system/haz-pina-actualizar.timer <<'FIN'
[Unit]
Description=Mira si hay una versión nueva de Haz Piña
[Timer]
OnBootSec=3min
OnUnitInactiveSec=5min
[Install]
WantedBy=timers.target
FIN
systemctl daemon-reload
systemctl enable --now haz-pina-actualizar.timer
echo 'Listo. El estado se ve en el panel de administración, en Sistema.'
