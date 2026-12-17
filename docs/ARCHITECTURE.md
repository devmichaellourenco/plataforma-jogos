# Arquitetura

```
src/platform/          serve a qualquer jogo; nunca importa src/games
  core/game.ts         contrato GameModule: create, apply, turn, view, outcome, timeout, pauseAfter, bot, botPaceMs
  match/               partida neste aparelho, contra robôs
  rooms/               servidor das mesas: código, fila, relógio, abandono, revanche
  online/              mensagens e cliente WebSocket
  accounts/ ledger/ wallet/ rating/ records/ challenges/ notify/   conta, fichas, ranking, histórico
  ui/                  casca React; game-ui.ts é o contrato das telas de um jogo
src/games/common/      rostos, cartas, cena do bar e sorteio com semente
src/games/truco/       engine/ (regras), bots/, ui/, module.ts (GameModule), kit.tsx (regras + telas)
src/main.tsx           liga o site: qual jogo e qual carteira
server/main.ts         liga o servidor: qual jogo, banco SQLite, e-mail
```

## Jogos em que um joga depois do outro
- **`botPaceMs`**: os robôs jogam um de cada vez, com esse intervalo. Sem ele, agem todos juntos (jogos de escolha simultânea, como o MIL).
- O motor resolve a vaza e já dá a mão seguinte na mesma ação, e guarda `lastTrick` e `lastHand`. `pauseAfter` diz ao servidor quanto esperar, e `ui/frames.ts` mostra esses quadros em fila na tela. Os dois usam os mesmos tempos.

## Mesas de tamanhos diferentes e duplas
- **`formats`** no `GameModule` lista os tamanhos aceitos (truco: 2 mano a mano, 4 em duplas) e quantos vencem juntos. O salão mostra a escolha, a fila e a mesa com amigos só aceitam esses tamanhos, e o contrato testa cada um.
- **`Outcome.winners`**: todos que venceram (a dupla). O prêmio da mesa de fichas se divide em partes iguais entre eles; a parte de quem abandonou não é paga a ninguém (`Ledger.settleTable`).
- **`TurnInfo.anyOf`**: basta um dos listados agir (a dupla responde ao truco). A plataforma não deixa o robô responder enquanto houver uma pessoa entre os listados, e o tempo esgotado age uma vez só.
- **Cadeira vazia** da mesa com amigos vira robô da casa quando o anfitrião começa (`Seat.filler`). Esse robô ganha e perde como qualquer um; abandono continua sendo só de quem saiu. Nas mesas de fichas não há robô de cadeira vazia.

## Criar um jogo
1. `engine/` puro, com estado em JSON e `viewFor` que esconde o que não é do jogador.
2. `module.ts` com o `GameModule` e o teste chamando `contractTests`.
3. `ui/` e `kit.tsx`.
4. Hoje o site e o servidor ligam um jogo só (`src/main.tsx`, `server/main.ts`). O segundo jogo pede o passo 2 do roadmap.
