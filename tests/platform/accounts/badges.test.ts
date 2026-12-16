import { describe, expect, it } from 'vitest';
import { BADGES, badgesFor } from '../../../src/platform/accounts/badges';
import { Profiles } from '../../../src/platform/accounts/profile';
import { SqliteStore } from '../../../server/store';

const none = { played: 0, won: 0, abandoned: 0 };

describe('insígnias e perfil público', () => {
  it('conta nova não tem insígnia', () => {
    expect(badgesFor({ stats: none, rating: 1000, seasons: [] })).toEqual([]);
  });

  it('partidas, vitórias e jogo limpo', () => {
    expect(badgesFor({ stats: { played: 1, won: 0, abandoned: 0 }, rating: 1000, seasons: [] })).toEqual(['estreia']);
    expect(badgesFor({ stats: { played: 20, won: 10, abandoned: 0 }, rating: 1000, seasons: [] })).toEqual(['estreia', 'dez-vitorias', 'jogo-limpo']);
    expect(badgesFor({ stats: { played: 120, won: 50, abandoned: 1 }, rating: 1000, seasons: [] })).toEqual(['estreia', 'dez-vitorias', 'cinquenta-vitorias', 'veterano']);
  });

  it('mestre vale pelos pontos de agora ou de uma temporada fechada', () => {
    expect(badgesFor({ stats: none, rating: 1200, seasons: [] })).toEqual(['mestre']);
    expect(badgesFor({ stats: none, rating: 1100, seasons: [{ place: 0, rating: 1250 }] })).toEqual(['mestre']);
  });

  it('pódio e campeão vêm das temporadas; quem não concorreu não leva', () => {
    expect(badgesFor({ stats: none, rating: 1000, seasons: [{ place: 3, rating: 1050 }] })).toEqual(['podio']);
    expect(badgesFor({ stats: none, rating: 1000, seasons: [{ place: 1, rating: 1050 }] })).toEqual(['podio', 'campeao']);
    expect(badgesFor({ stats: none, rating: 1000, seasons: [{ place: 0, rating: 1050 }, { place: 4, rating: 1050 }] })).toEqual([]);
  });

  it('toda insígnia tem título e explicação', () => {
    for (const b of BADGES) expect(b.title.length * b.text.length).toBeGreaterThan(0);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });

  it('o perfil público tem apelido, avatar, pontos e insígnias, sem e-mail', () => {
    const store = new SqliteStore(':memory:');
    store.createAccount({ id: 'ana', email: 'ana@x.com', nickname: 'Ana', avatar: 'rei-copas', createdAt: '' });
    store.setRating('ana', 1230, 4);
    const profiles = new Profiles({ findAccount: (id) => store.findAccount(id), records: store, ratings: store, seasonResults: (id) => store.seasonResults(id) });
    expect(profiles.of('ana')).toEqual({ nickname: 'Ana', avatar: 'rei-copas', rating: 1230, badges: ['mestre'] });
    expect(profiles.of('ninguem')).toBeNull();
  });
});
