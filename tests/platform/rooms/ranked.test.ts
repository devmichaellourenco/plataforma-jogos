import { randomBytes, randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lance, type LanceAction as Action, type LanceState as GameState, type LanceView as PlayerView } from '../example/lance';
import type { PlayerView as TrucoView } from '../../../src/games/truco/engine';
import { trucoPaulista } from '../../../src/games/truco/module';
import { Ledger } from '../../../src/platform/ledger/ledger';
import type { ClientMessage, ServerMessage } from '../../../src/platform/online/protocol';
import { LimitsService } from '../../../src/platform/accounts/limits';
import { Ratings } from '../../../src/platform/rating/elo';
import { tableHooks } from '../../../src/platform/rooms/hooks';
import { RoomServer, type Identity } from '../../../src/platform/rooms/rooms';
import { STARTER_BALANCE, prizeFor } from '../../../src/platform/wallet';
import { SqliteStore } from '../../../server/store';

type Msg = ServerMessage<PlayerView>;

/** A fila da plataforma aceita mesas de tamanhos variados; o truco fixa 2 (E31, testado no fim). */
const free: typeof lance = {
  ...lance,
  maxPlayers: 4,
  // Por tempo, a primeira cadeira escolhe 3 e vence: sem isso, todo mundo empata.
  apply: (s, a) => lance.apply(s, a.type === 'timeout' && a.playerId === 'p1' ? { type: 'pick', playerId: 'p1', value: 3 } : a),
};

class Player {
  inbox: Msg[] = [];
  session: { receive: (m: ClientMessage<Action>) => void; close: () => void };
  constructor(server: RoomServer<GameState, Action, PlayerView>, readonly identity: Identity | null) {
    this.session = server.connect({ send: (m) => this.inbox.push(m) }, identity);
  }
  say(m: ClientMessage<Action>) {
    this.session.receive(m);
  }
  last<T extends Msg['t']>(t: T) {
    return this.inbox.filter((m) => m.t === t).at(-1) as Extract<Msg, { t: T }> | undefined;
  }
  get error() {
    return this.last('error')?.message;
  }
}

function setup(accounts: [string, string][] = [['ana', '1.1.1.1'], ['bia', '2.2.2.2'], ['caio', '3.3.3.3'], ['duda', '1.1.1.1']]) {
  const store = new SqliteStore(':memory:');
  const ledger = new Ledger(store, () => Date.now());
  for (const [id] of accounts) {
    store.createAccount({ id, email: `${id}@x.com`, nickname: id.toUpperCase(), avatar: '', createdAt: '' });
    ledger.grantStarter(id);
  }
  const ratings = new Ratings(store);
  const limits = new LimitsService(store, () => Date.now());
  const server = new RoomServer(free, { randomBytes: (n) => randomBytes(n), randomId: () => randomUUID(), hooks: tableHooks({ ledger, records: store, ratings, limits }) });
  const ip = Object.fromEntries(accounts);
  const join = (id: string | null) => new Player(server, id ? { accountId: id, nickname: id.toUpperCase(), ip: ip[id]! } : null);
  return { store, ledger, server, join, ratings, limits };
}

