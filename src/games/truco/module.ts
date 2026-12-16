import type { GameModule } from '../../platform/core/game';
import { houseBot } from './bots';
import { applyAction, createGame, viewFor, type Action, type GameState, type PlayerView } from './engine';

/** Tempo para ver a vaza fechada e o resultado da mão antes de o jogo seguir. A tela usa os mesmos números. */
export const TRICK_MS = 1500;
export const HAND_MS = 2300;

/** Truco Paulista mano a mano, visto pela plataforma. */
export const trucoPaulista: GameModule<GameState, Action, PlayerView> = {
  id: 'truco-paulista',
  title: 'Truco Paulista',
  minPlayers: 2,
  maxPlayers: 2,
  rankedPlayers: 2,

  create: createGame,
  apply: applyAction,
  view: viewFor,

  turn(s) {
    if (s.phase === 'gameover') return null;
    return { playerIds: [s.players[s.turn]!.id], limitMs: 30_000, key: String(s.step) };
  },

  outcome(s) {
    if (s.winner === null) return { over: false, winner: null };
    return {
      over: true,
      winner: s.players[s.winner]!.id,
      places: Object.fromEntries(s.players.map((p, i) => [p.id, i % 2 === s.winner ? 1 : 2])),
    };
  },

  timeout: (playerId) => ({ type: 'timeout', playerId }),

  pauseAfter(before, after) {
    const trick = after.lastTrick !== null && after.lastTrick.id !== before?.lastTrick?.id;
    const hand = after.lastHand !== null && after.lastHand.id !== before?.lastHand?.id;
    return (trick ? TRICK_MS : 0) + (hand ? HAND_MS : 0);
  },

  botPaceMs: 1100,
  bot: houseBot,
};
