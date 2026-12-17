import type { GameBot } from '../../../platform/core/game';
import { nextRandom, seedFrom } from '../../common/rng';
import { DECK, evaluate, type Action, type Card, type PlayerView } from '../engine';

/** Quantas mãos o robô imagina para estimar a chance de ganhar. */
const SIMULATIONS = 60;

/**
 * Chance de ganhar a mão, de 0 a 1: o robô distribui ao acaso as cartas que não vê (as dos outros
 * e as que faltam na mesa) e conta em quantas vence. Usa só a própria visão; o sorteio sai dela.
 */
export function equity(view: PlayerView, seed: number): number {
  const rivals = view.players.filter((p) => p.inHand && p.id !== view.me).length;
  if (!rivals || view.hand.length < 2) return 1;
  const known = new Set<Card>([...view.hand, ...view.board]);
  const rest = DECK.filter((c) => !known.has(c));
  const missing = 5 - view.board.length;
  const need = missing + rivals * 2;
  let rng = seed;
  let wins = 0;
  for (let k = 0; k < SIMULATIONS; k++) {
    // Embaralha só o começo do que falta: o suficiente para a mesa e as mãos dos outros.
    for (let i = 0; i < need; i++) {
      const [r, next] = nextRandom(rng);
      rng = next;
      const j = i + Math.floor(r * (rest.length - i));
      [rest[i], rest[j]] = [rest[j]!, rest[i]!];
    }
    const board = [...view.board, ...rest.slice(0, missing)];
    const mine = evaluate([...view.hand, ...board]);
    let result = 1;
    for (let o = 0; o < rivals; o++) {
      const theirs = evaluate([rest[missing + o * 2]!, rest[missing + o * 2 + 1]!, ...board]);
      if (theirs > mine) {
        result = 0;
        break;
      }
      if (theirs === mine) result = 0.5;
    }
    wins += result;
  }
  return wins / SIMULATIONS;
}

/** Robô da casa: estima a chance de ganhar, paga quando o pote compensa, aposta forte quando está bem e blefa às vezes. */
export const houseBot: GameBot<PlayerView, Action> = {
  id: 'poker-da-casa',
  label: 'Da casa',
  act(view, playerId) {
    const seed = seedFrom(`${view.me}:${view.step}:${view.hand.join()}:${view.board.join()}`);
    const [r, next] = nextRandom(seed);
    const eq = equity(view, next);
    const me = view.players.find((p) => p.id === view.me)!;
    const rivals = view.players.filter((p) => p.inHand && p.id !== view.me).length;
    const fair = 1 / (rivals + 1);
    const { toCall, pot, minRaiseTo, maxRaiseTo, bigBlind } = view;
    const call: Action = { type: 'call', playerId };
    const raise = (fraction: number): Action => {
      const current = me.bet + toCall;
      const wanted = current + Math.round(((pot + toCall) * fraction) / 10) * 10;
      return { type: 'raise', playerId, to: Math.min(maxRaiseTo!, Math.max(minRaiseTo!, wanted)) };
    };
    const canRaise = minRaiseTo !== null;
    // Com poucas fichas, ou vai com tudo ou sai.
    if (canRaise && me.stack + me.bet <= bigBlind * 8 && eq > fair * 1.25) return { type: 'raise', playerId, to: maxRaiseTo! };
    if (toCall === 0) return canRaise && (eq > fair * 1.5 ? r < 0.65 : r < 0.09) ? raise(eq > 0.75 ? 0.75 : 0.5) : call;
    if (canRaise && eq > Math.max(0.62, fair * 1.8) && r < 0.45) return raise(0.7);
    const odds = toCall / (pot + toCall);
    const costly = toCall / (me.stack + 1);
    return eq > odds + (costly > 0.5 ? 0.1 : 0.02) || (toCall <= bigBlind && eq > fair * 0.75) ? call : { type: 'fold', playerId };
  },
};