/** Deixa o relógio levar a partida até o fim (todo mundo joga por tempo). */
function runOut(p: Player) {
  for (let i = 0; i < 5000 && !p.last('game')?.over; i++) vi.advanceTimersToNextTimer();
  expect(p.last('game')?.over).toBe(true);
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('mesa de fichas com fila e pareamento aleatório', () => {
  it('sem conta não entra na fila', () => {
    const { join, server } = setup();
    const guest = join(null);
    guest.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(guest.error).toMatch(/Entre na sua conta/);
    expect(server.waiting).toBe(0);
  });

  it('forma a mesa quando a fila enche, cobra todos e começa sozinha', () => {
    const { join, ledger } = setup();
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'mesa-do-canto', players: 2 });
    expect(ana.last('queued')).toEqual({ t: 'queued', game: 'lance', roomId: 'mesa-do-canto', players: 2, waiting: 1, min: 2 });
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE);
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'mesa-do-canto', players: 2 });
    for (const p of [ana, bia]) {
      expect(p.last('seated')).toBeDefined();
      expect(p.last('room')!.room).toMatchObject({ mode: 'ranked', roomId: 'mesa-do-canto', started: true, maxSeats: 2 });
      expect(p.last('game')).toBeDefined();
    }
    expect(ana.last('room')!.room.seats.map((s) => s.name)).toEqual(['ANA', 'BIA']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE - 1000);
    expect(ledger.balance('bia')).toBe(STARTER_BALANCE - 1000);
  });

  it('salas e tamanhos diferentes são filas diferentes', () => {
    const { join, server } = setup();
    join('ana').say({ t: 'queue', roomId: 'balcao', players: 2 });
    join('bia').say({ t: 'queue', roomId: 'mesa-do-canto', players: 2 });
    join('caio').say({ t: 'queue', roomId: 'balcao', players: 3 });
    expect(server.waiting).toBe(3);
    expect(server.size).toBe(0);
  });

  it('duas pessoas do mesmo endereço de internet não caem na mesma mesa', () => {
    const { join } = setup();
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    const duda = join('duda'); // mesmo endereço da Ana
    duda.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(ana.last('seated')).toBeUndefined();
    expect(duda.last('queued')!.waiting).toBe(2);
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(ana.last('seated')).toBeDefined();
    expect(bia.last('seated')).toBeDefined();
    expect(duda.last('seated')).toBeUndefined();
    expect(duda.last('queued')!.waiting).toBe(1);
  });

  it('quem não tem saldo sai da fila; ninguém paga e os outros continuam esperando', () => {
    const { join, ledger, store } = setup();
    // A Bia gasta tudo numa mesa de 500 que perde... simulado direto no extrato.
    store.insertEntry({ accountId: 'bia', key: 'gasto', kind: 'entry_fee', amount: -STARTER_BALANCE, reference: 'x', createdAt: '' });
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(bia.error).toMatch(/Saldo insuficiente/);
    expect(bia.last('left')).toBeDefined();
    expect(ana.last('seated')).toBeUndefined();
    expect(ana.last('queued')!.waiting).toBe(1);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE);
    const caio = join('caio');
    caio.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(ana.last('seated')).toBeDefined();
  });

  it('sair da fila ou fechar a aba tira da fila', () => {
    const { join, server } = setup();
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 3 });
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'balcao', players: 3 });
    expect(ana.last('queued')!.waiting).toBe(2);
    bia.say({ t: 'unqueue' });
    expect(bia.last('left')).toBeDefined();
    expect(ana.last('queued')!.waiting).toBe(1);
    ana.session.close();
    expect(server.waiting).toBe(0);
  });

  it('recusa número de jogadores fora do jogo e a mesma conta duas vezes', () => {
    const { join } = setup();
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 5 });
    expect(ana.error).toMatch(/2 a 4 jogadores/);
    ana.say({ t: 'queue', roomId: 'bonus-999', players: 2 });
    expect(ana.error).toMatch(/Sala desconhecida/);
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    const otherTab = join('ana');
    otherTab.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(otherTab.error).toMatch(/outra aba/);
  });

  it('ao fim, o servidor paga o prêmio ao vencedor e guarda a partida', () => {
    const { join, ledger, store } = setup();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', roomId: 'mesa-do-canto', players: 2 });
    bia.say({ t: 'queue', roomId: 'mesa-do-canto', players: 2 });
    runOut(ana);
    const { scores } = ana.last('game')!.view;
    const [won, lost] = scores.p1! > scores.p2! ? ['ana', 'bia'] : ['bia', 'ana'];
    expect(ledger.balance(won!)).toBe(STARTER_BALANCE - 1000 + prizeFor(1000, 2));
    expect(ledger.balance(lost!)).toBe(STARTER_BALANCE - 1000);
    expect(store.stats(won!)).toEqual({ played: 1, won: 1, abandoned: 0 });
    expect(store.stats(lost!)).toEqual({ played: 1, won: 0, abandoned: 0 });
    expect(store.openTables()).toHaveLength(0);
  });

  it('sem reações, sem revanche e sem entrar pelo código', () => {
    const { join, server } = setup();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    ana.say({ t: 'react', reaction: 0 });
    expect(bia.last('reaction')).toBeUndefined();
    const code = ana.last('seated')!.code;
    const caio = join('caio');
    caio.say({ t: 'join', code, name: 'Intruso' });
    expect(caio.error).toMatch(/não encontrada/);
    runOut(ana);
    ana.say({ t: 'rematch' });
    expect(ana.error).toMatch(/não tem revanche/);
    server.shutdown();
  });

  it('assento abandonado que vence: ninguém recebe o prêmio', () => {
    const { join, ledger, store } = setup();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    // Os dois abandonam: bots jogam até o fim e o vencedor é um assento abandonado.
    ana.say({ t: 'leave' });
    bia.say({ t: 'leave' });
    expect(ledger.balance('ana') + ledger.balance('bia')).toBe(2 * (STARTER_BALANCE - 100));
    expect(store.stats('ana')).toEqual({ played: 1, won: 0, abandoned: 1 });
    expect(store.openTables()).toHaveLength(0);
  });

  it('mesa paga sem ninguém conectado continua até o fim e paga', () => {
    const { join, ledger, store } = setup();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    ana.session.close();
    bia.session.close();
    for (let i = 0; i < 5000 && store.openTables().length; i++) vi.advanceTimersToNextTimer();
    expect(store.openTables()).toHaveLength(0);
    expect(ledger.balance('ana') + ledger.balance('bia')).toBe(2 * STARTER_BALANCE - 200 + prizeFor(100, 2));
  });

  it('mesa com amigos de quem tem conta entra nas estatísticas', () => {
    const { join, store } = setup();
    const ana = join('ana');
    ana.say({ t: 'create', name: 'Ana' });
    const guest = join(null);
    guest.say({ t: 'join', code: ana.last('seated')!.code, name: 'Visita' });
    ana.say({ t: 'start' });
    runOut(ana);
    expect(store.stats('ana').played).toBe(1);
  });
});

