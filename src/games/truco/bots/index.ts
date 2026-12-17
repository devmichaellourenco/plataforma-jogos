import type { GameBot } from '../../../platform/core/game';
import { nextRandom, seedFrom } from '../../common/rng';
import { DECK, strength, type Action, type Card, type PlayerView } from '../engine';

/** Sorteio do robô: sai do que ele vê, então a mesma partida se repete igual. */
function dice(view: PlayerView): number {
  return nextRandom(seedFrom(`${view.me}:${view.step}:${view.hand.join()}:${view.vira}`))[0];
}

/** Chance de uma carta não perder para outra qualquer do baralho. */
function power(c: Card, view: PlayerView): number {
  const f = strength(c, view.vira);
  const weaker = DECK.filter((x) => strength(x, view.vira) < f).length;
  return (weaker / (DECK.length - 1)) ** (view.players.length / 2);
}

/** Estimativa, de 0 a 1, de levar a mão. */
export function confidence(view: PlayerView): number {
  const hand = view.hand.filter((c): c is Card => c !== null);
  if (!hand.length) return 0.5;
  const [a = 0, b = 0, c = 0] = hand.map((x) => power(x, view)).sort((x, y) => y - x);
  const won = view.tricks.filter((t) => t === view.myTeam).length;
  const lost = view.tricks.filter((t) => t !== null && t !== view.myTeam).length;
  const tied = view.tricks.length - won - lost;
  const decisive = tied > 0 || (won > 0 && lost > 0);
  const base = decisive ? a : won ? 1 - (1 - a) * (1 - b) : lost ? a * b : 0.55 * a + 0.35 * b + 0.1 * c;
  if (view.phase !== 'play' || !view.table.length) return base;
  const top = Math.max(...view.table.map((p) => strength(p.card, view.vira)));
  const beats = hand.some((x) => strength(x, view.vira) > top);
  // Último a jogar numa vaza que decide: já sabe se ganha.
  if ((decisive || won) && view.table.length === view.players.length - 1) return beats ? 1 : won && !decisive ? a * 0.9 : 0.02;
  return base;
}

function chooseCard(view: PlayerView, r: number): number {
  const order = view.hand.map((c, i) => ({ i, f: strength(c, view.vira) })).sort((x, y) => x.f - y.f);
  const low = order[0]!;
  const high = order[order.length - 1]!;
  if (view.blind) return 0;
  if (!view.table.length) return view.tricks.length || order.length < 3 ? high.i : order[r < 0.4 ? 2 : 1]!.i;
  const top = view.table.reduce((x, y) => (strength(y.card, view.vira) > strength(x.card, view.vira) ? y : x));
  const f = strength(top.card, view.vira);
  const mate = view.players.find((p) => p.id === top.playerId)!.team === view.myTeam;
  if (mate && (view.table.length === view.players.length - 1 || f > 8)) return low.i;
  // A menor que ganha; senão a que empata; senão a mais fraca.
  return (order.find((x) => x.f > f) ?? order.find((x) => x.f === f) ?? low).i;
}

/** Robô da casa: avalia a mão, pede truco quando está bem e blefa de vez em quando. Só recebe a visão dele. */
export const houseBot: GameBot<PlayerView, Action> = {
  id: 'truco-da-casa',
  label: 'Da casa',
  act(view, playerId) {
    const p = confidence(view);
    const r = dice(view);
    if (view.phase === 'eleven') {
      // Em duplas, decide olhando também a mão do parceiro.
      const q = view.partnerHand ? Math.max(p, confidence({ ...view, hand: view.partnerHand })) : p;
      return { type: q > 0.5 || r < 0.15 ? 'accept' : 'run', playerId };
    }
    if (view.phase === 'raise') {
      if (view.canRaiseTo && p > 0.86 && r < 0.7) return { type: 'raise', playerId };
      return { type: p > 0.56 || r < 0.1 ? 'accept' : 'run', playerId };
    }
    if (view.canRaiseTo && !view.blind && (p > 0.8 ? r < 0.6 : p > 0.68 ? r < 0.25 : r < 0.04)) return { type: 'raise', playerId };
    return { type: 'play', playerId, index: chooseCard(view, r) };
  },
};
