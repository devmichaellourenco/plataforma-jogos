/**
 * Ranking por pontos de habilidade: Elo comparando cada par de jogadores da mesa
 * pela colocação final. Serve a qualquer jogo: só precisa da colocação.
 */

export const RATING = {
  start: 1000,
  /** Peso total de um par de jogadores; na mesa de n, cada par pesa K / (n − 1). */
  k: 32,
  /** Quantos aparecem no ranking. */
  top: 50,
} as const;

export interface RatedSeat {
  accountId: string;
  rating: number;
  /** 1 = primeiro; colocação igual é empate. */
  place: number;
}

/** Chance esperada de `a` ficar à frente de `b`. */
export function expected(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

/** Quanto cada conta ganha ou perde nesta mesa. */
export function rateTable(seats: RatedSeat[]): Record<string, number> {
  const n = seats.length;
  const deltas: Record<string, number> = {};
  if (n < 2) return Object.fromEntries(seats.map((s) => [s.accountId, 0]));
  const k = RATING.k / (n - 1);
  for (const me of seats) {
    let sum = 0;
    for (const other of seats) {
      if (other === me) continue;
      const score = me.place < other.place ? 1 : me.place === other.place ? 0.5 : 0;
      sum += score - expected(me.rating, other.rating);
    }
    deltas[me.accountId] = Math.round(k * sum);
  }
  return deltas;
}

export interface RatingRow {
  accountId: string;
  nickname: string;
  rating: number;
  games: number;
}

export interface RatingStore {
  transaction<T>(fn: () => T): T;
  getRating(accountId: string): { rating: number; games: number } | null;
  setRating(accountId: string, rating: number, games: number): void;
  /** Os melhores, do maior para o menor. */
  leaderboard(limit: number): RatingRow[];
  /** Posição da conta no ranking (1 = primeiro); null se ainda não jogou. */
  position(accountId: string): number | null;
}

export class Ratings {
  constructor(private store: RatingStore) {}

  rating(accountId: string): { rating: number; games: number; position: number | null } {
    const row = this.store.getRating(accountId);
    return { rating: row?.rating ?? RATING.start, games: row?.games ?? 0, position: this.store.position(accountId) };
  }

  /** Aplica o resultado de uma mesa paga. Contas sem número (bot puro) ficam de fora. */
  applyTable(seats: { accountId: string; place: number }[]): Record<string, number> {
    return this.store.transaction(() => {
      const rated = seats.map((s) => ({ ...s, rating: this.store.getRating(s.accountId)?.rating ?? RATING.start }));
      const deltas = rateTable(rated);
      for (const s of rated) {
        const games = (this.store.getRating(s.accountId)?.games ?? 0) + 1;
        this.store.setRating(s.accountId, s.rating + deltas[s.accountId]!, games);
      }
      return deltas;
    });
  }

  leaderboard(): RatingRow[] {
    return this.store.leaderboard(RATING.top);
  }
}