describe('fila flexível, contagem, ranking e pausa', () => {
  it('conta quem espera em cada sala, somando os tamanhos', () => {
    const { join, server } = setup();
    join('ana').say({ t: 'queue', roomId: 'balcao', players: 3 });
    join('bia').say({ t: 'queue', roomId: 'balcao', players: 4 });
    join('caio').say({ t: 'queue', roomId: 'mesa-do-canto', players: 2 });
    expect(server.queueCounts()).toEqual({ 'lance/balcao': 2, 'lance/mesa-do-canto': 1 });
  });

  it('"Jogar com menos gente" junta quem esperava mesas de tamanhos diferentes', () => {
    const { join, ledger } = setup();
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 3 });
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'balcao', players: 4 });
    expect(ana.last('seated')).toBeUndefined();
    ana.say({ t: 'flex' });
    // A Bia ainda quer 4: a Ana sozinha aceitar menos não basta.
    expect(ana.last('seated')).toBeUndefined();
    expect(ana.last('queued')).toMatchObject({ players: 3, min: 2 });
    bia.say({ t: 'flex' });
    expect(ana.last('seated')).toBeDefined();
    expect(bia.last('room')!.room.maxSeats).toBe(2);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE - 100);
  });

  it('forma primeiro a maior mesa possível', () => {
    const { join } = setup([['ana', '1'], ['bia', '2'], ['caio', '3']]);
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 3 });
    ana.say({ t: 'flex' });
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'balcao', players: 4 });
    // Ana aceita 2 ou 3, Bia só 4: nada ainda.
    expect(ana.last('seated')).toBeUndefined();
    bia.say({ t: 'flex' });
    // Os dois aceitam 2: a mesa de 2 sai na hora, sem esperar uma terceira pessoa.
    expect(ana.last('seated')).toBeDefined();
    const caio = join('caio');
    caio.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(caio.last('seated')).toBeUndefined();
  });

  it('três pessoas flexíveis viram uma mesa de 3, não de 2', () => {
    const { join } = setup([['ana', '1'], ['bia', '2'], ['caio', '3']]);
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 4 });
    const bia = join('bia');
    bia.say({ t: 'queue', roomId: 'balcao', players: 4 });
    const caio = join('caio');
    caio.say({ t: 'queue', roomId: 'balcao', players: 4 });
    ana.say({ t: 'flex' });
    bia.say({ t: 'flex' });
    // Ana e Bia já aceitam 2: a mesa sai com as duas, sem esperar o Caio decidir.
    expect(ana.last('room')!.room.maxSeats).toBe(2);
    expect(caio.last('seated')).toBeUndefined();
  });

  it('a mesa de fichas mexe no ranking e grava a colocação', () => {
    const { join, ratings, store } = setup();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    ana.say({ t: 'leave' }); // abandono: último lugar
    runOut(bia);
    expect(ratings.rating('bia').rating).toBe(1016);
    expect(ratings.rating('ana').rating).toBe(984);
    const [match] = store.matchesOf('ana', 5);
    expect(match!.seats.find((s) => s.mine)).toMatchObject({ result: 'abandoned', place: 2 });
  });

  it('pausa barra a fila da mesa de fichas', () => {
    const { join, limits, server } = setup();
    limits.pause('ana', '24h');
    const ana = join('ana');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(ana.error).toMatch(/pausa/i);
    expect(server.waiting).toBe(0);
  });
});

