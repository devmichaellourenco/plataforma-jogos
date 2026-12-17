# Publicar

O Pé de Mesa divide com o MIL a máquina `35.231.72.131`. O acesso usa o usuário `mil` e a chave `~/.ssh/mil_gcp`.

```bash
deploy/deploy.sh ler        # só lê: memória, disco, portas, serviços, Caddyfile
deploy/deploy.sh publicar   # testa, monta, envia e liga
```

| | MIL | Pé de Mesa |
|---|---|---|
| Endereço | `35-231-72-131.sslip.io` | `pedemesa.35-231-72-131.sslip.io` |
| Porta interna | 8787 | 8788 |
| Pasta | `/opt/mil` | `/opt/pedemesa` |
| Serviço | `mil` | `pedemesa` (até 300 MB de memória) |
| Caddy | `/etc/caddy/Caddyfile` | `/etc/caddy/sites/pedemesa.caddy` |

- **Só publica a `main`.** Para outra branch: `PEDEMESA_QUALQUER_BRANCH=1`.
- **Nada muda** se o MIL não responder, faltar memória ou disco, ou a porta estiver ocupada.
- **Se falhar no meio**, `remoto.sh` volta o Caddyfile e a versão anterior e confere o MIL.
- **Depois de cada publicação do MIL**, rode `publicar` de novo: o script dele reescreve o Caddyfile e tira a linha `import /etc/caddy/sites/*.caddy`.
- **E-mail:** `RESEND_API_KEY` e `MAIL_FROM` vão em `/opt/pedemesa/pedemesa.env`. Sem eles, o código de entrada só aparece em `sudo journalctl -u pedemesa`.
- **Backup:** diário, 14 dias, em `/opt/pedemesa/backups`, só na própria máquina.
