#!/usr/bin/env bash
# Publica o Pé de Mesa na máquina do Google Cloud: o servidor da mesa online e, por enquanto, o site.
# Uso: PEDEMESA_HOST=1.2.3.4 PEDEMESA_DOMAIN=jogo.exemplo.com deploy/deploy.sh
# ATENÇÃO: troca o Caddyfile da máquina inteira. Não use a máquina do Pé de Mesa sem antes juntar os dois sites no Caddyfile.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${PEDEMESA_HOST:?Diga o IP da máquina: PEDEMESA_HOST=1.2.3.4 deploy/deploy.sh}"
# Sem domínio próprio, o sslip.io aponta o nome para o IP e permite o certificado HTTPS gratuito.
DOMAIN="${PEDEMESA_DOMAIN:-${HOST//./-}.sslip.io}"
KEY="${PEDEMESA_SSH_KEY:-$HOME/.ssh/pedemesa_gcp}"
# Endereços de onde o site pode abrir a mesa (o próprio domínio e, depois, o da Vercel).
ORIGINS="${PEDEMESA_ORIGINS:-https://$DOMAIN}"
SSH=(ssh -i "$KEY" -o BatchMode=yes "pedemesa@$HOST")

echo "== Testes"
npm run check >/dev/null

echo "== Build ($DOMAIN)"
npm run build:server >/dev/null
VITE_SERVER="wss://$DOMAIN/ws" VITE_SITE_URL="https://$DOMAIN" npm run build >/dev/null

echo "== Node da máquina"
# O banco usa node:sqlite, que só existe a partir do Node 22.5.
"${SSH[@]}" 'node -e "const [a,b]=process.versions.node.split(\".\").map(Number); process.exit(a>22||(a===22&&b>=5)?0:1)"' \
  || { echo "A máquina precisa do Node 22.5 ou mais novo (o banco usa node:sqlite)."; exit 1; }

echo "== Envio"
"${SSH[@]}" 'sudo mkdir -p /opt/pedemesa/site /opt/pedemesa/data && sudo touch /opt/pedemesa/pedemesa.env && sudo chmod 600 /opt/pedemesa/pedemesa.env && sudo chown -R pedemesa:pedemesa /opt/pedemesa && sudo chmod 700 /opt/pedemesa/data'
scp -q -i "$KEY" -o BatchMode=yes dist-server/server.mjs "pedemesa@$HOST:/opt/pedemesa/server.mjs"
scp -q -i "$KEY" -o BatchMode=yes deploy/backup.sh "pedemesa@$HOST:/opt/pedemesa/backup.sh"
tar -C dist -czf - . | "${SSH[@]}" 'rm -rf /opt/pedemesa/site.new && mkdir /opt/pedemesa/site.new && tar -C /opt/pedemesa/site.new -xzf - && rm -rf /opt/pedemesa/site && mv /opt/pedemesa/site.new /opt/pedemesa/site'

echo "== Serviço e HTTPS"
"${SSH[@]}" "sudo tee /etc/systemd/system/pedemesa.service >/dev/null" <<EOF
[Unit]
Description=Pé de Mesa - servidor da mesa online
After=network.target

[Service]
User=pedemesa
Environment=PORT=8787
Environment=ALLOWED_ORIGINS=$ORIGINS
Environment=DB_FILE=/opt/pedemesa/data/pedemesa.db
Environment=COOKIE_SECURE=1
# Segredos (RESEND_API_KEY, MAIL_FROM) ficam só na máquina, neste arquivo.
EnvironmentFile=-/opt/pedemesa/pedemesa.env
ExecStart=/usr/bin/node /opt/pedemesa/server.mjs
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

echo "== Cópia diária do banco"
"${SSH[@]}" 'command -v sqlite3 >/dev/null || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y sqlite3 >/dev/null'
"${SSH[@]}" "sudo tee /etc/systemd/system/pedemesa-backup.service >/dev/null" <<EOF
[Unit]
Description=Pé de Mesa - cópia do banco

[Service]
Type=oneshot
User=pedemesa
ExecStart=/bin/bash /opt/pedemesa/backup.sh
EOF
"${SSH[@]}" "sudo tee /etc/systemd/system/pedemesa-backup.timer >/dev/null" <<EOF
[Unit]
Description=Pé de Mesa - cópia diária do banco

[Timer]
OnCalendar=*-*-* 06:30:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
"${SSH[@]}" 'sudo systemctl daemon-reload && sudo systemctl enable --now pedemesa-backup.timer >/dev/null 2>&1'

"${SSH[@]}" "sudo tee /etc/caddy/Caddyfile >/dev/null" <<EOF
$DOMAIN {
	encode gzip
	handle /ws {
		reverse_proxy 127.0.0.1:8787
	}
	handle /api/* {
		reverse_proxy 127.0.0.1:8787
	}
	handle /saude {
		reverse_proxy 127.0.0.1:8787
	}
	# O serviço do aplicativo e a página nunca ficam velhos; os arquivos com nome por versão valem para sempre.
	@fresco path /sw.js /manifest.webmanifest /index.html /
	header @fresco Cache-Control "no-cache"
	@versionado path /assets/*
	header @versionado Cache-Control "public, max-age=31536000, immutable"
	handle {
		root * /opt/pedemesa/site
		try_files {path} /index.html
		file_server
	}
}
EOF

"${SSH[@]}" 'sudo systemctl daemon-reload && sudo systemctl enable --now pedemesa >/dev/null 2>&1 && sudo systemctl restart pedemesa && sudo systemctl reload caddy || sudo systemctl restart caddy'
sleep 2
"${SSH[@]}" 'curl -s 127.0.0.1:8787/saude; echo'
echo "== Pronto: https://$DOMAIN"
