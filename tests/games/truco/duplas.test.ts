import { describe, expect, it } from 'vitest';
import { botToAct, runBots } from '../../../src/platform/core/game';
import { HUMAN_ID, nextBot, startFriendlyMatch } from '../../../src/platform/match/match';
import { applyAction, card, createGame, viewFor, type Action, type GameState } from '../../../src/games/truco/engine';
import { trucoPaulista as game } from '../../../src/games/truco/module';

/** Ana e Caio contra Bia e Duda: lugares pares são uma dupla, ímpares a outra. */
const four = [{ id: 'ana', name: 'Ana' }, { id: 'bia', name: 'Bia' }, { id: 'caio', name: 'Caio' }, { id: 'duda', name: 'Duda' }];
/** Mesa montada: a Ana começa, vira 6 (manilha 7). */
const table = (patch: Partial<GameState> = {}): GameState => {
  const s = createGame(four, 'duplas');
  const hands = [
    [card('3', 'paus'), card('4', 'ouros'), card('5', 'ouros')],
    [card('3', 'copas'), card('2', 'paus'), card('K', 'paus')],
    [card('7', 'paus'), card('A', 'ouros'), card('Q', 'ouros')],
    [card('2', 'copas'), card('J', 'paus'), card('4', 'paus')],
  ];
  return { ...s, dealer: 3, turn: 0, phase: 'play', vira: card('6', 'paus'), players: s.players.map((p, i) => ({ ...p, hand: hands[i]! })), ...patch };
};
const act = (s: GameState, action: Action): GameState => {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const refuse = (s: GameState, action: Action) => {
  const r = applyAction(s, action);
  expect(r.ok).toBe(false);
  return r.ok ? '' : r.error;
};

describe('truco em duplas: regras', () => {
  it('parceiro senta em frente: lugares 0 e 2 contra 1 e 3, e a vez gira pela mesa', () => {
    const s = table();
    expect(viewFor(s, 'ana').players.map((p) => p.team)).toEqual([0, 1, 0, 1]);
    const after = act(s, { type: 'play', playerId: 'ana', index: 1 });
    expect(after.turn).toBe(1);
  });

  it('qualquer um da dupla responde ao truco, e quem responde fala pelos dois', () => {
    const s = act(table(), { type: 'raise', playerId: 'ana' });
    expect(s.phase).toBe('raise');
    // Quem está na vez de responder é a Bia, mas a Duda também pode.
    expect(game.turn(s)).toMatchObject({ playerIds: ['bia', 'duda'], anyOf: true });
    expect(viewFor(s, 'duda')).toMatchObject({ answering: true, canRaiseTo: 6 });
    expect(viewFor(s, 'caio')).toMatchObject({ answering: false, canRaiseTo: null });
    expect(refuse(s, { type: 'accept', playerId: 'caio' })).toMatch(/vez/);
    const accepted = act(s, { type: 'accept', playerId: 'duda' });
    expect(accepted).toMatchObject({ phase: 'play', value: 3, turn: 0 });
    // Depois de aceito, a Bia não aceita de novo.
    expect(refuse(accepted, { type: 'accept', playerId: 'bia' })).toMatch(/vez|pedido/);
  });

  it('o parceiro pode pedir seis pela dupla; quem corre entrega pelos dois', () => {
    let s = act(table(), { type: 'raise', playerId: 'ana' });
    s = act(s, { type: 'raise', playerId: 'duda' });
    expect(s).toMatchObject({ phase: 'raise', value: 3, raise: { team: 1, to: 6 } });
    expect(game.turn(s)!.playerIds.sort()).toEqual(['ana', 'caio']);
    const ran = act(s, { type: 'run', playerId: 'caio' });
    expect(ran.score).toEqual([0, 3]);
  });

  it('tempo esgotado na vez da dupla: corre uma vez só', () => {
    const s = act(table(), { type: 'raise', playerId: 'ana' });
    const once = act(s, game.timeout('duda'));
    expect(once.score).toEqual([1, 0]);
    expect(applyAction(once, game.timeout('bia')).ok).toBe(once.turn === 1);
  });

  it('mão de onze: a dupla com 11 vê as cartas do parceiro para decidir; os outros não', () => {
    const deal: GameState = { ...table({ score: [11, 4], phase: 'eleven', turn: 0, locked: true }) };
    const ana = viewFor(deal, 'ana');
    const caio = viewFor(deal, 'caio');
    expect(ana.partnerHand).toEqual(deal.players[2]!.hand);
    expect(caio.partnerHand).toEqual(deal.players[0]!.hand);
    expect(viewFor(deal, 'bia').partnerHand).toBeNull();
    expect(viewFor(deal, 'duda').partnerHand).toBeNull();
    expect(game.turn(deal)).toMatchObject({ playerIds: ['ana', 'caio'], anyOf: true });
    // Caio decide pela dupla; depois da decisão ninguém mais vê a mão do parceiro.
    const played = act(deal, { type: 'accept', playerId: 'caio' });
    expect(played).toMatchObject({ phase: 'play', value: 3 });
    expect(viewFor(played, 'ana').partnerHand).toBeNull();
  });

  it('fora da mão de onze, ninguém vê a mão do parceiro', () => {
    const s = table();
    for (const p of four) {
      const v = viewFor(s, p.id);
      expect(v.partnerHand).toBeNull();
      const others = s.players.filter((x) => x.id !== p.id).flatMap((x) => x.hand);
      expect(JSON.stringify(v.hand)).toBe(JSON.stringify(s.players.find((x) => x.id === p.id)!.hand));
      expect(others.some((c) => v.hand.includes(c))).toBe(false);
    }
  });

  it('a partida termina com os dois da dupla vencedora em primeiro', () => {
    const bots = Object.fromEntries(four.map((p) => [p.id, game.bot]));
    const end = runBots(game, game.create(four, 'fim-duplas'), bots);
    const out = game.outcome(end);
    expect(out.over).toBe(true);
    expect(out.winners).toHaveLength(2);
    const [a, b] = out.winners!;
    expect(viewFor(end, a!).myTeam).toBe(viewFor(end, b!).myTeam);
    expect(out.places![a!]).toBe(1);
    expect(Object.values(out.places!).filter((p) => p === 2)).toHaveLength(2);
  });

  it('mesa de 3 não existe', () => {
    expect(() => game.create(four.slice(0, 3), 'x')).toThrow(/2 ou 4/);
    expect(() => startFriendlyMatch(game, { humanName: 'Ana', botCount: 2, seed: 'x' })).toThrow(/2 ou 4/);
  });
});

describe('truco em duplas: gente responde antes de robô', () => {
  it('na vez da dupla, o robô espera enquanto houver uma pessoa que pode responder', () => {
    const turn = { playerIds: ['robo', 'gente'], limitMs: 1, key: 'k', anyOf: true };
    expect(botToAct(turn, (id) => id === 'robo')).toBeUndefined();
    expect(botToAct({ ...turn, playerIds: ['robo', 'outro'] }, () => true)).toBe('robo');
    // Escolha simultânea (sem anyOf): cada robô age por si.
    expect(botToAct({ ...turn, anyOf: undefined }, (id) => id === 'robo')).toBe('robo');
  });

  it('contra robôs: com um robô de parceiro, quem responde ao truco é você', () => {
    const m = startFriendlyMatch(game, { humanName: 'Ana', botCount: 3, seed: 'parceiro' });
    expect(m.seats.map((s) => s.id)).toEqual([HUMAN_ID, 'bot1', 'bot2', 'bot3']);
    // O robô do lugar 1 (adversário) pede truco; quem responderia é o robô do lugar 2, meu parceiro.
    const s: GameState = { ...m.state, phase: 'play', turn: 1, locked: false, raisedBy: null, value: 1, raise: null };
    const raised = act(s, { type: 'raise', playerId: 'bot1' });
    expect(game.turn(raised)!.playerIds).toEqual(['bot2', HUMAN_ID]);
    expect(nextBot(game, { ...m, state: raised })).toBeNull();
    expect(viewFor(raised, HUMAN_ID).answering).toBe(true);
  });

  it('robôs jogam partidas inteiras em duplas, sem ação inválida', () => {
    const bots = Object.fromEntries(four.map((p) => [p.id, game.bot]));
    for (let k = 0; k < 200; k++) expect(game.outcome(runBots(game, game.create(four, `bots-${k}`), bots)).over).toBe(true);
  });
});
