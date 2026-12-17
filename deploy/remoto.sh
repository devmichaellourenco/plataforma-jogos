#!/usr/bin/env bash
# Roda na máquina, como root, chamado pelo deploy.sh: remoto.sh <pasta enviada> <domínio>
# Se algo der errado, volta o Caddy e a versão anterior e confere o MIL.
set -euo pipefail
NEW="$1"; DOMAIN="$2"
APP=/opt/pedemesa
PORT=8788
CADDYFILE=/etc/caddy/Caddyfile
SITE=/etc/caddy/sites/pedemesa.caddy
IMPORT='import /etc/caddy/sites/*.caddy'
STAMP="$(date -u +%Y%m%d-%H%M%S)"

die() { echo "PAROU: $*" >&2; exit 1; }
healthy() { [[ "$(curl -fsS -m 5 "http://127.0.0.1:$1/saude" 2>/dev/null)" == *'"ok":true'* ]]; }
wait_healthy() { for _ in $(seq 1 15); do healthy "$1" && return 0; sleep 1; done; return 1; }
validate() { runuser -u caddy -- env HOME=/var/lib/caddy caddy validate --adapter caddyfile --config "$CADDYFILE" >/tmp/pedemesa-caddy.log 2>&1; }

# ---- Conferências: até aqui nada muda
healthy 8787 || die "o MIL não responde na porta 8787. Nada foi alterado."
validate || { tail -5 /tmp/pedemesa-caddy.log >&2; die "o Caddyfile atual já não passa na validação. Nada foi alterado."; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=5)?0:1)' || die "é preciso Node 22.5 ou mais novo."
if [ -n "$(ss -Hltn "sport = :$PORT")" ] && ! systemctl is-active --quiet pedemesa; then die "a porta $PORT já está em uso por outro programa."; fi
free_mb="$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)"
systemctl is-active --quiet pedemesa || [ "$free_mb" -ge 200 ] || die "só há $free_mb MB de memória livre; o Pé de Mesa precisa de 200."
[ "$(df -Pm / | awk 'NR==2 {print $4}')" -ge 500 ] || die "há menos de 500 MB livres em disco."

# ---- Volta tudo se algum passo falhar
had_app=0; [ -f "$APP/server.mjs" ] && had_app=1
had_site=0; [ -f "$SITE" ] && had_site=1
caddy_touched=0; app_touched=0
undo() {
  local code=$?
  trap - EXIT
  [ "$code" = 0 ] && return
  echo "== Desfazendo" >&2
  if [ "$caddy_touched" = 1 ]; then
    cp -p "$CADDYFILE.antes-pedemesa-$STAMP" "$CADDYFILE"
    if [ "$had_site" = 1 ]; then cp -p "$SITE.antes" "$SITE"; else rm -f "$SITE"; fi
    systemctl reload caddy || true
  fi
  if [ "$app_touched" = 1 ]; then
    if [ "$had_app" = 1 ]; then
      cp -p "$APP/server.mjs.antes" "$APP/server.mjs"
      if [ -d "$APP/site.antes" ]; then rm -rf "$APP/site"; mv "$APP/site.antes" "$APP/site"; fi
      systemctl restart pedemesa || true
    else
      systemctl disable --now pedemesa >/dev/null 2>&1 || true
    fi
  fi
  healthy 8787 && echo "O MIL continua respondendo." >&2 || echo "ATENÇÃO: o MIL não está respondendo." >&2
  exit "$code"
}
trap undo EXIT

# ---- Programa: o serviço só escreve em data e backups
id pedemesa >/dev/null 2>&1 || useradd --system --home-dir "$APP" --no-create-home --shell /usr/sbin/nologin pedemesa
install -d -m 755 "$APP"
install -d -m 700 -o pedemesa -g pedemesa "$APP/data" "$APP/backups"
[ -f "$APP/pedemesa.env" ] || install -m 600 /dev/null "$APP/pedemesa.env"
if [ "$had_app" = 1 ]; then cp -p "$APP/server.mjs" "$APP/server.mjs.antes"; fi
rm -rf "$APP/site.novo"; cp -R "$NEW/site" "$APP/site.novo"
chown -R root:root "$APP/site.novo"; chmod -R u=rwX,go=rX "$APP/site.novo"
app_touched=1
rm -rf "$APP/site.antes"
[ ! -d "$APP/site" ] || mv "$APP/site" "$APP/site.antes"
mv "$APP/site.novo" "$APP/site"
install -m 644 "$NEW/server.mjs" "$APP/server.mjs"
install -m 755 "$NEW/backup.sh" "$APP/backup.sh"

cat > /etc/systemd/system/pedemesa.service <<EOF
[Unit]
Description=Pé de Mesa - servidor das mesas online
After=network.target

[Service]
User=pedemesa
Environment=PORT=$PORT
Environment=ALLOWED_ORIGINS=https://$DOMAIN
Environment=DB_FILE=$APP/data/pedemesa.db
Environment=COOKIE_SECURE=1
Environment=NODE_OPTIONS=--max-old-space-size=160
# Segredos (RESEND_API_KEY, MAIL_FROM) ficam só na máquina, neste arquivo.
EnvironmentFile=-$APP/pedemesa.env
WorkingDirectory=$APP
ExecStart=$(command -v node) $APP/server.mjs
Restart=always
RestartSec=2
# Se faltar memória, quem cai é o Pé de Mesa, não o MIL.
MemoryMax=300M
OOMScoreAdjust=500

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/pedemesa-backup.service <<EOF
[Unit]
Description=Pé de Mesa - cópia do banco

[Service]
Type=oneshot
User=pedemesa
ExecStart=/bin/bash $APP/backup.sh
EOF
cat > /etc/systemd/system/pedemesa-backup.timer <<EOF
[Unit]
Description=Pé de Mesa - cópia diária do banco

[Timer]
OnCalendar=*-*-* 06:50:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
command -v sqlite3 >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y sqlite3 >/dev/null
systemctl daemon-reload
systemctl enable pedemesa >/dev/null 2>&1
systemctl restart pedemesa
wait_healthy "$PORT" || { journalctl -u pedemesa -n 15 --no-pager >&2 || true; die "o Pé de Mesa não respondeu na porta $PORT."; }
systemctl enable --now pedemesa-backup.timer >/dev/null 2>&1

# ---- Caddy: arquivo próprio e uma linha a mais no Caddyfile, nunca reescrito
cp -p "$CADDYFILE" "$CADDYFILE.antes-pedemesa-$STAMP"
install -d -m 755 /etc/caddy/sites
if [ "$had_site" = 1 ]; then cp -p "$SITE" "$SITE.antes"; fi
caddy_touched=1
cat > "$SITE" <<EOF
$DOMAIN {
	encode gzip
	@servidor path /ws /api/* /saude
	handle @servidor {
		reverse_proxy 127.0.0.1:$PORT
	}
	# O aplicativo e a página nunca ficam velhos; os arquivos com nome por versão valem para sempre.
	@fresco path /sw.js /manifest.webmanifest /index.html /
	header @fresco Cache-Control "no-cache"
	@versionado path /assets/*
	header @versionado Cache-Control "public, max-age=31536000, immutable"
	handle {
		root * $APP/site
		try_files {path} /index.html
		file_server
	}
}
EOF
chmod 644 "$SITE"
grep -qxF "$IMPORT" "$CADDYFILE" || printf '\n# Outros sites desta máquina\n%s\n' "$IMPORT" >> "$CADDYFILE"
validate || { tail -5 /tmp/pedemesa-caddy.log >&2; die "o Caddy recusou a configuração nova."; }
systemctl reload caddy || die "o Caddy não recarregou."
sleep 1
wait_healthy 8787 || die "o MIL parou de responder."
# Guarda só as 5 cópias mais novas do Caddyfile.
find /etc/caddy -maxdepth 1 -name 'Caddyfile.antes-pedemesa-*' | sort -r | tail -n +6 | xargs -r rm -f
echo "Pé de Mesa ligado na porta $PORT, com $free_mb MB livres antes de começar."
