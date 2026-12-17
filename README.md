# Pé de Mesa

Jogos de mesa brasileiros no navegador. Jogos: Truco Paulista e Truco Mineiro (mano a mano ou em duplas) e Poker Texas Hold'em (de 2 a 4, em torneio), contra robô, com amigos por convite ou valendo fichas virtuais. E o Sertão Fértil, um jogo de roça com moeda própria (tostões) e vizinhança.

Precisa do Node 22.5 ou mais novo.

```bash
npm install
npm run server   # terminal 1: mesas online, contas e fichas (porta 8787)
npm run dev      # terminal 2: site em http://localhost:5173
npm run check    # tipos, lint e testes
```

Sem provedor de e-mail, o código para entrar na conta aparece no terminal do servidor.

Para testar a mesa com amigos sozinho, abra o convite numa janela anônima. Nas mesas de fichas o servidor não junta duas contas do mesmo endereço de internet: abra uma em `localhost:5173` e outra em `127.0.0.1:5173`.

- Como o código se organiza: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- O que vem a seguir: [docs/ROADMAP.md](docs/ROADMAP.md)
- Como publicar: [docs/DEPLOY.md](docs/DEPLOY.md)
