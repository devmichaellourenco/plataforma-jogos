import type { GameModule } from '../../platform/core/game';
import { houseBot } from './bots';
import { applyAction, createGame, viewFor, type Action, type GameState, type PlayerView } from './engine';

/** Tempo para ver as mãos abertas e quem levou o pote antes da mão seguinte. A tela usa os mesmos números. */
export const SHOWDOWN_MS = 4200;
/** Mão que acabou sem abertura (todos desistiram). */
export const FOLD_MS = 1800;
/** Cartas novas na mesa. */
export const STREET_MS = 700;

/** Quanto a tela precisa para mostrar a mudança de `before` para `after`. */
export function pauseBetween(before: { lastHand: GameState['lastHand']; board: number[] } | null, after: { lastHand: GameState['lastHand']; board: number[] }): number {
  const hand = after.lastHand;
  if (hand && hand.id !== before?.lastHand?.id) return hand.shown.length ? SHOWDOWN_MS : FOLD_MS;
  return before && after.board.length > before.board.length ? STREET_MS : 0;
}

/** Poker Texas Hold'em em torneio, de 2 a 4 jogadores, visto pela plataforma. */
export const poker: GameModule<GameState, Action, PlayerView> = {
  id: 'poker',
  title: 'Poker',
  minPlayers: 2,
  maxPlayers: 4,
  formats: [
    { players: 2, title: 'Mano a mano', winners: 1 },
    { players: 3, title: 'Mesa de 3', winners: 1 },
    { players: 4, title: 'Mesa de 4', winners: 1 },
  ],

  create: createGame,
  apply: applyAction,
  view: viewFor,

  turn(s) {
    if (s.phase === 'gameover' || s.turn < 0) return null;
    return { playerIds: [s.players[s.turn]!.id], limitMs: 30_000, key: String(s.step) };
  },

  outcome(s) {
    if (s.phase !== 'gameover') return { over: false, winner: null };
    const champion = s.players.find((p) => p.place === 1)!;
    return {
      over: true,
      winner: champion.id,
      winners: [champion.id],
      places: Object.fromEntries(s.players.map((p) => [p.id, p.place ?? s.players.length])),
    };
  },

  timeout: (playerId) => ({ type: 'timeout', playerId }),
  pauseAfter: pauseBetween,
  botPaceMs: 1000,
  bot: houseBot,
};
