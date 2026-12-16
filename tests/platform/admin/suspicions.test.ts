import { describe, expect, it } from 'vitest';
import { suspicionReport } from '../../../src/platform/admin/suspicions';
import type { MatchRecord, SeatResult } from '../../../src/platform/records/records';
import { SqliteStore } from '../../../server/store';

const NOW = Date.parse('2026-12-15T12:00:00Z');
let n = 0;

function table(seats: [string, SeatResult][], endedAt = '2026-12-10T10:00:00Z'): MatchRecord {
  return {
    id: `m${n++}`, gameId: 'truco-paulista', mode: 'ranked', roomId: 'balcao', seed: 's', startedAt: endedAt, endedAt, actions: [],
    seats: seats.map(([id, result], i) => ({ seatId: `p${i + 1}`, accountId: id, name: id, result, place: result === 'won' ? 1 : 2 })),
  };
}

describe('painel de suspeitas', () => {
  it('aponta pares frequentes, abandono que favorece e contas do mesmo aparelho', () => {
    const store = new SqliteStore(':memory:');
    for (const id of ['ana', 'bia', 'caio', 'duda']) store.createAccount({ id, email: `${id}@x.com`, nickname: id.toUpperCase(), avatar: '', createdAt: '' });
    for (let i = 0; i < 3; i++) store.saveMatch(table([['ana', 'won'], ['bia', 'lost']]));
    store.saveMatch(table([['caio', 'abandoned'], ['duda', 'won']]));
    store.saveMatch(table([['caio', 'abandoned'], ['duda', 'won']]));
    store.saveMatch(table([['caio', 'won'], ['bia', 'lost']], '2026-10-01T10:00:00Z')); // fora dos 30 dias
    store.logLogin('ana', '9.9.9.9', 'chrome', NOW - 1000);
    store.logLogin('caio', '9.9.9.9', 'chrome', NOW - 500);
    store.logLogin('bia', '9.9.9.9', 'firefox', NOW - 500);

    const report = suspicionReport(store, NOW);
    expect(report.pairs).toEqual([{ a: expect.objectContaining({ id: 'ana', nickname: 'ANA' }), b: expect.objectContaining({ id: 'bia' }), tables: 3 }]);
    expect(report.abandons).toEqual([{ quit: expect.objectContaining({ id: 'caio' }), won: expect.objectContaining({ id: 'duda' }), times: 2 }]);
    expect(report.devices).toHaveLength(1);
    expect(report.devices[0]!.accounts.map((a) => a.id).sort()).toEqual(['ana', 'caio']);
  });
});
