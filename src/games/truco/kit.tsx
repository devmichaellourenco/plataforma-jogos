import type { GameKit } from '../../platform/ui/game-ui';
import { AVATARS } from '../common/avatars';
import { BarScene } from '../common/BarScene';
import { Face } from '../common/Face';
import type { Action, GameState, PlayerView } from './engine';
import { trucoPaulista } from './module';
import { TrucoTable } from './ui/Table';

const RULES = [
  'São três cartas para cada um. Quem vence duas das três vazas leva a mão. A partida vai até 12.',
  'Da mais fraca para a mais forte: 4, 5, 6, 7, Q, J, K, A, 2, 3. A carta virada define a manilha, que é a seguinte na ordem. Entre manilhas vale paus, copas, espadas e ouros.',
  'A mão começa valendo 1. Os pedidos sobem para 3, 6, 9 e 12. Quem corre entrega o que já estava em jogo.',
  'Com 11 pontos, você vê as cartas e decide: joga valendo 3 ou entrega 1. Se os dois têm 11, joga-se no escuro.',
  'Empatou a primeira vaza, quem vence a segunda leva. A partir da segunda dá para jogar uma carta virada.',
  'Em duplas, o parceiro senta à sua frente e os pontos são da dupla. Qualquer um dos dois responde ao truco, e a resposta vale pelos dois. Na mão de onze, a dupla vê as cartas uma da outra antes de decidir.',
];

function HowToPlay() {
  return (
    <section className="how">
      <h2>Como se joga o Truco Paulista</h2>
      <ul>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
    </section>
  );
}

/** O Truco Paulista completo para a plataforma: regras e telas. */
export const trucoKit: GameKit<GameState, Action, PlayerView> = {
  module: trucoPaulista,
  ui: { Logo: () => <span className="logo">Pé de Mesa</span>, Hero: BarScene, HowToPlay, Table: TrucoTable, Avatar: Face, avatars: AVATARS },
};
