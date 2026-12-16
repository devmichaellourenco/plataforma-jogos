import { describe, expect, it } from 'vitest';
import { CHALLENGES, ChallengeError, Challenges, weekStart } from '../../../src/platform/challenges/challenges';
import { Ledger } from '../../../src/platform/ledger/ledger';
import type { MatchRecord, SeatResult } from '../../../src/platform/records/records';
import type { TableMode } from '../../../src/platform/online/protocol';
import { STARTER_BALANCE } from '../../../src/platform/wallet';
import { SqliteStore } from '../../../server/store';

let n = 0;
function match(mode: TableMode, result: SeatResult, endedAt: string): MatchRecord {
  return {
    id: `m${n++}`, gameId: 'truco-paulista', mode, roomId: mode === 'ranked' ? 'balcao' : null, seed: 's', startedAt: endedAt, endedAt, actions: [],
    seats: [
      { seatId: 'p1', accountId: 'ana', name: 'Ana', result, place: result === 'won' ? 1 : 2 },
      { seatId: 'p2', accountId: null, name: 'Visita', result: result === 'won' ? 'lost' : 'won', place: result === 'won' ? 2 : 1 },
    ],
  };
}

function setup(now: number) {
  const store = new SqliteStore(':memory:');
  store.createAccount({ id: 'ana', email: 'ana@x.com', nickname: 'Ana', avatar: '', createdAt: '' });
  const ledger = new Ledger(store, () => now);
  ledger.grantStarter('ana');
  return { store, ledger, challenges: new Challenges(store, ledger, () => now) };
}

describe('desafios da semana', () => {
  it('a semana começa segunda 00h de Brasília', () => {
    // Terça 15/12/2026 09h UTC → segunda 14/12 03h UTC.
    expect(weekStart(Date.parse('2026-12-15T09:00:00Z'))).toBe('2026-12-14T03:00:00.000Z');
    // Segunda 14/12 02h UTC ainda é domingo em Brasília.
    expect(weekStart(Date.parse('2026-12-14T02:00:00Z'))).toBe('2026-12-07T03:00:00.000Z');
  });

  it('conta só partidas da semana e não conta abandono', () => {
    const { store, challenges } = setup(Date.parse('2026-12-16T12:00:00Z'));
    store.saveMatch(match('ranked', 'won', '2026-12-14T10:00:00Z'));
    store.saveMatch(match('ranked', 'lost', '2026-12-15T10:00:00Z'));
    store.saveMatch(match('ranked', 'abandoned', '2026-12-15T11:00:00Z'));
    store.saveMatch(match('ranked', 'won', '2026-12-13T10:00:00Z')); // semana passada
    store.saveMatch(match('friends', 'lost', '2026-12-15T10:00:00Z'));
    const list = challenges.list('ana').challenges;
    expect(list.map((c) => [c.id, c.progress, c.done])).toEqual([
      ['mesas-bonus', 2, false], ['vitoria-bonus', 1, true], ['com-amigos', 1, false],
    ]);
  });

  it('paga uma vez por desafio por semana, só cumprido', () => {
    const { store, ledger, challenges } = setup(Date.parse('2026-12-16T12:00:00Z'));
    store.saveMatch(match('ranked', 'won', '2026-12-15T10:00:00Z'));
    expect(() => challenges.claim('ana', 'mesas-bonus')).toThrow(ChallengeError);
    expect(() => challenges.claim('ana', 'nao-existe')).toThrow(ChallengeError);
    challenges.claim('ana', 'vitoria-bonus');
    challenges.claim('ana', 'vitoria-bonus');
    const reward = CHALLENGES.find((c) => c.id === 'vitoria-bonus')!.reward;
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE + reward);
    expect(challenges.list('ana').challenges.find((c) => c.id === 'vitoria-bonus')!.claimed).toBe(true);
    expect(ledger.transactions('ana', 5)[0]!.kind).toBe('challenge');
  });
});
