import { describe, expect, it } from 'vitest';
import { LimitsService, PAUSES } from '../../../src/platform/accounts/limits';
import { SqliteStore } from '../../../server/store';

function setup() {
  const store = new SqliteStore(':memory:');
  store.createAccount({ id: 'ana', email: 'ana@x.com', nickname: 'Ana', avatar: '', createdAt: '' });
  let now = Date.parse('2026-12-15T12:00:00Z');
  return { limits: new LimitsService(store, () => now), tick: (ms: number) => { now += ms; } };
}


describe('jogo responsável', () => {
  it('pausa bloqueia até o fim e não encurta', () => {
    const { limits, tick } = setup();
    expect(limits.blocked('ana')).toBeNull();
    limits.pause('ana', '7d');
    limits.pause('ana', '24h'); // mais curta: não muda
    tick(PAUSES['24h'] + 1);
    expect(limits.blocked('ana')).toMatch(/pausa/);
    tick(PAUSES['7d']);
    expect(limits.blocked('ana')).toBeNull();
  });

  it('autoexclusão não acaba sozinha', () => {
    const { limits, tick } = setup();
    limits.pause('ana', 'forever');
    tick(365 * 24 * 60 * 60_000);
    expect(limits.blocked('ana')).toMatch(/autoexclusão/);
  });

});
