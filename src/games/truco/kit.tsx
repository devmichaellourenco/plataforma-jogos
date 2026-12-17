import type { GameKit } from '../../platform/ui/game-ui';
import { AVATARS } from '../common/avatars';
import { BarScene } from '../common/BarScene';
import { CardFan } from '../common/CardFan';
import { Face } from '../common/Face';
import type { Action, GameState, PlayerView } from './engine';
import { trucoMineiro, trucoPaulista } from './module';
import { TrucoTable } from './ui/Table';

const RULES = [
  'São três cartas para cada um. Quem vence duas das três vazas leva a mão. A partida vai até 12.',
  'Da mais fraca para a mais forte: 4, 5, 6, 7, Q, J, K, A, 2, 3. A carta virada define a manilha, que é a seguinte na ordem. Entre manilhas vale paus, copas, espadas e ouros.',
  'A mão começa valendo 1. Os pedidos sobem para 3, 6, 9 e 12. Quem corre entrega o que já estava em jogo.',
  'Com 11 pontos, você vê as cartas e decide: joga valendo 3 ou entrega 1. Se os dois têm 11, joga-se no escuro.',
  'Empatou a primeira vaza, quem vence a segunda leva. A partir da segunda dá para jogar uma carta virada.',
  'Em duplas, o parceiro senta à sua frente e os pontos são da dupla. Qualquer um dos dois responde ao truco, e a resposta vale pelos dois. Na mão de onze, a dupla vê as cartas uma da outra antes de decidir.',
];

const MINEIRO_RULES = [
  'São três cartas para cada um. Quem vence duas das três vazas leva a mão. A partida vai até 12. Costuma ser jogado em duplas, com o parceiro à sua frente.',
  'Não tem vira: as manilhas são sempre as mesmas. Da mais forte para a mais fraca: 4 de paus (zap), 7 de copas, ás de espadas (espadilha) e 7 de ouros (pica-fumo).',
  'Depois das manilhas, da mais forte para a mais fraca: 3, 2, A, K, J, Q, 7, 6, 5, 4.',
  'A mão começa valendo 2. O truco sobe para 4, depois 8 (seis), 10 (nove) e 12 (doze). Quem corre entrega o que já estava em jogo.',
  'Com 10 pontos é a mão de dez: quem tem 10 vê as cartas e decide se joga valendo 4 ou entrega 2. Nela ninguém pede truco.',
  'Empatou a primeira vaza, quem vence a segunda leva. A partir da segunda dá para jogar uma carta virada (encoberta).',
];

function rulesSection(title: string, rules: string[]) {
  return function HowToPlay() {
    return (
      <section className="how">
        <h2>Como se joga o {title}</h2>
        <ul>{rules.map((r) => <li key={r}>{r}</li>)}</ul>
      </section>
    );
  };
}

/** O Truco Paulista completo para a plataforma: regras e telas. */
export const trucoKit: GameKit<GameState, Action, PlayerView> = {
  module: trucoPaulista,
  ui: { Logo: () => <span className="logo">Pé de Mesa</span>, Hero: BarScene, HowToPlay: rulesSection('Truco Paulista', RULES), Table: TrucoTable, Avatar: Face, avatars: AVATARS,
    Cover: () => <CardFan label="Uma vira e manilhas do truco paulista" cards={[{ rank: '6', suit: 0 }, { rank: '7', suit: 3 }, { rank: '7', suit: 2 }]} />,
    tagline: 'O truco de São Paulo: a vira define a manilha e a mão vale 1. Mano a mano ou em duplas.',
    accent: '#d5321f',
  },
};

/** Na arte do salão, o zap, o 7 de copas e a espadilha. */
const MINEIRO_HERO = [{ rank: '4', suit: 3 }, { rank: '7', suit: 2 }, { rank: 'A', suit: 1 }];

/** O Truco Mineiro completo para a plataforma: a mesma mesa, com as regras do mineiro. */
export const trucoMineiroKit: GameKit<GameState, Action, PlayerView> = {
  module: trucoMineiro,
  ui: {
    ...trucoKit.ui, Hero: () => <BarScene cards={MINEIRO_HERO} />, HowToPlay: rulesSection('Truco Mineiro', MINEIRO_RULES),
    Cover: () => <CardFan label="Zap, 7 de copas e espadilha" cards={MINEIRO_HERO} />,
    tagline: 'O truco de Minas: manilhas fixas, do zap ao pica-fumo, e a mão vale 2. Mano a mano ou em duplas.',
    accent: '#0d8a80',
  },
};
