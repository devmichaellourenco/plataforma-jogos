# Arquitetura

```
src/platform/          serve a qualquer jogo; nunca importa src/games
  core/game.ts         contrato GameModule: create, apply, turn, view, outcome, timeout, pauseAfter, bot, botPaceMs
  match/               partida neste aparelho, contra robôs
  rooms/               servidor das mesas: código, fila, relógio, abandono, revanche
  online/              mensagens e cliente WebSocket
  accounts/ ledger/ wallet/ rating/ records/ challenges/ notify/   conta, fichas, ranking, histórico
  ui/                  casca React; game-ui.ts é o contrato das telas de um jogo
src/games/common/      rostos, cartas, cena do bar, sorteio com semente e table.css (o que toda mesa de cartas divide)
src/games/truco/       engine/ (regras), bots/, ui/, module.ts (GameModule), kit.tsx (regras + telas)
                       Paulista e Mineiro são o mesmo motor com `variant`: `RULES` diz o que muda (vira ou manilhas fixas, valores, mão de onze ou de dez)
src/games/poker/       o mesmo, para o Texas Hold'em em torneio
src/games/sertao/      Sertão Fértil, jogo de roça (não é mesa): engine/ (puro, o tempo chega em `now`), service.ts (casos de uso, porta FarmStore), client.ts, ui/, kit.tsx (PageKit)
server/sertao.ts       rotas /api/sertao (a roça, a vizinhança, ajudar e beliscar)
src/main.tsx           liga o site: quais jogos e qual carteira
server/main.ts         liga o servidor: quais jogos, banco SQLite, e-mail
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
4. Acrescente o kit em `kits` (`src/main.tsx`) e o módulo em `games` (`server/main.ts`).

## Vários jogos no mesmo servidor
- O `RoomServer` recebe a lista de jogos. Cada mesa guarda o seu jogo, e `RoomInfo.gameId` diz qual é. O convite por código não precisa dizer o jogo.
- `create` e `queue` levam `game`. Sem ele vale o primeiro da lista (site antigo aberto no navegador).
- A fila da mesa de fichas é por jogo e sala: `queueKey` dá `poker/balcao`. `queueCounts` e o salão usam essa chave.
- A página inicial (`/`, `ui/Home.tsx`) mostra um cartão para cada jogo (`ui.Cover`, `ui.tagline`, `ui.accent` do kit). Cada jogo tem a sua página (`?jogo=poker`), com o salão daquele jogo. O "voltar" do navegador troca de página. Convite e aviso de fila levam ao jogo certo; links antigos sem `jogo` caem no primeiro.
- Partidas guardadas têm `gameId`: rever uma partida abre a mesa do jogo dela.
- Ranking e fichas da conta são os mesmos para todos os jogos.

## Jogos que não são mesa (Sertão Fértil)
- O `PageKit` (`ui/game-ui.ts`) é um jogo sem partida: cartão na página inicial e uma página própria (`?jogo=sertao`). O App recebe `pages` ao lado de `kits`; a plataforma continua sem importar jogo.
- A roça de cada conta fica no banco (`farms`, JSON inteiro + nível), lida e gravada numa transação a cada pedido. O motor recebe o relógio em `now` e sorteia pelo `rng` guardado na roça.
- A moeda (tostões) é do jogo e fica na roça. Ela só toca nas fichas pelo câmbio do armazém (`POST /api/sertao/cambio`): 10 tostões viram 1 ficha e 1 ficha vira 5 tostões, com limite por dia nos dois sentidos. Cada sentido tem uma chave em `EXCHANGE` (`coinsToChipsOpen`, `chipsToCoinsOpen`); hoje os dois sentidos estão fechados: o servidor recusa sem gravar nada e a tela esconde o armazém de câmbio. Taxas e limites ficam só em `EXCHANGE` (`engine/crops.ts`).
- Cada troca muda a roça e o extrato na mesma transação, com um lançamento `exchange` ("Câmbio" no extrato) de chave única `sertao:cambio:<n>`. O `FarmService` recebe as fichas pela porta `ChipsPort` (o `Ledger`).
- A API aceita `routes` de jogos (`ApiRoutes`), tentadas antes do 404, com a mesma sessão e a mesma checagem de origem.
- Problema que ainda não apareceu não vai para o navegador; o vizinho vê os canteiros e o nível, sem tostões nem celeiro.
- Casas (`HOUSES`) e melhorias da terra (`IMPROVEMENTS`), em `engine/crops.ts`, ajudam a roça com bônus leves (XP, ajudas por dia, menos terra seca, colheita, crescimento, pomar, preço da mandioca). Os números ficam em `HOUSES` e `PERKS`; as contas (`growTime`, `extraYield`, `salePrice`, `tendXp`, `harvestXp`, `helpLimit`) ficam em `engine/farm.ts`, e a tela usa as mesmas para mostrar os valores. O câmbio não muda. A tela deixa a terra mais verde conforme o nível e as melhorias (`lushOf`, em `ui/Homestead.tsx`). A cena fica em `ui/Scene.tsx`, as ferramentas em `ui/tools.ts` e os sons (Web Audio, sem arquivos) em `ui/sfx.ts`.
- Dia na roça: pedidos do atravessador (sorteados à meia-noite, guardados na roça), presente do dia com sequência, e itens (adubo, ajudante) que se compram com tostões, com limite por dia, ou com joias, sem limite. Números em `DAILY` e `ITEMS` (`engine/crops.ts`).
- Joias (`gems` na roça, com extrato `gemsLog` de chave única; as antigas "gotas de chuva" migram ao ler a roça): pagam "pronto na hora", adubo e ajudante sem limite, canteiros, casas e melhorias (o nível continua valendo). Preços e pacotes em `GEMS` (`engine/crops.ts`). Entram só por compra: `FarmService.buyGems` chama o provedor `GemPayments` (hoje `mockPayments`, que não cobra nada e tem limite por dia) e credita com a chave do pagamento. Rotas `GET/POST /api/sertao/joias`; `SERTAO_LOJA_JOIAS=off` fecha a loja. Não saem para tostões, fichas nem outra conta; os testes de trava ficam em `tests/games/sertao` e `tests/server/sertao.test.ts`.
- Excluir a conta apaga a roça; "baixar meus dados" traz a roça em `jogos.sertaoFertil`.
