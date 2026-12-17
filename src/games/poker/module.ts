import type { GameModule } from '../../platform/core/game';
import { houseBot } from './bots';
import { applyAction, createGame, turnOf, viewFor, type Action, type GameState, type PlayerView } from './engine';

/** Tempo para ver o fim da mão (cartas abertas e quem levou) e cada carta nova da mesa. A tela usa os mesmos números. */
export const SHOWDOWN_MS = 3600;
export const FOLDED_MS = 1600;
export const STREET_MS = 700;

/** Poker Texas Hold'em em torneio, visto pela plataforma. */
export const poker: GameModule<GameState, Action, PlayerView> = {
  id: 'poker',
  title: 'Poker',
  minPlayers: 2,
  maxPlayers: 6,
  formats: [
    { players: 2, title: 'Mano a mano', winners: 1 },
    { players: 4, title: 'Mesa de 4', winners: 1 },
    { players: 6, title: 'Mesa de 6', winners: 1 },
  ],

  create: createGame,
  apply: applyAction,
  view: viewFor,

  turn(s) {
    const id = turnOf(s);
    return id === null ? null : { playerIds: [id], limitMs: 30_000, key: String(s.step) };
  },

  outcome(s) {
    if (s.winner === null) return { over: false, winner: null };
    return { over: true, winner: s.players[s.winner]!.id, places: Object.fromEntries(s.players.map((p) => [p.id, p.place ?? 1])) };
  },

  timeout: (playerId) => ({ type: 'timeout', playerId }),

  pauseAfter(before, after) {
    if (after.lastHand && after.lastHand.id !== before?.lastHand?.id) return after.lastHand.shown.length ? SHOWDOWN_MS : FOLDED_MS;
    if (before && before.handNumber === after.handNumber && after.board.length > before.board.length) return STREET_MS;
    return 0;
  },

  botPaceMs: 900,
  bot: houseBot,
};
