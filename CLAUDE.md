# Pé de Mesa

Plataforma brasileira de jogos de mesa no navegador, no modelo do zapada.com.br, com marca, personagens e visual de boteco próprios. Nasceu de uma cópia da plataforma do MIL (repositório `mil`, commit 62c53a5). Os dois projetos são separados: nunca altere o `mil` a partir daqui.

Responda e escreva a interface em **português do Brasil**. Nomes no código em inglês; comentários em português.

## Comandos
| Comando | Uso |
|---|---|
| `npm run server` | Servidor das mesas, contas e fichas (8787) |
| `npm run dev` | Site (5173) |
| `npm run check` | Tipos, lint e testes. Rode antes de dizer que terminou |
| `npm run simulate` | Só os testes dos jogos |

## Regras de ouro
1. **Fichas são virtuais.** Não se compram, não se vendem, não viram dinheiro nem prêmio. Não traga de volta loja, saque, CPF ou moeda valendo. Sem caça-níquel, sorteio dos bichos ou crash.
   - Fichas e tostões continuam sem compra. A única moeda comprável com dinheiro é a **joia** do Sertão Fértil, e só vale na roça: não vira ficha nem tostão, não entra no câmbio (que está fechado), não passa para outra conta, e nada pago com ela se revende. Tudo o que ela dá também se consegue sem ela, com mais tempo. Hoje a compra é **simulada** (`mockPayments`: nada é cobrado, nenhum dado de pagamento é pedido, limite por dia; `SERTAO_LOJA_JOIAS=off` fecha a loja). Pagamento de verdade só depois de decisão do Michael com advogado.
2. **O servidor é a verdade.** Baralho, regras, relógio e saldo ficam nele. Cada jogador recebe só a própria `view`.
3. **Motor puro.** `src/games/*/engine` não usa React, `Math.random`, `Date.now` nem rede. Sorteio só por `games/common/rng.ts`. O ESLint barra.
4. **Plataforma não conhece jogo.** `src/platform` nunca importa `src/games`. O que dois jogos dividem (rostos, cartas, sorteio) fica em `src/games/common`.
5. **Tela sem regra.** Ela lê a visão e envia ações.
6. **Robô não espia.** Recebe só a visão dele. Na mesa com amigos, ocupa cadeira vazia quando o anfitrião começa; nas mesas de fichas, só entra no lugar de quem abandonou. Na vez de uma dupla, a pessoa responde antes do robô.
7. **Regra nova vem com teste.** Todo jogo de mesa passa por `contractTests` (`tests/platform/core/contract.ts`). O Sertão Fértil (roça, não é mesa) tem os testes dele em `tests/games/sertao` e `tests/server/sertao.test.ts`.

## Restrições do Michael
Orçamento zero para servidor, cerca de 30 horas por semana, primeiro um MVP para conhecidos.

`prototipo/` é a primeira versão, em JavaScript puro. Serve de referência das regras e telas do Dominó, que ainda não foi trazido (Poker e Truco Mineiro já foram).
