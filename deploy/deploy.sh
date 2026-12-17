#!/usr/bin/env bash
# Publica o Pé de Mesa na máquina do Google Cloud que já roda o MIL, sem mexer no MIL.
#
#   deploy/deploy.sh ler        só lê a máquina: memória, disco, portas, serviços e Caddyfile
#   deploy/deploy.sh publicar   testa, monta, envia e liga
#
# Cada publicação do MIL reescreve o Caddyfile e tira a linha que liga o Pé de Mesa.
# Quando isso acontecer, rode "publicar" de novo.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${PEDEMESA_HOST:-35.231.72.131}"
LOGIN="${PEDEMESA_LOGIN:-mil}"
KEY="${PEDEMESA_SSH_KEY:-$HOME/.ssh/mil_gcp}"
DOMAIN="${PEDEMESA_DOMAIN:-pedemesa.${HOST//./-}.sslip.io}"
MIL_URL="${MIL_URL:-https://${HOST//./-}.sslip.io/saude}"
REMOTE=(ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=20 "$LOGIN@$HOST")

die() { echo "PAROU: $*" >&2; exit 1; }
# O MIL visto de fora, pelo endereço que as pessoas usam.
ok_at() { [[ "$(curl -fsS -m 15 "$1" 2>/dev/null)" == *'"ok":true'* ]]; }
mil_ok() { ok_at "$MIL_URL"; }

read_machine() {
  "${REMOTE[@]}" 'bash -s' <<'EOS'
echo "== Memória";  free -m
echo "== Disco";    df -h /
echo "== Node";     node --version
echo "== Portas";   sudo ss -ltnp
echo "== Serviços"; systemctl --no-pager --plain list-units --type=service --state=running | grep -E 'mil|pedemesa|caddy|node' || true
echo "== /opt";     ls -la /opt
echo "== /etc/caddy"; ls -laR /etc/caddy
echo "== Caddyfile"; cat /etc/caddy/Caddyfile
echo "== Saúde do MIL"; curl -s -m 5 127.0.0.1:8787/saude; echo
EOS
}

publish() {
  # Só publica o que está na main: evita mandar uma branch pela metade.
  if [ "${PEDEMESA_QUALQUER_BRANCH:-}" != 1 ]; then
    git fetch -q origin main
    local code=(src server public index.html package.json package-lock.json vite.config.ts tsconfig.json)
    git diff --quiet origin/main -- "${code[@]}" || die "o código desta pasta é diferente da main. Troque de branch ou use PEDEMESA_QUALQUER_BRANCH=1."
    [ -z "$(git status --porcelain -- "${code[@]}")" ] || die "há arquivos sem commit."
  fi
  [[ "$(getent ahostsv4 "$DOMAIN")" == "$HOST "* ]] || die "$DOMAIN não aponta para $HOST."
  mil_ok || die "o MIL não responde em $MIL_URL. Nada foi alterado."

  echo "== Testes"
  npm run check >/dev/null || die "os testes falharam. Rode npm run check."
  echo "== Montagem ($DOMAIN)"
  npm run build:server >/dev/null
  VITE_SERVER="wss://$DOMAIN/ws" VITE_SITE_URL="https://$DOMAIN" npm run build >/dev/null

  echo "== Envio"
  local remote_dir
  # Global de propósito: o trap roda no fim do script, quando as variáveis locais já sumiram.
  pack="$(mktemp -d)"
  trap 'rm -rf "${pack:-}"' EXIT
  mkdir "$pack/new"
  cp -R dist "$pack/new/site"
  cp dist-server/server.mjs deploy/backup.sh deploy/remoto.sh "$pack/new/"
  remote_dir="$("${REMOTE[@]}" 'mktemp -d /tmp/pedemesa.XXXXXX')"
  [[ "$remote_dir" == /tmp/pedemesa.* ]] || die "a máquina não criou a pasta temporária."
  tar -C "$pack/new" -czf - . | "${REMOTE[@]}" "tar -C '$remote_dir' -xzf -"

  echo "== Instalação"
  local result=0
  "${REMOTE[@]}" "sudo bash '$remote_dir/remoto.sh' '$remote_dir' '$DOMAIN'" || result=$?
  "${REMOTE[@]}" "rm -rf '$remote_dir'" || true

  mil_ok || die "ATENÇÃO: o MIL deixou de responder em $MIL_URL. Veja: sudo systemctl status caddy mil"
  [ "$result" = 0 ] || die "a instalação falhou (motivo acima). O MIL continua no ar."
  echo "== Certificado e site"
  for _ in $(seq 1 20); do
    if ok_at "https://$DOMAIN/saude"; then
      echo "== Pronto: https://$DOMAIN (o MIL continua no ar)"
      return
    fi
    sleep 4
  done
  die "o servidor está ligado, mas https://$DOMAIN ainda não respondeu. O certificado pode demorar: tente abrir em alguns minutos."
}

case "${1:-}" in
  ler) read_machine ;;
  publicar) publish ;;
  *) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
