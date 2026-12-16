/**
 * Rever a partida: refaz a partida pela semente e pelas jogadas guardadas e devolve o que
 * um assento viu a cada passo. Só a visão desse assento sai daqui: a mão dos outros nunca.
 */
import type { GameAction, GameModule } from '../core/game';
import type { MatchRecord } from './records';

/** Passos da partida vistos por `seatId`; passos que não mudam nada para ele são pulados. */
export function replayViews<S, A extends GameAction, V>(game: GameModule<S, A, V>, record: MatchRecord, seatId: string): V[] {
  let state = game.create(record.seats.map((s) => ({ id: s.seatId, name: s.name })), record.seed);
  const views: V[] = [game.view(state, seatId)];
  let last = JSON.stringify(views[0]);
  for (const action of record.actions as A[]) {
    const result = game.apply(state, action);
    if (!result.ok) break;
    state = result.state;
    const view = game.view(state, seatId);
    const json = JSON.stringify(view);
    if (json === last) continue;
    views.push(view);
    last = json;
  }
  return views;
}