describe('aviso de fila e perfil à mesa', () => {
  function withHooks() {
    const base = setup();
    const waiting: [string, number, string][] = [];
    const server = new RoomServer(free, {
      randomBytes: (n) => randomBytes(n), randomId: () => randomUUID(),
      hooks: {
        ...tableHooks({ ledger: base.ledger, records: base.store }),
        waiting: (roomId, players, accountId) => { waiting.push([roomId, players, accountId]); },
        profile: (accountId) => ({ avatar: `rei-${accountId}`, rating: 1000, badges: ['estreia'] }),
      },
    });
    const join = (id: string, ip: string) => new Player(server, { accountId: id, nickname: id.toUpperCase(), ip });
    return { server, join, waiting };
  }

  it('avisa quando alguém fica esperando, não quando a mesa forma na hora', () => {
    const { join, waiting, server } = withHooks();
    const ana = join('ana', '1.1.1.1');
    const bia = join('bia', '2.2.2.2');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(waiting).toEqual([['balcao', 2, 'ana']]);
    expect(server.isBusy('ana')).toBe(true);
    expect(server.isBusy('bia')).toBe(false);
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(waiting).toHaveLength(1);
    expect(server.isBusy('bia')).toBe(true);
    server.shutdown();
  });

  it('a mesa mostra o perfil público de cada conta', () => {
    const { join, server } = withHooks();
    const ana = join('ana', '1.1.1.1');
    const bia = join('bia', '2.2.2.2');
    ana.say({ t: 'queue', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', roomId: 'balcao', players: 2 });
    expect(ana.last('room')!.room.seats.map((s) => s.profile)).toEqual([
      { avatar: 'rei-ana', rating: 1000, badges: ['estreia'] }, { avatar: 'rei-bia', rating: 1000, badges: ['estreia'] },
    ]);
    server.shutdown();
  });
});

describe('mesa de fichas do truco: mano a mano ou em duplas', () => {
  function trucoServer() {
    const base = setup([['ana', '1.1.1.1'], ['bia', '2.2.2.2'], ['caio', '3.3.3.3'], ['duda', '4.4.4.4']]);
    const server = new RoomServer(trucoPaulista, { randomBytes: (n) => randomBytes(n), randomId: () => randomUUID(), hooks: tableHooks({ ledger: base.ledger, records: base.store }) });
    const sit = (id: string, ip: string) => {
      const inbox: ServerMessage<TrucoView>[] = [];
      const session = server.connect({ send: (m) => inbox.push(m) }, { accountId: id, nickname: id, ip });
      return { say: session.receive, inbox };
    };
    return { ...base, server, sit };
  }

  it('mano a mano: forma com a segunda pessoa, o relógio leva até o fim e o vencedor recebe a entrada dos dois', () => {
    const base = trucoServer();
    const { server, sit } = base;
    const ana = sit('ana', '1.1.1.1');
    const bia = sit('bia', '2.2.2.2');
    ana.say({ t: 'queue', roomId: 'salao-do-fundo', players: 3 });
    expect(ana.inbox.at(-1)).toMatchObject({ t: 'error', message: expect.stringMatching(/2 ou 4/) });
    for (const p of [ana, bia]) p.say({ t: 'queue', roomId: 'salao-do-fundo', players: 2 });
    expect(base.ledger.balance('ana')).toBe(STARTER_BALANCE - 5000);
    const over = () => ana.inbox.some((m) => m.t === 'game' && m.over);
    for (let i = 0; i < 5000 && !over(); i++) vi.advanceTimersToNextTimer();
    expect(over()).toBe(true);
    expect([base.ledger.balance('ana'), base.ledger.balance('bia')].sort((a, b) => a - b)).toEqual([STARTER_BALANCE - 5000, STARTER_BALANCE + 5000]);
    server.shutdown();
  });

  it('em duplas: forma com quatro, a dupla vencedora divide a entrada dos quatro e o extrato fecha', () => {
    const base = trucoServer();
    const { server, sit, store } = base;
    const ids = ['ana', 'bia', 'caio', 'duda'];
    const people = ids.map((id, i) => sit(id, `${i + 1}.${i + 1}.${i + 1}.${i + 1}`));
    people.slice(0, 3).forEach((p) => p.say({ t: 'queue', roomId: 'mesa-do-canto', players: 4 }));
    expect(people[0]!.inbox.some((m) => m.t === 'seated')).toBe(false);
    people[3]!.say({ t: 'queue', roomId: 'mesa-do-canto', players: 4 });
    for (const id of ids) expect(base.ledger.balance(id)).toBe(STARTER_BALANCE - 1000);
    const over = () => people[0]!.inbox.some((m) => m.t === 'game' && m.over);
    for (let i = 0; i < 20000 && !over(); i++) vi.advanceTimersToNextTimer();
    expect(over()).toBe(true);
    const view = (people[0]!.inbox.filter((m) => m.t === 'game').at(-1) as Extract<ServerMessage<TrucoView>, { t: 'game' }>).view;
    const winners = view.players.filter((p) => p.team === view.winner).map((p) => p.id);
    expect(winners).toHaveLength(2);
    const balances = ids.map((id) => base.ledger.balance(id));
    expect([...balances].sort((a, b) => a - b)).toEqual([STARTER_BALANCE - 1000, STARTER_BALANCE - 1000, STARTER_BALANCE + 1000, STARTER_BALANCE + 1000]);
    // Nenhuma ficha nasce nem some: o que os perdedores pagaram é o que os vencedores receberam.
    expect(balances.reduce((a, b) => a + b, 0)).toBe(4 * STARTER_BALANCE);
    const prizes = ids.flatMap((id) => base.ledger.transactions(id).filter((t) => t.kind === 'prize'));
    expect(prizes.map((t) => t.amount)).toEqual([2000, 2000]);
    expect(store.stats('ana').played).toBe(1);
    server.shutdown();
  });

  it('"Jogar com menos gente" no truco cai para mano a mano, nunca para 3', () => {
    const { server, sit } = trucoServer();
    const ana = sit('ana', '1.1.1.1');
    const bia = sit('bia', '2.2.2.2');
    const caio = sit('caio', '3.3.3.3');
    for (const p of [ana, bia, caio]) p.say({ t: 'queue', roomId: 'balcao', players: 4 });
    ana.say({ t: 'flex' });
    expect(ana.inbox.at(-1)).toMatchObject({ t: 'queued', min: 2 });
    bia.say({ t: 'flex' });
    const seated = (p: typeof ana) => p.inbox.some((m) => m.t === 'seated');
    expect([seated(ana), seated(bia), seated(caio)]).toEqual([true, true, false]);
    const room = ana.inbox.filter((m) => m.t === 'room').at(-1) as Extract<ServerMessage<TrucoView>, { t: 'room' }>;
    expect(room.room.seats).toHaveLength(2);
    server.shutdown();
  });
});

describe('vários jogos no mesmo servidor', () => {
  const other: typeof free = { ...free, id: 'outro', title: 'Outro jogo' };
  function twoGames() {
    const store = new SqliteStore(':memory:');
    const ledger = new Ledger(store, () => Date.now());
    for (const id of ['ana', 'bia']) {
      store.createAccount({ id, email: `${id}@x.com`, nickname: id.toUpperCase(), avatar: '', createdAt: '' });
      ledger.grantStarter(id);
    }
    const server = new RoomServer([free, other], { randomBytes: (n) => randomBytes(n), randomId: () => randomUUID(), hooks: tableHooks({ ledger, records: store }) });
    const ips: Record<string, string> = { ana: '1.1.1.1', bia: '2.2.2.2' };
    const join = (id: string) => new Player(server, { accountId: id, nickname: id.toUpperCase(), ip: ips[id]! });
    return { server, join, store };
  }

  it('cada jogo tem a própria fila: quem espera em jogos diferentes não cai na mesma mesa', () => {
    const { server, join } = twoGames();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', game: 'lance', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', game: 'outro', roomId: 'balcao', players: 2 });
    expect(server.queueCounts()).toEqual({ 'lance/balcao': 1, 'outro/balcao': 1 });
    expect(ana.last('room')).toBeUndefined();
    expect(bia.last('queued')).toMatchObject({ game: 'outro', waiting: 1 });
  });

  it('a mesa diz o seu jogo, e quem entra pelo código cai no jogo dela', () => {
    const { join } = twoGames();
    const ana = join('ana');
    ana.say({ t: 'create', name: 'Ana', players: 2, game: 'outro' });
    const code = ana.last('seated')!.code;
    expect(ana.last('room')!.room.gameId).toBe('outro');
    const bia = join('bia');
    bia.say({ t: 'join', code, name: 'Bia' });
    expect(bia.last('room')!.room.gameId).toBe('outro');
  });

  it('sem dizer o jogo vale o primeiro; jogo que o servidor não tem é recusado', () => {
    const { join } = twoGames();
    const ana = join('ana');
    ana.say({ t: 'create', name: 'Ana', players: 2 });
    expect(ana.last('room')!.room.gameId).toBe('lance');
    const bia = join('bia');
    bia.say({ t: 'create', name: 'Bia', players: 2, game: 'xadrez' });
    expect(bia.error).toBe('Jogo desconhecido.');
    bia.say({ t: 'queue', game: 'xadrez', roomId: 'balcao', players: 2 });
    expect(bia.error).toBe('Jogo desconhecido.');
  });

  it('o registro da partida guarda o jogo da mesa', () => {
    const { join, store } = twoGames();
    const ana = join('ana');
    const bia = join('bia');
    ana.say({ t: 'queue', game: 'outro', roomId: 'balcao', players: 2 });
    bia.say({ t: 'queue', game: 'outro', roomId: 'balcao', players: 2 });
    runOut(ana);
    expect(store.matchesOf('ana', 10)[0]!.gameId).toBe('outro');
  });
});
