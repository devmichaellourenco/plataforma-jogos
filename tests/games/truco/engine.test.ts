import { describe, expect, it } from 'vitest';
import { runBots } from '../../../src/platform/core/game';
import { applyAction, card, createGame, handWinner, strength, viewFor, type Action, type GameState } from '../../../src/games/truco/engine';
import { trucoPaulista } from '../../../src/games/truco/module';
import { contractTests } from '../../platform/core/contract';

contractTests(trucoPaulista);

const players = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bia' }];
/** Mesa montada: a Ana começa, vira 6 (manilha 7). */
const table = (patch: Partial<GameState> = {}, a = [card('3', 'paus'), card('4', 'ouros'), card('7', 'ouros')], b = [card('3', 'copas'), card('2', 'paus'), card('7', 'paus')]): GameState => {
  const s = createGame(players, 'x');
  return { ...s, dealer: 1, turn: 0, vira: card('6', 'paus'), players: [{ ...s.players[0]!, hand: a }, { ...s.players[1]!, hand: b }], ...patch };
};
const act = (s: GameState, action: Action): GameState => {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const play = (s: GameState, playerId: string, index: number, hidden = false) => act(s, { type: 'play', playerId, index, hidden });

describe('cartas', () => {
  it('a manilha é a seguinte à vira, e depois do 3 vem o 4', () => {
    expect(strength(card('7', 'ouros'), card('6', 'paus'))).toBeGreaterThan(strength(card('3', 'paus'), card('6', 'paus')));
    expect(strength(card('4', 'ouros'), card('3', 'copas'))).toBeGreaterThanOrEqual(100);
  });
  it('entre manilhas: paus, copas, espadas, ouros', () => {
    const f = (['paus', 'copas', 'espadas', 'ouros'] as const).map((n) => strength(card('7', n), card('6', 'paus')));
    expect(f).toEqual([...f].sort((x, y) => y - x));
    expect(new Set(f).size).toBe(4);
  });
  it('carta virada perde de qualquer uma', () => expect(strength(null, 0)).toBeLessThan(strength(card('4', 'ouros'), card('6', 'paus'))));
});

describe('vazas', () => {
  it('duas vazas levam a mão; empate na primeira decide na segunda; nas outras vale a primeira', () => {
    expect(handWinner([0])).toBeUndefined();
    expect(handWinner([0, 0])).toBe(0);
    expect(handWinner([0, 1])).toBeUndefined();
    expect(handWinner([null, 1])).toBe(1);
    expect(handWinner([1, null])).toBe(1);
    expect(handWinner([0, 1, null])).toBe(0);
    expect(handWinner([null, null])).toBeUndefined();
    expect(handWinner([null, null, null])).toBeNull();
  });
  it('quem vence a vaza começa a próxima; no empate, quem empatou por último', () => {
    const tied = play(play(table(), 'a', 0), 'b', 0);
    expect(tied.tricks).toEqual([null]);
    expect(tied.players[tied.turn]!.id).toBe('b');
    const won = play(play(table(), 'a', 2), 'b', 0);
    expect(won.lastTrick!.winner).toBe('a');
    expect(won.players[won.turn]!.id).toBe('a');
  });
  it('carta virada só depois da primeira vaza, e ninguém vê qual era', () => {
    expect(applyAction(table(), { type: 'play', playerId: 'a', index: 0, hidden: true }).ok).toBe(false);
    const s = play(play(play(table(), 'a', 2), 'b', 0), 'a', 0, true);
    expect(viewFor(s, 'b').table).toEqual([{ playerId: 'a', card: null }]);
  });
});

describe('pedidos', () => {
  it('aceitar sobe o valor; quem pediu não pede de novo em seguida', () => {
    let s = act(table(), { type: 'raise', playerId: 'a' });
    expect(s.raise!.to).toBe(3);
    s = act(s, { type: 'accept', playerId: 'b' });
    expect(s.value).toBe(3);
    expect(s.players[s.turn]!.id).toBe('a');
    expect(viewFor(s, 'a').canRaiseTo).toBeNull();
    expect(viewFor(play(s, 'a', 0), 'b').canRaiseTo).toBe(6);
  });
  it('correr entrega o valor que já estava em jogo', () => {
    expect(act(act(table(), { type: 'raise', playerId: 'a' }), { type: 'run', playerId: 'b' }).score).toEqual([1, 0]);
    let s = act(act(table(), { type: 'raise', playerId: 'a' }), { type: 'raise', playerId: 'b' });
    expect(s.raise!.to).toBe(6);
    s = act(s, { type: 'run', playerId: 'a' });
    expect(s.score).toEqual([0, 3]);
  });
  it('sobe até doze e para', () => {
    let s = table();
    for (const id of ['a', 'b', 'a', 'b']) s = act(s, { type: 'raise', playerId: id });
    expect(s.raise!.to).toBe(12);
    expect(applyAction(s, { type: 'raise', playerId: 'a' }).ok).toBe(false);
    s = act(s, { type: 'accept', playerId: 'a' });
    expect(s.value).toBe(12);
    expect(s.players[s.turn]!.id).toBe('a');
  });
});

/** Termina a mão atual por corrida, para o motor dar a próxima com o placar pedido. */
const nextHandAt = (score: [number, number]) => act(act(table({ score }), { type: 'raise', playerId: 'a' }), { type: 'run', playerId: 'b' });

describe('mão de onze e mão de ferro', () => {
  it('com 11, o lado decide: joga valendo 3 ou corre e entrega 1; ninguém pede truco', () => {
    const s = nextHandAt([10, 4]);
    expect(s).toMatchObject({ score: [11, 4], phase: 'eleven', locked: true });
    expect(s.players[s.turn]!.id).toBe('a');
    expect(act(s, { type: 'run', playerId: 'a' }).score).toEqual([11, 5]);
    const on = act(s, { type: 'accept', playerId: 'a' });
    expect(on.value).toBe(3);
    expect(viewFor(on, on.players[on.turn]!.id).canRaiseTo).toBeNull();
  });
  it('11 a 11: ninguém vê as próprias cartas', () => {
    const s = nextHandAt([10, 11]);
    expect(s).toMatchObject({ phase: 'play', blind: true });
    expect(viewFor(s, 'a').hand).toEqual([null, null, null]);
  });
});

describe('partida', () => {
  it('a visão nunca traz a mão do outro, o baralho nem o sorteio', () => {
    const v = JSON.stringify(viewFor(table({}, undefined, [17, 21, 33]), 'a'));
    expect(v).not.toContain('rng');
    expect(v).not.toContain('[17,21,33]');
  });
  it('500 partidas entre robôs terminam em 12, equilibradas, também em duplas', () => {
    for (const n of [2, 4]) {
      const wins = [0, 0];
      for (let k = 0; k < 500; k++) {
        const seats = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `${i}` }));
        const end = runBots(trucoPaulista, createGame(seats, `s${k}`), Object.fromEntries(seats.map((p) => [p.id, trucoPaulista.bot])));
        expect(Math.max(...end.score)).toBe(12);
        wins[end.winner!]!++;
      }
      expect(Math.abs(wins[0]! - 250)).toBeLessThan(60);
    }
  });
});
