import type { GameKit } from '../../platform/ui/game-ui';
import { AVATARS } from '../common/avatars';
import { BarScene } from '../common/BarScene';
import { Face } from '../common/Face';
import type { Action, GameState, PlayerView } from './engine';
import { BIG_BLINDS, HANDS_PER_LEVEL, STARTING_STACK } from './engine';
import { poker } from './module';
import { PokerTable } from './ui/Table';

const RULES = [
  `Texas Hold'em em torneio: todos começam com ${STARTING_STACK.toLocaleString('pt-BR')} fichas da mesa. Quem fica com todas leva a partida.`,
  'Cada um recebe duas cartas fechadas. Depois vêm cinco cartas abertas na mesa, de todos: três no flop, uma no turn e uma no river.',
  'Vale o melhor jogo de cinco cartas, juntando as suas com as da mesa.',
  'Do mais fraco para o mais forte: carta alta, par, dois pares, trinca, sequência, flush (cinco do mesmo naipe), full house (trinca e par), quadra e straight flush.',
  'Antes de cada carta nova há uma rodada de apostas. Na sua vez: dê mesa (passe sem apostar), pague o que falta, aumente ou desista da mão.',
  `As cegas são as apostas obrigatórias dos dois depois do botão. Começam em ${BIG_BLINDS[0]! / 2}/${BIG_BLINDS[0]} e sobem a cada ${HANDS_PER_LEVEL} mãos.`,
  'Quem não tem fichas para pagar tudo vai all-in e disputa só a parte do pote que cobriu.',
  'Valendo fichas, quem vence o torneio leva a entrada de todos. As fichas da mesa de poker não são as da sua conta.',
];

function HowToPlay() {
  return (
    <section className="how">
      <h2>Como se joga o Poker</h2>
      <ul>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
    </section>
  );
}

/** O Poker completo para a plataforma: regras e telas. */
export const pokerKit: GameKit<GameState, Action, PlayerView> = {
  module: poker,
  ui: { Logo: () => <span className="logo">Pé de Mesa</span>, Hero: BarScene, HowToPlay, Table: PokerTable, Avatar: Face, avatars: AVATARS },
};
