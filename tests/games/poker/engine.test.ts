import { describe, expect, it } from 'vitest';
import { runBots } from '../../../src/platform/core/game';
import {
  STARTING_STACK, applyAction, bigBlindAt, card, createGame, evaluate, handName, turnOf, viewFor,
  type Action, type Card, type GameState,
} from '../../../src/games/poker/engine';
import { poker } from '../../../src/games/poker/module';
import { contractTests } from '../../platform/core/contract';

contractTests(poker);

const seats = (n: number) => ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).map((id) => ({ id, name: id.toUpperCase() }));
const act = (s: GameState, action: Action): GameState => {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const who = (s: GameState) => turnOf(s)!;
const call = (s: GameState) => act(s, { type: 'call', playerId: who(s) });
const fold = (s: GameState) => act(s, { type: 'fold', playerId: who(s) });
const raise = (s: GameState, to: number) => act(s, { type: 'raise', playerId: who(s), to });
const total = (s: GameState) => s.players.reduce((n, p) => n + p.stack + p.put, 0);
const c = (text: string): Card[] => text.split(' ').map((t) => card(t.slice(0, -1) as never, ({ o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' } as const)[t.at(-1) as 'o']));

describe('jogos de 5 cartas', () => {
  const name = (t: string) => handName(evaluate(c(t)));
  it('dá nome a cada jogo', () => {
    expect(name('2o 7e 9c Jp Ko')).toBe('Carta alta');
    expect(name('2o 2e 9c Jp Ko')).toBe('Par');
    expect(name('2o 2e 9c 9p Ko')).toBe('Dois pares');
    expect(name('2o 2e 2c Jp Ko')).toBe('Trinca');
    expect(name('Ao 2e 3c 4p 5o')).toBe('Sequência');
    expect(name('2o 7o 9o Jo Ko')).toBe('Flush');
    expect(name('2o 2e 2c Kp Ko')).toBe('Full house');
    expect(name('2o 2e 2c 2p Ko')).toBe('Quadra');
    expect(name('9c 10c Jc Qc Kc')).toBe('Straight flush');
  });

  it('ordena os jogos e desempata pelas cartas', () => {
    const order = ['2o 7e 9c Jp Ko', '2o 2e 9c Jp Ko', '2o 2e 9c 9p Ko', '2o 2e 2c Jp Ko', 'Ao 2e 3c 4p 5o', '6o 7e 8c 9p 10o', '2o 7o 9o Jo Ko', '2o 2e 2c Kp Ko', '2o 2e 2c 2p Ko', '9c 10c Jc Qc Kc'];
    const values = order.map((t) => evaluate(c(t)));
    expect(values).toEqual([...values].sort((x, y) => x - y));
    expect(evaluate(c('Ao Ae 9c 7p 3o'))).toBeGreaterThan(evaluate(c('Ao Ae 9c 7p 2o')));
    expect(evaluate(c('Ao Ae 9c 7p 3o'))).toBe(evaluate(c('Ac Ap 9o 7e 3c')));
  });

  it('escolhe as 5 melhores entre 7', () => {
    expect(handName(evaluate(c('Ao Ae Ac Kp Ko 2e 3c')))).toBe('Full house');
    expect(handName(evaluate(c('2o 3o 4o 5o 6o 9e Ke')))).toBe('Straight flush');
  });
});

describe('cegas e vez', () => {
  it('mano a mano: o botão põe a cega pequena e fala primeiro', () => {
    const s = createGame(seats(2), 'x');
    const btn = s.players[s.button]!;
    const other = s.players[1 - s.button]!;
    expect(btn.bet).toBe(10);
    expect(other.bet).toBe(20);
    expect(who(s)).toBe(btn.id);
  });

  it('com mais gente, fala primeiro quem está depois da cega grande', () => {
    const s = createGame(seats(4), 'x');
    const at = (k: number) => s.players[(s.button + k) % 4]!;
    expect(at(1).bet).toBe(10);
    expect(at(2).bet).toBe(20);
    expect(who(s)).toBe(at(3).id);
  });

  it('a cega grande ainda pode aumentar quando todos só pagaram', () => {
    let s = createGame(seats(3), 'x');
    s = call(call(s));
    const big = s.players[(s.button + 2) % 3]!;
    expect(who(s)).toBe(big.id);
    expect(viewFor(s, big.id).toCall).toBe(0);
    expect(viewFor(s, big.id).raise).not.toBeNull();
    s = call(s);
    expect(s.board).toHaveLength(3);
    // Depois do flop, fala primeiro quem está depois do botão.
    expect(who(s)).toBe(s.players[(s.button + 1) % 3]!.id);
  });

  it('as cegas sobem a cada 5 mãos e nunca param de subir', () => {
    expect(bigBlindAt(1)).toBe(20);
    expect(bigBlindAt(5)).toBe(20);
    expect(bigBlindAt(6)).toBe(40);
    expect(bigBlindAt(500)).toBeGreaterThan(STARTING_STACK * 6);
  });
});

describe('apostas', () => {
  it('quem fica sozinho leva o pote sem mostrar as cartas', () => {
    let s = createGame(seats(2), 'x');
    const btn = s.players[s.button]!.id;
    s = fold(s);
    expect(s.lastHand).toMatchObject({ id: 1, shown: [], winningHand: null });
    expect(s.lastHand!.wins).toEqual([{ playerId: s.players.find((p) => p.id !== btn)!.id, amount: 30 }]);
    expect(s.handNumber).toBe(2);
    expect(total(s)).toBe(STARTING_STACK * 2);
  });

  it('aumento abaixo do mínimo vira o mínimo; acima do que tem vira all-in', () => {
    let s = createGame(seats(2), 'x');
    s = raise(s, 25);
    expect(s.current).toBe(40);
    s = raise(s, 99_999);
    const p = s.players.find((x) => x.stack === 0)!;
    expect(p.bet).toBe(STARTING_STACK);
    expect(s.speech?.text).toBe('All-in!');
  });

  it('tempo esgotado dá mesa quando não há o que pagar e desiste quando há', () => {
    let s = createGame(seats(3), 'x');
    s = act(s, { type: 'timeout', playerId: who(s) });
    expect(s.players.filter((p) => p.folded)).toHaveLength(1);
    s = call(s);
    const big = who(s);
    s = act(s, { type: 'timeout', playerId: big });
    expect(s.players.find((p) => p.id === big)!.folded).toBe(false);
    expect(s.board).toHaveLength(3);
  });

  it('pote paralelo: o all-in menor só disputa o que pôde cobrir', () => {
    // A tem 100, B e C têm 1000. A vai all-in, B e C apostam mais. A tem a melhor mão e C a segunda.
    let s = createGame(seats(3), 'x');
    s = {
      ...s, button: 2, turn: 0, current: 20, minRaise: 20, deck: c('2o 3e 8c 9p Jo Ko'), board: [],
      players: [
        { ...s.players[0]!, stack: 100, hand: c('Ao Ae'), bet: 0, put: 0 },
        { ...s.players[1]!, stack: 990, hand: c('7c 2p'), bet: 10, put: 10 },
        { ...s.players[2]!, stack: 980, hand: c('Kc Kp'), bet: 20, put: 20 },
      ],
    };
    s = raise(s, 100); // A all-in
    s = raise(s, 400); // B aumenta
    s = call(s); // C paga
    // Flop em diante: B e C dão mesa até o fim.
    while (s.handNumber === 1) s = call(s);
    const won = Object.fromEntries(s.lastHand!.wins.map((w) => [w.playerId, w.amount]));
    expect(won).toEqual({ a: 300, c: 600 });
    expect(s.lastHand!.shown.map((x) => x.playerId).sort()).toEqual(['a', 'b', 'c']);
    expect(total(s)).toBe(2100);
  });

  it('pote empatado se divide', () => {
    let s = createGame(seats(2), 'x');
    s = {
      ...s, button: 0, turn: 0, deck: c('2o 3e 8c 9p Jo Ko Qe'),
      players: [{ ...s.players[0]!, hand: c('Ao 4e') }, { ...s.players[1]!, hand: c('Ac 4p') }],
    };
    while (s.handNumber === 1) s = call(s);
    expect(s.lastHand!.wins.map((w) => w.amount)).toEqual([20, 20]);
  });

  it('recusa jogada fora da vez', () => {
    const s = createGame(seats(2), 'x');
    const other = s.players.find((p) => p.id !== who(s))!.id;
    expect(applyAction(s, { type: 'call', playerId: other }).ok).toBe(false);
  });
});

describe('torneio', () => {
  const bots = (n: number) => Object.fromEntries(seats(n).map((p) => [p.id, poker.bot]));

  for (const n of [2, 4, 6]) {
    it(`com ${n} robôs, as fichas não somem e cada um tem uma colocação`, () => {
      const end = runBots(poker, createGame(seats(n), `torneio-${n}`), bots(n));
      expect(end.phase).toBe('gameover');
      expect(end.players.reduce((x, p) => x + p.stack, 0)).toBe(STARTING_STACK * n);
      const out = poker.outcome(end);
      expect(out.winner).toBe(end.players[end.winner!]!.id);
      expect(Object.values(out.places!)).toContain(1);
      expect(Object.values(out.places!).filter((p) => p === 1)).toHaveLength(1);
      expect(Math.max(...Object.values(out.places!))).toBeLessThanOrEqual(n);
    });
  }

  it('a visão não mostra as cartas dos outros', () => {
    const s = createGame(seats(4), 'x');
    const v = viewFor(s, 'a');
    expect(v.hand).toEqual(s.players[0]!.hand);
    const text = JSON.stringify(v);
    for (const p of s.players.slice(1)) expect(text).not.toContain(JSON.stringify(p.hand));
    expect(text).not.toContain('deck');
    expect(text).not.toContain('rng');
  });
});
