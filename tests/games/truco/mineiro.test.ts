import { describe, expect, it } from 'vitest';
import { runBots } from '../../../src/platform/core/game';
import { applyAction, card, createGame, strength, viewFor, type Action, type GameState } from '../../../src/games/truco/engine';
import { trucoMineiro } from '../../../src/games/truco/module';
import { contractTests } from '../../platform/core/contract';

contractTests(trucoMineiro);

const players = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bia' }];
/** Mesa montada no mineiro: a Ana começa. */
const table = (patch: Partial<GameState> = {}, a = [card('3', 'paus'), card('4', 'ouros'), card('5', 'ouros')], b = [card('3', 'copas'), card('2', 'paus'), card('K', 'paus')]): GameState => {
  const s = createGame(players, 'mineiro', 'mineiro');
  return { ...s, dealer: 1, turn: 0, players: [{ ...s.players[0]!, hand: a }, { ...s.players[1]!, hand: b }], ...patch };
};
const act = (s: GameState, action: Action): GameState => {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
/** Termina a mão atual por corrida, para o motor dar a próxima com o placar pedido. */
const nextHandAt = (score: [number, number]) => act(act(table({ score }), { type: 'raise', playerId: 'a' }), { type: 'run', playerId: 'b' });

describe('truco mineiro: cartas', () => {
  it('não tem vira, e a mão começa valendo 2', () => {
    const s = createGame(players, 'sem-vira', 'mineiro');
    expect(s.vira).toBeNull();
    expect(s.value).toBe(2);
    expect(viewFor(s, 'a')).toMatchObject({ variant: 'mineiro', vira: null, value: 2 });
  });

  it('manilhas fixas: zap, 7 de copas, espadilha e pica-fumo, nessa ordem, acima de todas', () => {
    const order = [card('4', 'paus'), card('7', 'copas'), card('A', 'espadas'), card('7', 'ouros')].map((c) => strength(c, null));
    expect(order).toEqual([...order].sort((x, y) => y - x));
    expect(Math.min(...order)).toBeGreaterThan(strength(card('3', 'paus'), null));
  });

  it('fora das manilhas vale a ordem 3, 2, A, K, J, Q, 7, 6, 5, 4', () => {
    expect(strength(card('3', 'ouros'), null)).toBeGreaterThan(strength(card('2', 'paus'), null));
    expect(strength(card('A', 'paus'), null)).toBeGreaterThan(strength(card('K', 'paus'), null));
    // Os outros 4 e 7 são cartas comuns.
    expect(strength(card('4', 'copas'), null)).toBeLessThan(strength(card('5', 'paus'), null));
    expect(strength(card('7', 'paus'), null)).toBeLessThan(strength(card('Q', 'paus'), null));
  });

  it('o zap ganha a vaza do 3', () => {
    const s = table({}, [card('4', 'paus'), card('5', 'ouros'), card('6', 'ouros')]);
    const after = act(act(s, { type: 'play', playerId: 'a', index: 0 }), { type: 'play', playerId: 'b', index: 0 });
    expect(after.lastTrick!.winner).toBe('a');
  });
});

describe('truco mineiro: pedidos', () => {
  it('truco vale 4, seis vale 8, nove 10 e doze 12', () => {
    let s = act(table(), { type: 'raise', playerId: 'a' });
    expect(s.raise!.to).toBe(4);
    expect(s.speech!.text).toBe('Truco!');
    s = act(s, { type: 'raise', playerId: 'b' });
    expect(s.raise!.to).toBe(8);
    expect(s.speech!.text).toBe('Seis!');
    s = act(s, { type: 'raise', playerId: 'a' });
    expect(s.raise!.to).toBe(10);
    s = act(s, { type: 'raise', playerId: 'b' });
    expect(s.raise!.to).toBe(12);
    expect(applyAction(s, { type: 'raise', playerId: 'a' }).ok).toBe(false);
  });

  it('correr do truco entrega os 2 da mão', () => {
    expect(act(act(table(), { type: 'raise', playerId: 'a' }), { type: 'run', playerId: 'b' }).score).toEqual([2, 0]);
  });
});

describe('truco mineiro: mão de dez', () => {
  it('com 10, o lado decide: joga valendo 4 ou corre e entrega 2; ninguém pede truco', () => {
    const s = nextHandAt([8, 4]);
    expect(s).toMatchObject({ score: [10, 4], phase: 'eleven', locked: true, value: 2 });
    expect(s.players[s.turn]!.id).toBe('a');
    expect(act(s, { type: 'run', playerId: 'a' }).score).toEqual([10, 6]);
    const on = act(s, { type: 'accept', playerId: 'a' });
    expect(on.value).toBe(4);
    expect(viewFor(on, on.players[on.turn]!.id).canRaiseTo).toBeNull();
  });

  it('10 a 10: joga-se normalmente, vendo as cartas e sem truco', () => {
    const s = nextHandAt([8, 10]);
    expect(s).toMatchObject({ phase: 'play', blind: false, locked: true });
    expect(viewFor(s, 'a').hand.every((c) => c !== null)).toBe(true);
    expect(viewFor(s, s.players[s.turn]!.id).canRaiseTo).toBeNull();
  });
});

describe('truco mineiro: partida', () => {
  it('300 partidas entre robôs terminam em 12, também em duplas', () => {
    for (const n of [2, 4]) {
      const wins = [0, 0];
      for (let k = 0; k < 300; k++) {
        const seats = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `${i}` }));
        const end = runBots(trucoMineiro, trucoMineiro.create(seats, `m${k}`), Object.fromEntries(seats.map((p) => [p.id, trucoMineiro.bot])));
        expect(end.score[end.winner!]).toBe(12);
        wins[end.winner!]!++;
      }
      expect(Math.min(...wins)).toBeGreaterThan(90);
    }
  });
});
