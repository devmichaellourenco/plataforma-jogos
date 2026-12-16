import type { GameModule, PlayerId } from '../../../src/platform/core/game';

/**
 * "Lance": um jogo mínimo, só para provar que a plataforma não depende do jogo.
 *
 * A cada rodada todos escolhem, às escondidas, 1, 2 ou 3. Ganha 1 ponto quem escolheu
 * o maior número que ninguém mais escolheu. Quem chegar a 3 pontos vence; depois de
 * 30 rodadas sem vencedor, a partida acaba empatada.
 */
export interface LanceState {
  players: { id: PlayerId; name: string; score: number }[];
  round: number;
  picks: Record<PlayerId, number | null>;
  last: { round: number; picks: Record<PlayerId, number>; winner: PlayerId | null } | null;
  winner: PlayerId | null;
  over: boolean;
}

export type LanceAction = { type: 'pick'; playerId: PlayerId; value: number } | { type: 'timeout'; playerId: PlayerId };

export interface LanceView {
  me: PlayerId;
  round: number;
  scores: Record<PlayerId, number>;
  myPick: number | null;
  waitingFor: PlayerId[];
  last: LanceState['last'];
  over: boolean;
}

const TARGET = 3;
const MAX_ROUNDS = 30;

function waiting(s: LanceState): PlayerId[] {
  return s.over ? [] : s.players.filter((p) => s.picks[p.id] === null).map((p) => p.id);
}

function closeRound(s: LanceState): LanceState {
  const picks = s.picks as Record<PlayerId, number>;
  const counts = new Map<number, number>();
  for (const v of Object.values(picks)) counts.set(v, (counts.get(v) ?? 0) + 1);
  const unique = [...counts].filter(([, n]) => n === 1).map(([v]) => v);
  const best = unique.length ? Math.max(...unique) : null;
  const roundWinner = best === null ? null : s.players.find((p) => picks[p.id] === best)!.id;
  const players = s.players.map((p) => (p.id === roundWinner ? { ...p, score: p.score + 1 } : p));
  const champion = players.find((p) => p.score >= TARGET)?.id ?? null;
  const over = champion !== null || s.round >= MAX_ROUNDS;
  return {
    players,
    round: s.round + 1,
    picks: Object.fromEntries(players.map((p) => [p.id, null])),
    last: { round: s.round, picks, winner: roundWinner },
    winner: champion,
    over,
  };
}

export const lance: GameModule<LanceState, LanceAction, LanceView> = {
  id: 'lance',
  title: 'Lance',
  minPlayers: 2,
  maxPlayers: 5,

  create: (players) => ({
    players: players.map((p) => ({ ...p, score: 0 })),
    round: 1,
    picks: Object.fromEntries(players.map((p) => [p.id, null])),
    last: null,
    winner: null,
    over: false,
  }),

  apply(state, action) {
    if (!waiting(state).includes(action.playerId)) return { ok: false, error: 'Não é a sua vez.' };
    const value = action.type === 'timeout' ? 1 : action.value;
    if (![1, 2, 3].includes(value)) return { ok: false, error: 'Escolha 1, 2 ou 3.' };
    const next = { ...state, picks: { ...state.picks, [action.playerId]: value } };
    return { ok: true, state: waiting(next).length === 0 ? closeRound(next) : next };
  },

  turn: (state) => (state.over ? null : { playerIds: waiting(state), limitMs: 10_000, key: `rodada-${state.round}` }),

  view: (state, playerId) => ({
    me: playerId,
    round: state.round,
    scores: Object.fromEntries(state.players.map((p) => [p.id, p.score])),
    myPick: state.picks[playerId] ?? null,
    waitingFor: waiting(state),
    last: state.last,
    over: state.over,
  }),

  outcome: (state) => ({ over: state.over, winner: state.winner }),
  timeout: (playerId) => ({ type: 'timeout', playerId }),
  pauseAfter: (before, after) => (after.round !== (before?.round ?? 1) ? 1000 : 0),

  // Bot da casa: varia a escolha pela rodada e pelo lugar, sem sorteio.
  bot: {
    id: 'lance-simples',
    label: 'Simples',
    act: (view, playerId) => ({ type: 'pick', playerId, value: ((view.round + playerId.length + Object.keys(view.scores).indexOf(playerId)) % 3) + 1 }),
  },
};
