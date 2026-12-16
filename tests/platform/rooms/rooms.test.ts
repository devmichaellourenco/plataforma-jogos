import { randomBytes, randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Action, GameState, PlayerView } from '../../../src/games/truco/engine';
import { HAND_MS, TRICK_MS, trucoPaulista as game } from '../../../src/games/truco/module';
import { REACTIONS, REACTION_GAP_MS, type ClientMessage, type ServerMessage } from '../../../src/platform/online/protocol';
import { IDLE_ROOM_MS, RoomServer } from '../../../src/platform/rooms/rooms';

/** Mesa com amigos rodando o truco, com navegadores de mentira. */
type Msg = ServerMessage<PlayerView>;
class Client {
  inbox: Msg[] = [];
  session: { receive: (m: ClientMessage<Action>) => void; close: () => void };
  constructor(server: RoomServer<GameState, Action, PlayerView>) {
    this.session = server.connect({ send: (m) => this.inbox.push(m) });
  }
  say(m: ClientMessage<Action>) { this.session.receive(m); }
  last<T extends Msg['t']>(t: T) { return this.inbox.filter((m) => m.t === t).at(-1) as Extract<Msg, { t: T }> | undefined; }
  get view() { return this.last('game')!.view; }
  get error() { return this.last('error')?.message; }
}

function table(start = true) {
  const server = new RoomServer(game, { randomBytes: (n) => randomBytes(n), randomId: () => randomUUID(), seed: () => 'mesa-teste' });
  const ana = new Client(server);
  ana.say({ t: 'create', name: '  Ana  ' });
  const { code, token } = ana.last('seated')!;
  const bia = new Client(server);
  bia.say({ t: 'join', code: ` ${code.toLowerCase()} `, name: 'Bia' });
  if (start) ana.say({ t: 'start' });
  return { server, ana, bia, code, token };
}
/** Quem está na vez e quem espera. */
const turn = (ana: Client, bia: Client) => (ana.view.turn === ana.view.me ? [ana, bia] : [bia, ana]) as [Client, Client];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('mesa com amigos', () => {
  it('código de 5 letras, duas cadeiras, e só o anfitrião começa', () => {
    const { server, ana, bia, code } = table(false);
    expect(code).toMatch(/^[A-Z]{5}$/);
    expect(ana.last('room')!.room.seats.map((s) => s.name)).toEqual(['Ana', 'Bia']);
    const late = new Client(server);
    late.say({ t: 'join', code, name: 'Caio' });
    expect(late.error).toBe('A mesa está cheia.');
    late.say({ t: 'join', code: 'ZZZZZ', name: 'Caio' });
    expect(late.error).toMatch(/não encontrada/);
    bia.say({ t: 'start' });
    expect(bia.error).toMatch(/Só quem criou/);
    server.shutdown();
  });

  it('cada um recebe só as próprias cartas, e fingir ser o outro não adianta', () => {
    const { server, ana, bia } = table();
    expect(ana.view.hand.some((c) => bia.view.hand.includes(c))).toBe(false);
    for (const c of [ana, bia]) expect(JSON.stringify(c.inbox)).not.toMatch(/"rng"|"deck"/);
    const [now, wait] = turn(ana, bia);
    wait.say({ t: 'act', action: { type: 'play', playerId: now.view.me, index: 0 } });
    expect(wait.error).toMatch(/vez/);
    expect(now.view.table).toHaveLength(0);
    server.shutdown();
  });

  it('quem caiu volta à mesma cadeira com a mesma mão', () => {
    const { server, ana, code, token } = table();
    const { hand } = ana.view;
    ana.session.close();
    const back = new Client(server);
    back.say({ t: 'resume', code, token });
    expect(back.view.hand).toEqual(hand);
    server.shutdown();
  });

  it('o relógio joga por quem demora, e espera a tela mostrar a vaza', () => {
    const { server, ana, bia } = table();
    const [now, wait] = turn(ana, bia);
    expect(now.last('game')!.msLeft).toBe(30_000);
    vi.advanceTimersByTime(30_000);
    expect(wait.view.table).toHaveLength(1);
    wait.say({ t: 'act', action: { type: 'play', playerId: '', index: 0 } });
    expect(wait.last('game')!.msLeft).toBe(30_000 + TRICK_MS);
    server.shutdown();
  });

  it('quem abandona deixa um robô, que joga no ritmo da mesa até o fim', () => {
    const { server, ana, bia } = table();
    const [now, wait] = turn(ana, bia);
    now.say({ t: 'leave' });
    const before = wait.view.step;
    vi.advanceTimersByTime(game.botPaceMs! - 1);
    expect(wait.view.step).toBe(before);
    vi.advanceTimersByTime(1);
    expect(wait.view.step).toBe(before + 1);
    for (let i = 0; i < 400 && !wait.last('game')!.over; i++) vi.advanceTimersByTime(30_000 + TRICK_MS + HAND_MS);
    expect(wait.last('game')!.over).toBe(true);
    wait.say({ t: 'rematch' });
    expect(wait.last('room')!.room).toMatchObject({ started: false });
    expect(wait.last('room')!.room.seats).toHaveLength(1);
    server.shutdown();
  });

  it('reações chegam aos dois, sem metralhar', () => {
    const { server, ana, bia } = table();
    ana.say({ t: 'react', reaction: 0 });
    ana.say({ t: 'react', reaction: 1 });
    expect(bia.inbox.filter((m) => m.t === 'reaction')).toHaveLength(1);
    vi.advanceTimersByTime(REACTION_GAP_MS);
    ana.say({ t: 'react', reaction: REACTIONS.length });
    expect(bia.inbox.filter((m) => m.t === 'reaction')).toHaveLength(1);
    server.shutdown();
  });

  it('mesa sem ninguém some depois de um tempo', () => {
    const { server, ana, bia } = table(false);
    ana.session.close();
    bia.session.close();
    expect(server.size).toBe(1);
    vi.advanceTimersByTime(IDLE_ROOM_MS);
    expect(server.size).toBe(0);
  });
});
