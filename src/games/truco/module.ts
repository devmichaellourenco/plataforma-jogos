import type { GameModule } from '../../platform/core/game';
import { houseBot } from './bots';
import { answerers, applyAction, createGame, viewFor, type Action, type GameState, type PlayerView, type Variant } from './engine';

/** Tempo para ver a vaza fechada e o resultado da mão antes de o jogo seguir. A tela usa os mesmos números. */
export const TRICK_MS = 1500;
export const HAND_MS = 2300;

/** Um truco, mano a mano ou em duplas, visto pela plataforma. */
function trucoModule(variant: Variant, id: string, title: string): GameModule<GameState, Action, PlayerView> {
  return {
    id,
    title,
    minPlayers: 2,
    maxPlayers: 4,
    formats: [
      { players: 2, title: 'Mano a mano', winners: 1 },
      { players: 4, title: 'Em duplas', winners: 2 },
    ],

    create: (players, seed) => createGame(players, seed, variant),
    apply: applyAction,
    view: viewFor,

    turn(s) {
      if (s.phase === 'gameover') return null;
      // Pedido e mão de onze: a dupla responde, e basta um dos dois.
      const seats = answerers(s);
      return { playerIds: seats.map((i) => s.players[i]!.id), limitMs: 30_000, key: String(s.step), ...(seats.length > 1 ? { anyOf: true } : {}) };
    },

    outcome(s) {
      if (s.winner === null) return { over: false, winner: null };
      return {
        over: true,
        winner: s.players[s.winner]!.id,
        winners: s.players.filter((_, i) => i % 2 === s.winner).map((p) => p.id),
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
}

/** Truco Paulista: vira define a manilha, mão vale 1, mão de onze. */
export const trucoPaulista = trucoModule('paulista', 'truco-paulista', 'Truco Paulista');
/** Truco Mineiro: manilhas fixas (zap, copas, espadilha, pica-fumo), mão vale 2, mão de dez. */
export const trucoMineiro = trucoModule('mineiro', 'truco-mineiro', 'Truco Mineiro');
