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

## Criar um jogo
1. `engine/` puro, com estado em JSON e `viewFor` que esconde o que não é do jogador.
2. `module.ts` com o `GameModule` e o teste chamando `contractTests`.
3. `ui/` e `kit.tsx`.
4. Hoje o site e o servidor ligam um jogo só (`src/main.tsx`, `server/main.ts`). O segundo jogo pede o passo 2 do roadmap.
