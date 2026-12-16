import { describe, expect, it } from 'vitest';
import { trucoPaulista as game } from '../../../src/games/truco/module';
import { framesBetween } from '../../../src/games/truco/ui/frames';
import { HUMAN_ID, nextBot, playHuman, startFriendlyMatch, stepBot } from '../../../src/platform/match/match';

describe('partida contra robô', () => {
  it('um passo de cada vez até o fim, e a tela mostra cada vaza e cada mão uma única vez', () => {
    for (let k = 0; k < 30; k++) {
      let m = startFriendlyMatch(game, { humanName: ' ', botCount: 1, seed: `m${k}` });
      expect(m.seats[0]!.name).toBe('Você');
      let [tricks, hands, steps] = [0, 0, 0];
      while (!game.outcome(m.state).over) {
        expect(++steps).toBeLessThan(1000);
        const before = game.view(m.state, HUMAN_ID);
        const action = nextBot(game, m) ? null : game.bot.act(before, HUMAN_ID);
        m = action ? playHuman(game, m, action).match : stepBot(game, m);
        const frames = framesBetween(before, game.view(m.state, HUMAN_ID), action?.type === 'play' ? action.index : null);
        tricks += frames.filter((f) => f.trick && !f.result).length;
        hands += frames.filter((f) => f.result).length;
        // A soma do tempo dos quadros é a pausa que o relógio respeita.
        expect(frames.reduce((t, f) => t + f.ms, 0)).toBe(game.pauseAfter(m.previous, m.state));
        for (const f of frames.filter((x) => x.trick)) expect(f.view.hand).toHaveLength(3 - f.view.tricks.length);
      }
      expect([tricks, hands]).toEqual([m.state.lastTrick?.id ?? 0, m.state.lastHand!.id]);
    }
  });
});
