import { describe, expect, it } from 'vitest';
import { runBots } from '../../../src/platform/core/game';
import { HUMAN_ID, startFriendlyMatch } from '../../../src/platform/match/match';
import { houseBot } from '../../../src/games/poker/bots';
import {
  START_STACK, applyAction, card, createGame, evaluate, handName, viewFor, type Action, type Card, type GameState,
} from '../../../src/games/poker/engine';
import { poker as game } from '../../../src/games/poker/module';
import { contractTests } from '../../platform/core/contract';

contractTests(game);

const two = [{ id: 'ana', name: 'Ana' }, { id: 'bia', name: 'Bia' }];
const three = [...two, { id: 'caio', name: 'Caio' }];
const act = (s: GameState, action: Action): GameState => {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const who = (s: GameState) => s.players[s.turn]!.id;
const total = (s: GameState) => s.players.reduce((t, p) => t + p.stack + p.put, 0);
/** Troca as cartas das mãos e o começo do baralho, sem mexer no resto. */
const rig = (s: GameState, hands: Card[][], board: Card[]): GameState => ({
  ...s,
  players: s.players.map((p, i) => ({ ...p, hand: hands[i] ?? p.hand })),
  deck: [...board, ...s.deck.filter((c) => !board.includes(c) && !hands.flat().includes(c))],
});

describe('poker: jogos', () => {
  const name = (cards: Card[]) => handName(evaluate(cards));
  it('reconhece cada jogo', () => {
    expect(name([card('A', 'paus'), card('K', 'copas'), card('9', 'ouros'), card('7', 'espadas'), card('2', 'paus')])).toBe('Carta alta');
    expect(name([card('A', 'paus'), card('A', 'copas'), card('9', 'ouros'), card('7', 'espadas'), card('2', 'paus')])).toBe('Par');
    expect(name([card('A', 'paus'), card('A', 'copas'), card('9', 'ouros'), card('9', 'espadas'), card('2', 'paus')])).toBe('Dois pares');
    expect(name([card('9', 'paus'), card('9', 'copas'), card('9', 'ouros'), card('7', 'espadas'), card('2', 'paus')])).toBe('Trinca');
    expect(name([card('A', 'paus'), card('2', 'copas'), card('3', 'ouros'), card('4', 'espadas'), card('5', 'paus')])).toBe('Sequência');
    expect(name([card('A', 'paus'), card('J', 'paus'), card('9', 'paus'), card('7', 'paus'), card('2', 'paus')])).toBe('Flush');
    expect(name([card('9', 'paus'), card('9', 'copas'), card('9', 'ouros'), card('2', 'espadas'), card('2', 'paus')])).toBe('Full house');
    expect(name([card('9', 'paus'), card('9', 'copas'), card('9', 'ouros'), card('9', 'espadas'), card('2', 'paus')])).toBe('Quadra');
    expect(name([card('5', 'copas'), card('6', 'copas'), card('7', 'copas'), card('8', 'copas'), card('9', 'copas'), card('A', 'paus'), card('A', 'ouros')])).toBe('Straight flush');
  });

  it('desempata pelo valor e pelas cartas de apoio', () => {
    const board = [card('K', 'paus'), card('K', 'copas'), card('7', 'ouros'), card('4', 'espadas'), card('2', 'paus')];
    const ace = evaluate([card('A', 'ouros'), card('9', 'copas'), ...board]);
    const queen = evaluate([card('Q', 'ouros'), card('J', 'copas'), ...board]);
    expect(ace).toBeGreaterThan(queen);
    // A sequência até o 5 perde para a até o 6.
    const wheel = evaluate([card('A', 'paus'), card('2', 'copas'), card('3', 'ouros'), card('4', 'espadas'), card('5', 'paus')]);
    const six = evaluate([card('6', 'paus'), card('2', 'copas'), card('3', 'ouros'), card('4', 'espadas'), card('5', 'paus')]);
    expect(six).toBeGreaterThan(wheel);
    // Mesma mão na mesa: empate.
    expect(evaluate([card('3', 'ouros'), card('8', 'copas'), ...board])).toBe(evaluate([card('3', 'copas'), card('8', 'ouros'), ...board]));
  });
});

describe('poker: apostas', () => {
  it('começa com as cegas postas e cada um com duas cartas', () => {
    const s = createGame(three, 'cegas');
    expect(s.players.every((p) => p.hand.length === 2)).toBe(true);
    expect(s.players.map((p) => p.put).sort((a, b) => a - b)).toEqual([0, 10, 20]);
    expect(total(s)).toBe(START_STACK * 3);
    // Em três, fala primeiro quem está depois da cega grande: o botão.
    expect(s.turn).toBe(s.button);
  });

  it('mano a mano, o botão põe a cega pequena e fala primeiro', () => {
    const s = createGame(two, 'mano');
    expect(s.players[s.button]!.put).toBe(10);
    expect(s.turn).toBe(s.button);
  });

  it('pagar e dar mesa abre o flop; quem passa fora entrega o pote', () => {
    let s = createGame(two, 'flop');
    const first = who(s);
    s = act(s, { type: 'call', playerId: first });
    s = act(s, { type: 'call', playerId: who(s) });
    expect(s.board).toHaveLength(3);
    // Depois do flop, fala primeiro quem não está no botão.
    expect(s.turn).not.toBe(s.button);
    const folder = who(s);
    const other = s.players.find((p) => p.id !== folder)!;
    s = act(s, { type: 'raise', playerId: folder, to: 40 });
    s = act(s, { type: 'fold', playerId: who(s) });
    expect(s.lastHand!.winners).toEqual([{ playerId: folder, amount: 80 }]);
    expect(s.lastHand!.shown).toEqual([]);
    expect(s.players.find((p) => p.id === folder)!.stack + s.players.find((p) => p.id === folder)!.put).toBe(START_STACK + 20);
    expect(other.id).not.toBe(folder);
    expect(total(s)).toBe(START_STACK * 2);
  });

  it('recusa jogada fora da vez e aumento sem fichas para isso', () => {
    const s = createGame(two, 'recusa');
    const waiting = s.players.find((_, i) => i !== s.turn)!;
    expect(applyAction(s, { type: 'call', playerId: waiting.id }).ok).toBe(false);
    expect(applyAction(s, { type: 'raise', playerId: who(s), to: Number.NaN }).ok).toBe(false);
  });

  it('aumento abaixo do mínimo sobe para o mínimo; acima do que tem vira all-in', () => {
    let s = createGame(two, 'minimo');
    s = act(s, { type: 'raise', playerId: who(s), to: 25 });
    expect(s.currentBet).toBe(40);
    s = act(s, { type: 'raise', playerId: who(s), to: 999_999 });
    expect(s.currentBet).toBe(START_STACK);
    expect(s.speech!.text).toBe('All-in!');
  });

  it('tempo esgotado dá mesa quando dá e passa fora quando há aposta', () => {
    let s = createGame(two, 'tempo');
    s = act(s, { type: 'call', playerId: who(s) });
    const bb = who(s);
    s = act(s, { type: 'timeout', playerId: bb });
    expect(s.board).toHaveLength(3);
    expect(s.players.every((p) => !p.folded)).toBe(true);
    s = act(s, { type: 'raise', playerId: who(s), to: 100 });
    s = act(s, { type: 'timeout', playerId: who(s) });
    expect(s.handNumber).toBe(2);
  });
});

describe('poker: abertura e potes', () => {
  it('all-in dos dois corre a mesa até o fim e paga a melhor mão', () => {
    let s = createGame(two, 'showdown');
    const a = s.turn;
    const hands: Card[][] = [];
    hands[a] = [card('A', 'paus'), card('A', 'copas')];
    hands[1 - a] = [card('7', 'paus'), card('2', 'ouros')];
    s = rig(s, hands, [card('K', 'ouros'), card('9', 'espadas'), card('4', 'copas'), card('J', 'paus'), card('3', 'espadas')]);
    s = act(s, { type: 'raise', playerId: who(s), to: START_STACK });
    s = act(s, { type: 'call', playerId: who(s) });
    expect(s.phase).toBe('gameover');
    expect(s.lastHand!.board).toHaveLength(5);
    expect(s.lastHand!.rank).toBe('Par');
    expect(s.lastHand!.shown).toHaveLength(2);
    const champion = s.players[a]!;
    expect(champion.place).toBe(1);
    expect(champion.stack).toBe(START_STACK * 2);
    expect(game.outcome(s)).toMatchObject({ over: true, winner: champion.id });
  });

  it('pote lateral: o all-in curto só disputa o que cobriu', () => {
    let s = createGame(three, 'lateral');
    // Caio tem pouco: 100 fichas.
    s = { ...s, players: s.players.map((p) => (p.id === 'caio' ? { ...p, stack: p.stack - (START_STACK - 100) } : p)) };
    const seat = (id: string) => s.players.findIndex((p) => p.id === id);
    const hands: Card[][] = [];
    hands[seat('caio')] = [card('A', 'paus'), card('A', 'copas')];
    hands[seat('ana')] = [card('K', 'paus'), card('K', 'copas')];
    hands[seat('bia')] = [card('7', 'paus'), card('2', 'ouros')];
    s = rig(s, hands, [card('Q', 'ouros'), card('9', 'espadas'), card('4', 'copas'), card('J', 'paus'), card('3', 'espadas')]);
    const start = Object.fromEntries(s.players.map((p) => [p.id, p.stack + p.put]));
    for (let guard = 0; guard < 10 && s.handNumber === 1; guard++) {
      const id = who(s);
      const p = s.players[s.turn]!;
      const pushes = id !== 'bia' && p.bet + p.stack > s.currentBet;
      s = act(s, pushes ? { type: 'raise', playerId: id, to: 999_999 } : { type: 'call', playerId: id });
    }
    const won = Object.fromEntries(s.lastHand!.winners.map((w) => [w.playerId, w.amount]));
    // Caio leva 3 × 100 (o que cobriu de cada um); Ana leva o resto, entre ela e Bia.
    expect(won.caio).toBe(300);
    expect(won.ana).toBe((start.bia! - 100) * 2);
    expect(total(s)).toBe(START_STACK * 2 + 100);
  });

  it('quem zera sai do torneio com a colocação certa', () => {
    let s = createGame(three, 'fora');
    const out = who(s);
    const hands: Card[][] = s.players.map((p) => (p.id === out ? [card('7', 'paus'), card('2', 'ouros')] : []));
    hands[s.players.findIndex((p) => p.id !== out)] = [card('A', 'paus'), card('A', 'copas')];
    s = rig(s, hands, [card('Q', 'ouros'), card('9', 'espadas'), card('4', 'copas'), card('J', 'paus'), card('3', 'espadas')]);
    s = act(s, { type: 'raise', playerId: out, to: 999_999 });
    while (s.handNumber === 1) s = act(s, { type: who(s) === s.players.find((p) => p.hand.includes(card('A', 'paus')))!.id ? 'call' : 'fold', playerId: who(s) });
    const loser = s.players.find((p) => p.id === out)!;
    expect(loser.place).toBe(3);
    expect(loser.hand).toEqual([]);
    expect(s.players.filter((p) => p.place === null)).toHaveLength(2);
    expect(viewFor(s, out).turn).not.toBe(out);
  });
});

describe('poker: visão e robôs', () => {
  it('ninguém vê as cartas dos outros antes da abertura', () => {
    const s = createGame(three, 'segredo');
    const v = viewFor(s, 'ana');
    const json = JSON.stringify(v);
    for (const p of s.players.filter((x) => x.id !== 'ana')) for (const c of p.hand) expect(v.hand).not.toContain(c);
    expect(json).not.toContain('"deck"');
    expect(v.hand).toEqual(s.players.find((p) => p.id === 'ana')!.hand);
  });

  it('o robô só faz jogadas válidas e decide igual com a mesma visão', () => {
    const s = createGame(three, 'robo');
    const v = viewFor(s, who(s));
    expect(houseBot.act(v, who(s))).toEqual(houseBot.act(v, who(s)));
    const end = runBots(game, s, Object.fromEntries(three.map((p) => [p.id, houseBot])));
    expect(game.outcome(end).over).toBe(true);
  });

  it('partida contra robôs começa com você na mesa', () => {
    const m = startFriendlyMatch(game, { humanName: 'Eu', botCount: 3, seed: 'treino' });
    expect(viewFor(m.state, HUMAN_ID).hand).toHaveLength(2);
  });
});
