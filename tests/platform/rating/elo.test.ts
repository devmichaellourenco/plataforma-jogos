import { describe, expect, it } from 'vitest';
import { RATING, Ratings, expected, rateTable } from '../../../src/platform/rating/elo';
import { SqliteStore } from '../../../server/store';

describe('ranking por Elo', () => {
  it('iguais: quem vence ganha 16 e quem perde, 16, na mesa de 2', () => {
    expect(rateTable([{ accountId: 'a', rating: 1000, place: 1 }, { accountId: 'b', rating: 1000, place: 2 }])).toEqual({ a: 16, b: -16 });
  });

  it('colocação igual é empate', () => {
    expect(rateTable([{ accountId: 'a', rating: 1000, place: 1 }, { accountId: 'b', rating: 1000, place: 1 }])).toEqual({ a: 0, b: 0 });
  });

  it('vencer quem é mais forte vale mais', () => {
    expect(expected(1000, 1200)).toBeLessThan(0.5);
    const d = rateTable([{ accountId: 'fraco', rating: 1000, place: 1 }, { accountId: 'forte', rating: 1200, place: 2 }]);
    expect(d.fraco).toBeGreaterThan(16);
    expect(d.forte).toBe(-d.fraco!);
  });

  it('mesa de 4: cada par pesa K/3, o primeiro ganha 32 de três iguais', () => {
    const d = rateTable([1, 2, 3, 4].map((place) => ({ accountId: `p${place}`, rating: 1000, place })));
    expect(d).toEqual({ p1: 16, p2: 5, p3: -5, p4: -16 });
    expect(Object.values(d).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('todo mundo começa com 1.000; só entra no ranking quem jogou', () => {
    const store = new SqliteStore(':memory:');
    for (const id of ['ana', 'bia', 'caio']) store.createAccount({ id, email: `${id}@x.com`, nickname: id, avatar: '', createdAt: '' });
    const ratings = new Ratings(store);
    expect(ratings.rating('ana')).toEqual({ rating: RATING.start, games: 0, position: null });
    ratings.applyTable([{ accountId: 'ana', place: 2 }, { accountId: 'bia', place: 1 }]);
    expect(ratings.rating('bia')).toEqual({ rating: 1016, games: 1, position: 1 });
    expect(ratings.rating('ana')).toEqual({ rating: 984, games: 1, position: 2 });
    expect(ratings.leaderboard().map((r) => r.nickname)).toEqual(['bia', 'ana']);
  });
});
