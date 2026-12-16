import { describe, expect, it } from 'vitest';
import type { Action, GameState } from '../../../src/games/truco/engine';
import { trucoPaulista as game } from '../../../src/games/truco/module';
import { runBots } from '../../../src/platform/core/game';
import type { MatchRecord } from '../../../src/platform/records/records';
import { replayViews } from '../../../src/platform/records/replay';

describe('rever a partida', () => {
  it('refaz a partida pela semente e mostra só a visão do assento', () => {
    const players = [{ id: 'p1', name: 'Ana' }, { id: 'p2', name: 'Bia' }];
    const actions: Action[] = [];
    const start: GameState = game.create(players, 'semente-1');
    const end = runBots(game, start, { p1: game.bot, p2: game.bot }, (a) => actions.push(a));
    expect(game.outcome(end).over).toBe(true);
    const record: MatchRecord = {
      id: 'm1', gameId: 'truco-paulista', mode: 'friends', roomId: null, seed: 'semente-1', startedAt: '', endedAt: '', actions,
      seats: players.map((p, i) => ({ seatId: p.id, accountId: `acc${i}`, name: p.name, result: i ? 'lost' : 'won', place: i + 1 })),
    };
    const steps = replayViews(game, record, 'p1');
    expect(steps.length).toBeGreaterThan(5);
    expect(steps[0]).toEqual(game.view(start, 'p1'));
    expect(steps.at(-1)).toEqual(game.view(end, 'p1'));
    // Nenhum passo repetido.
    for (let i = 1; i < steps.length; i++) expect(JSON.stringify(steps[i])).not.toBe(JSON.stringify(steps[i - 1]));
  });
});
