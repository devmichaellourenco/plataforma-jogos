import { beforeEach, describe, expect, it } from 'vitest';
import { Ledger } from '../../../src/platform/ledger/ledger';
import { SEASON, Seasons, pulled, seasonEnd, seasonName, seasonOf } from '../../../src/platform/rating/seasons';
import { SqliteStore } from '../../../server/store';

let store: SqliteStore;
let ledger: Ledger;
let now: number;
let seasons: Seasons;

beforeEach(() => {
  store = new SqliteStore(':memory:');
  ledger = new Ledger(store, () => now);
  now = Date.parse('2026-12-15T12:00:00Z');
  seasons = new Seasons(store, ledger, () => now);
  for (const id of ['ana', 'bia', 'caio', 'duda', 'edu']) store.createAccount({ id, email: `${id}@x.com`, nickname: id, avatar: '', createdAt: `2026-01-0${id.length}` });
});

describe('temporadas do ranking', () => {
  it('a temporada é o mês de Brasília', () => {
    expect(seasonOf(Date.parse('2027-01-01T02:59:59Z'))).toBe('2026-12');
    expect(seasonOf(Date.parse('2027-01-01T03:00:00Z'))).toBe('2027-01');
    expect(seasonName('2026-12')).toBe('dezembro de 2026');
    expect(seasonEnd('2026-12')).toBe(Date.parse('2027-01-01T03:00:00Z'));
    expect(seasons.current()).toMatchObject({ id: '2026-12', endsAt: Date.parse('2027-01-01T03:00:00Z') });
  });

  it('os pontos voltam metade do caminho até 1.000', () => {
    expect(pulled(1200)).toBe(1100);
    expect(pulled(900)).toBe(950);
    expect(pulled(1000)).toBe(1000);
  });

  it('banco novo: abre a temporada sem fechar nada; no mesmo mês nada acontece', () => {
    store.setRating('ana', 1100, 8);
    expect(seasons.rollover()).toBeNull();
    expect(seasons.rollover()).toBeNull();
    expect(store.getRating('ana')).toEqual({ rating: 1100, games: 8 });
    expect(store.currentSeason()).toBe('2026-12');
  });

  it('na virada: guarda a colocação, paga os 3 primeiros e aproxima os pontos de 1.000', () => {
    seasons.rollover();
    store.setRating('ana', 1200, 10);
    store.setRating('bia', 1300, 5);
    store.setRating('caio', 1100, 6);
    store.setRating('duda', 1050, 7);
    // Edu tem mais pontos que todos, mas jogou menos que o mínimo: não concorre.
    store.setRating('edu', 1400, SEASON.minGames - 1);
    now = Date.parse('2027-01-01T03:00:01Z');
    expect(seasons.rollover()).toBe('2026-12');

    expect(ledger.balance('bia')).toBe(1000);
    expect(ledger.balance('ana')).toBe(600);
    expect(ledger.balance('caio')).toBe(300);
    expect(ledger.balance('duda')).toBe(0);
    expect(ledger.balance('edu')).toBe(0);
    expect(ledger.transactions('bia')[0]).toMatchObject({ kind: 'season', reference: 'temporada 2026-12, 1º lugar' });

    expect(seasons.results('bia')).toEqual([{ season: '2026-12', accountId: 'bia', place: 1, rating: 1300, games: 5 }]);
    expect(seasons.results('duda')[0]).toMatchObject({ place: 4 });
    expect(seasons.results('edu')[0]).toMatchObject({ place: 0, rating: 1400 });

    expect(store.getRating('bia')).toEqual({ rating: 1150, games: 0 });
    expect(store.getRating('edu')).toEqual({ rating: 1200, games: 0 });
    // Temporada nova: ninguém no ranking até jogar.
    expect(store.leaderboard(50)).toEqual([]);
    expect(store.position('bia')).toBeNull();
  });

  it('fechar de novo não paga de novo', () => {
    seasons.rollover();
    store.setRating('ana', 1200, 10);
    now = Date.parse('2027-01-02T12:00:00Z');
    expect(seasons.rollover()).toBe('2026-12');
    expect(seasons.rollover()).toBeNull();
    expect(ledger.balance('ana')).toBe(1000);
    expect(store.getRating('ana')).toEqual({ rating: 1100, games: 0 });
  });

  it('empate em pontos: mais mesas na frente, depois a conta mais antiga', () => {
    seasons.rollover();
    store.setRating('ana', 1100, 5);
    store.setRating('bia', 1100, 9);
    store.setRating('caio', 1100, 5);
    now = Date.parse('2027-01-02T12:00:00Z');
    seasons.rollover();
    expect(['bia', 'ana', 'caio'].map((id) => seasons.results(id)[0]!.place)).toEqual([1, 2, 3]);
  });

  it('servidor desligado por meses: fecha a última temporada aberta uma vez', () => {
    seasons.rollover();
    store.setRating('ana', 1200, 10);
    now = Date.parse('2027-03-10T12:00:00Z');
    expect(seasons.rollover()).toBe('2026-12');
    expect(store.currentSeason()).toBe('2027-03');
    expect(seasons.results('ana')).toHaveLength(1);
  });
});
