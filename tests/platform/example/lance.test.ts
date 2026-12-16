import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { HUMAN_ID, playHuman, startFriendlyMatch } from '../../../src/platform/match/match';
import type { ServerMessage } from '../../../src/platform/online/protocol';
import { RoomServer } from '../../../src/platform/rooms/rooms';
import { contractTests } from '../core/contract';
import { lance, type LanceView } from './lance';

/** Prova de que a plataforma serve a outro jogo sem mudar uma linha dela. */
contractTests(lance);

describe('outro jogo na mesma plataforma', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('contra robôs, com escolha simultânea, até o fim', () => {
    let match = startFriendlyMatch(lance, { humanName: 'Eu', botCount: 4, seed: 'x' });
    for (let i = 0; i < 100 && !lance.outcome(match.state).over; i++) match = playHuman(lance, match, { type: 'pick', playerId: HUMAN_ID, value: 3 }).match;
    expect(lance.outcome(match.state).over).toBe(true);
    expect(() => startFriendlyMatch(lance, { humanName: 'Eu', botCount: 5, seed: 'x' })).toThrow('2 a 5 jogadores');
  });

  it('na mesa online, o relógio e o tempo esgotado vêm do jogo', () => {
    const server = new RoomServer(lance, { randomBytes: (n) => randomBytes(n), randomId: () => randomUUID() });
    const inbox: ServerMessage<LanceView>[] = [];
    const ana = server.connect({ send: (m) => inbox.push(m) });
    const bia = server.connect({ send: () => undefined });
    ana.receive({ t: 'create', name: 'Ana' });
    bia.receive({ t: 'join', code: (inbox.find((m) => m.t === 'seated') as Extract<ServerMessage, { t: 'seated' }>).code, name: 'Bia' });
    ana.receive({ t: 'start' });
    for (let r = 0; r < 3; r++) {
      ana.receive({ t: 'act', action: { type: 'pick', playerId: 'qualquer', value: 3 } });
      vi.advanceTimersByTime(11_000);
    }
    const end = inbox.filter((m) => m.t === 'game').at(-1) as Extract<ServerMessage<LanceView>, { t: 'game' }>;
    expect(end).toMatchObject({ over: true, view: { scores: { p1: 3, p2: 0 } } });
    server.shutdown();
  });
});
