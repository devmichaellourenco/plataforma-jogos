import type { GameBot } from '../../../platform/core/game';
import { nextRandom, seedFrom } from '../../common/rng';
import { DECK, evaluate, type Action, type Card, type PlayerView } from '../engine';

/** Quantas mãos o robô imagina para estimar a chance de ganhar. */
const SAMPLES = 60;

/**
 * Chance de ganhar a mão, de 0 a 1, sorteando as cartas que faltam e as dos adversários.
 * Só usa o que a visão mostra: as minhas cartas e a mesa.
 */
export function equity(hand: Card[], board: Card[], opponents: number, seed: number): number {
  const seen = new Set([...hand, ...board]);
  const rest = DECK.filter((c) => !seen.has(c));
  const need = 5 - board.length + opponents * 2;
  let rng = seed;
  let wins = 0;
  for (let i = 0; i < SAMPLES; i++) {
    // Embaralha só o começo do que sobrou, o bastante para a mesa e as mãos dos outros.
    for (let j = 0; j < need; j++) {
      const [r, next] = nextRandom(rng);
      rng = next;
      const k = j + Math.floor(r * (rest.length - j));
      [rest[j], rest[k]] = [rest[k]!, rest[j]!];
    }
    let p = 5 - board.length;
    const full = [...board, ...rest.slice(0, p)];
    const mine = evaluate([...hand, ...full]);
    let score = 1;
    for (let o = 0; o < opponents; o++, p += 2) {
      const theirs = evaluate([rest[p]!, rest[p + 1]!, ...full]);
      if (theirs > mine) {
        score = 0;
        break;
      }
      if (theirs === mine) score = 0.5;
    }
    wins += score;
  }
  return wins / SAMPLES;
}

/** Robô da casa: estima a chance de ganhar, compara com o preço de continuar e blefa de vez em quando. */
export const houseBot: GameBot<PlayerView, Action> = {
  id: 'poker-da-casa',
  label: 'Da casa',
  act(view, playerId) {
    const seed = seedFrom(`${view.me}:${view.step}:${view.hand.join()}:${view.board.join()}`);
    const [r] = nextRandom(seed ^ 0x9e3779b9);
    const me = view.players.find((p) => p.id === playerId)!;
    const opponents = Math.max(1, Math.min(3, view.players.filter((p) => p.inHand && p.id !== playerId).length));
    const eq = equity(view.hand, view.board, opponents, seed);
    const fair = 1 / (opponents + 1);
    const { toCall, pot, raise } = view;
    const call: Action = { type: 'call', playerId };
    const bet = (fraction: number): Action => ({ type: 'raise', playerId, to: view.current + Math.max(raise!.min - view.current, Math.round((pot * fraction) / 10) * 10) });

    // Poucas fichas perto das cegas: ou vai tudo, ou sai.
    if (raise && me.stack + me.bet <= view.bigBlind * 8) {
      if (eq > fair * 1.25 || (eq > fair && r < 0.3)) return { type: 'raise', playerId, to: raise.max };
    }
    if (toCall === 0) {
      if (raise && (eq > fair * 1.5 ? r < 0.65 : r < 0.08)) return bet(eq > 0.75 ? 0.75 : 0.5);
      return call;
    }
    if (raise && eq > Math.max(0.62, fair * 1.8) && r < 0.45) return bet(0.7);
    const odds = toCall / (pot + toCall);
    const expensive = toCall / (me.stack + 1) > 0.5;
    if (eq > odds + (expensive ? 0.1 : 0.02) || (toCall <= view.bigBlind && eq > fair * 0.75)) return call;
    return { type: 'fold', playerId };
  },
};
