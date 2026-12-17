import type { GameKit } from '../../platform/ui/game-ui';
import { AVATARS } from '../common/avatars';
import { BarScene } from '../common/BarScene';
import { CardFan } from '../common/CardFan';
import { Face } from '../common/Face';
import { BIG_BLINDS, HANDS_PER_LEVEL, START_STACK, type Action, type GameState, type PlayerView } from './engine';
import { poker } from './module';
import { PokerTable } from './ui/Table';

const RULES = [
  `Texas Hold'em em torneio. Cada um começa com ${START_STACK.toLocaleString('pt-BR')} fichas da mesa, que só valem dentro da partida. Vence quem ficar com todas.`,
  'Cada um recebe duas cartas fechadas. Depois saem cinco cartas abertas no meio, que todos usam: três de uma vez (flop), mais uma (turn) e a última (river).',
  'Antes de cada carta nova há uma rodada de apostas. Na sua vez: dar mesa (passar sem apostar), pagar a aposta, aumentar ou desistir. All-in é apostar tudo o que tem.',
  `Duas apostas obrigatórias, as cegas, começam cada mão. Elas sobem a cada ${HANDS_PER_LEVEL} mãos: ${BIG_BLINDS.slice(0, 4).map((b) => `${b / 2}/${b}`).join(', ')} e assim por diante.`,
  'Ganha o pote quem forma o melhor jogo de cinco cartas, juntando as suas com as da mesa, ou quem fica sozinho porque os outros desistiram.',
  'Do mais fraco ao mais forte: carta alta, par, dois pares, trinca, sequência, flush (cinco do mesmo naipe), full house (trinca e par), quadra e straight flush.',
];

function HowToPlay() {
  return (
    <section className="how">
      <h2>Como se joga o Poker</h2>
      <ul>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
    </section>
  );
}

const HERO_CARDS = [{ rank: 'A', suit: 2 }, { rank: 'A', suit: 3 }, { rank: 'K', suit: 0 }];

/** O Poker completo para a plataforma: regras e telas. */
export const pokerKit: GameKit<GameState, Action, PlayerView> = {
  module: poker,
  ui: { Logo: () => <span className="logo">Pé de Mesa</span>, Hero: () => <BarScene cards={HERO_CARDS} />, HowToPlay, Table: PokerTable, Avatar: Face, avatars: AVATARS,
    Cover: () => <CardFan label="Par de ases e fichas" cards={HERO_CARDS} chips />,
    tagline: "Texas Hold'em em torneio: todos começam com as mesmas fichas da mesa e vence quem ficar com todas. De 2 a 4.",
    accent: '#1f7fc4',
  },
};
