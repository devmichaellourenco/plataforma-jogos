/**
 * Mesas online para qualquer jogo: com amigos, por código, e paga, por fila com pareamento
 * aleatório. O servidor é autoritativo: guarda o estado, valida cada ação pelo `GameModule`,
 * conta o tempo e manda a cada um só a própria visão.
 * Não conhece WebSocket, Node nem banco: recebe e envia mensagens por `Connection`, recebe o sorteio
 * pronto (`RoomServerOptions`) e avisa cobrança e fim de partida por `RoomHooks`. Assim é testado
 * sem rede, sem relógio real e sem banco.
 */
import { botToAct, formatFor, formatsOf, playersText, runBots, winnersOf, type GameAction, type GameBot, type GameModule, type PlayerId } from '../core/game';
import { BOT_NAMES } from '../match/match';
import type { MatchRecord, SeatResult } from '../records/records';
import { findRoom } from '../wallet/economy';
import {
  CODE_ALPHABET, CODE_LENGTH, REACTIONS, REACTION_GAP_MS, cleanName, normalizeCode,
  type ClientMessage, type RoomInfo, type SeatProfile, type ServerMessage, type TableMode,
} from '../online/protocol';

/** Fila de uma sala da mesa paga num jogo: `poker/balcao`. */
export const queueKey = (gameId: string, roomId: string) => `${gameId}/${roomId}`;

/** Mesa sem ninguém conectado é apagada depois deste tempo. */
export const IDLE_ROOM_MS = 10 * 60_000;

export interface Connection<V = unknown> {
  send(message: ServerMessage<V>): void;
}

/** Quem está do outro lado da conexão, quando entrou na conta. */
export interface Identity {
  accountId: string;
  nickname: string;
  /** Endereço de internet: duas pessoas do mesmo endereço não caem na mesma mesa paga. */
  ip: string;
}

/** Cobrança e fim de partida, ligados pelo servidor ao extrato e ao histórico. */
export interface RoomHooks {
  /** Mesa paga formada: cobra a entrada de todos de uma vez. Sem este gancho, a fila não abre. */
  charge?(matchId: string, roomId: string, accountIds: string[]): { ok: true } | { ok: false; broke: string[] };
  /** Pode entrar na fila? Devolve o motivo quando não pode (pausa ou autoexclusão, E25). */
  admit?(accountId: string): string | null;
  /** Alguém ficou esperando na fila de uma sala de um jogo: hora de avisar quem pediu aviso. */
  waiting?(roomId: string, players: number, accountId: string, game: { id: string; title: string }): void;
  /** Perfil público de uma conta, mostrado à mesa. */
  profile?(accountId: string): SeatProfile | null;
  /** Partida terminou. `record.seats[i].result === 'won'` recebe o prêmio da mesa paga. */
  finished?(record: MatchRecord): void;
}

interface Seat<V> {
  id: PlayerId;
  name: string;
  token: string;
  accountId: string | null;
  /** Perfil público lido ao sentar. */
  profile: SeatProfile | null;
  conn: Connection<V> | null;
  /** Um robô joga neste lugar: quem abandonou ou cadeira vazia no começo. */
  bot: boolean;
  /** Robô desde o começo, numa cadeira que ficou vazia (mesa com amigos). */
  filler: boolean;
  /** Quando reagiu pela última vez (limite de frequência). */
  reactedAt: number;
}

interface Room<S, A extends GameAction, V> {
  /** O jogo desta mesa. */
  game: GameModule<S, A, V>;
  code: string;
  mode: TableMode;
  /** Sala da mesa paga. */
  roomId: string | null;
  hostId: string;
  /** Tamanho da mesa com amigos, escolhido por quem abriu. */
  size: number;
  seats: Seat<V>[];
  nextSeat: number;
  state: S | null;
  matchId: string;
  seed: string;
  startedAt: string;
  actions: A[];
  recorded: boolean;
  clockKey: string | null;
  deadline: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

/** Uma conexão aberta e onde ela está. */
interface Client<S, A extends GameAction, V> {
  conn: Connection<V>;
  identity: Identity | null;
  where: { room: Room<S, A, V>; seat: Seat<V> } | null;
  /** Fila em que está esperando. */
  queue: Waiting | null;
}

/** Quem espera na fila de uma sala e que tamanhos de mesa aceita. */
interface Waiting {
  gameId: string;
  roomId: string;
  /** Tamanho escolhido. */
  wanted: number;
  /** Menor mesa aceita: igual a `wanted` até tocar "Jogar com menos gente". */
  min: number;
}

/** Sorteios que o servidor precisa. Em produção vêm de `node:crypto`; nos testes, fixos. */
export interface RoomServerOptions {
  /** Bytes aleatórios seguros (código da mesa). */
  randomBytes: (n: number) => Uint8Array;
  /** Identificador único e imprevisível (senha de volta à cadeira, semente e id da partida). */
  randomId: () => string;
  /** Semente de cada partida; sem ela, `randomId`. */
  seed?: () => string;
  /** Código da mesa; sem ele, sorteado com `randomBytes`. */
  code?: () => string;
  hooks?: RoomHooks;
}

export class RoomServer<S, A extends GameAction, V> {
  private rooms = new Map<string, Room<S, A, V>>();
  /** Filas da mesa paga, por jogo e sala (`queueKey`), na ordem de chegada (todos os tamanhos juntos). */
  private queues = new Map<string, Client<S, A, V>[]>();
  /** Jogos deste servidor; o primeiro vale quando o pedido não diz qual. */
  private games: GameModule<S, A, V>[];

  constructor(
    games: GameModule<S, A, V> | readonly GameModule<S, A, V>[],
    private options: RoomServerOptions,
  ) {
    this.games = Array.isArray(games) ? [...games] : [games as GameModule<S, A, V>];
    if (!this.games.length) throw new Error('O servidor precisa de pelo menos um jogo.');
  }

  /** O jogo pedido; sem pedido, o primeiro. undefined quando o servidor não tem esse jogo. */
  private gameFor(id: unknown): GameModule<S, A, V> | undefined {
    return id === undefined ? this.games[0] : this.games.find((g) => g.id === id);
  }

  private randomCode(): string {
    const bytes = this.options.randomBytes(CODE_LENGTH);
    return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  }

  /** Quantas mesas existem (para monitorar). */
  get size(): number {
    return this.rooms.size;
  }

  /** Quantas pessoas esperam em cada sala de cada jogo, por `queueKey`. */
  queueCounts(): Record<string, number> {
    return Object.fromEntries([...this.queues].map(([roomId, q]) => [roomId, q.length]));
  }

  /** Quantas pessoas esperam em todas as filas (para monitorar). */
  get waiting(): number {
    let n = 0;
    for (const q of this.queues.values()) n += q.length;
    return n;
  }

  /** Uma conexão nova. Devolve quem recebe as mensagens dela e o aviso de queda. */
  connect(conn: Connection<V>, identity: Identity | null = null): { receive: (message: ClientMessage<A>) => void; close: () => void } {
    const client: Client<S, A, V> = { conn, identity, where: null, queue: null };
    const fail = (message: string) => conn.send({ t: 'error', message });
    const busy = () => client.where !== null || client.queue !== null;

    const receive = (message: ClientMessage<A>) => {
      switch (message.t) {
        case 'create': {
          if (busy()) return fail('Você já está numa mesa.');
          const game = this.gameFor(message.game);
          if (!game) return fail('Jogo desconhecido.');
          const size = message.players ?? formatsOf(game)[0]!.players;
          if (!formatFor(game, size)) return fail(`${game.title} é para ${playersText(game)} jogadores.`);
          const room = this.createRoom(game, 'friends', null, size);
          this.sit(client, room, this.addSeat(room, message.name, identity?.accountId ?? null));
          return;
        }
        case 'join': {
          if (busy()) return fail('Você já está numa mesa.');
          const room = this.rooms.get(normalizeCode(message.code));
          if (!room || room.mode !== 'friends') return fail('Mesa não encontrada. Confira o código.');
          if (room.state) return fail('Essa partida já começou.');
          if (room.seats.length >= room.size) return fail('A mesa está cheia.');
          this.sit(client, room, this.addSeat(room, message.name, identity?.accountId ?? null));
          return;
        }
        case 'resume': {
          const room = this.rooms.get(normalizeCode(message.code));
          const seat = room?.seats.find((s) => s.token === message.token);
          if (!room || !seat) return conn.send({ t: 'left' });
          if (client.where && client.where.seat !== seat) return fail('Você já está em outra mesa.');
          if (client.queue) this.unqueue(client);
          this.sit(client, room, seat);
          return;
        }
        case 'queue':
          return this.enqueue(client, message.game, message.roomId, message.players);
        case 'flex': {
          if (!client.queue) return;
          const game = this.gameFor(client.queue.gameId)!;
          client.queue.min = formatsOf(game)[0]!.players;
          this.form(game, client.queue.roomId);
          return;
        }
        case 'unqueue':
          if (client.queue) this.unqueue(client);
          conn.send({ t: 'left' });
          return;
        case 'start': {
          if (!client.where) return fail('Você não está numa mesa.');
          const { room, seat } = client.where;
          if (room.mode !== 'friends') return fail('A mesa paga começa sozinha.');
          if (seat.id !== room.hostId) return fail('Só quem criou a mesa pode começar.');
          if (room.state) return fail('A partida já começou.');
          // Cadeira vazia vira robô da casa.
          this.fillWithBots(room);
          this.startGame(room, this.options.randomId());
          return;
        }
        case 'act': {
          if (!client.where?.room.state) return fail('A partida não começou.');
          const { room, seat } = client.where;
          if (seat.bot) return fail('Você abandonou esta partida.');
          if (!message.action || typeof message.action !== 'object') return fail('Jogada inválida.');
          // O servidor decide quem está jogando: o id que vem do navegador é ignorado.
          const action = { ...message.action, playerId: seat.id };
          const result = room.game.apply(room.state!, action);
          if (!result.ok) return fail(result.error);
          const before = room.state;
          room.actions.push(action);
          room.state = result.state;
          this.changed(room, before);
          return;
        }
        case 'rematch': {
          if (!client.where?.room.state) return fail('Não há partida para repetir.');
          const { room } = client.where;
          if (room.mode !== 'friends') return fail('A mesa paga não tem revanche: procure outra mesa.');
          if (!room.game.outcome(room.state!).over) return fail('A partida ainda não terminou.');
          // Lugares de quem abandonou ficam livres; os outros continuam sentados.
          room.seats = room.seats.filter((s) => !s.bot);
          if (!room.seats.some((s) => s.id === room.hostId)) room.hostId = room.seats[0]!.id;
          room.state = null;
          room.clockKey = null;
          room.deadline = null;
          this.clearTimer(room);
          this.broadcast(room);
          return;
        }
        case 'react': {
          // Só na mesa com amigos (INTEGRITY), só na partida, só frases da lista e sem metralhar.
          if (!client.where?.room.state || client.where.seat.bot || client.where.room.mode !== 'friends') return;
          const { room, seat } = client.where;
          if (!Number.isInteger(message.reaction) || !REACTIONS[message.reaction]) return;
          const now = Date.now();
          if (now - seat.reactedAt < REACTION_GAP_MS) return;
          seat.reactedAt = now;
          for (const s of room.seats) s.conn?.send({ t: 'reaction', playerId: seat.id, reaction: message.reaction });
          return;
        }
        case 'leave': {
          if (client.queue) this.unqueue(client);
          if (!client.where) return conn.send({ t: 'left' });
          const { room, seat } = client.where;
          client.where = null;
          seat.conn = null;
          conn.send({ t: 'left' });
          this.leave(room, seat);
          return;
        }
      }
    };

    const close = () => {
      if (client.queue) this.unqueue(client);
      if (!client.where) return;
      const { room, seat } = client.where;
      client.where = null;
      if (seat.conn !== conn) return;
      seat.conn = null;
      this.broadcast(room);
      this.scheduleIdle(room);
    };

    return { receive, close };
  }

  /** Fecha tudo (desligar o servidor ou fim de teste). */
  shutdown(): void {
    for (const room of this.rooms.values()) this.drop(room);
    this.queues.clear();
  }

  /** Senta a conexão na cadeira. `announce`: manda a mesa a todos (na mesa paga, quem manda é o começo da partida). */
  private sit(client: Client<S, A, V>, room: Room<S, A, V>, seat: Seat<V>, announce = true): void {
    if (seat.conn && seat.conn !== client.conn) seat.conn.send({ t: 'left' });
    seat.conn = client.conn;
    client.where = { room, seat };
    this.cancelIdle(room);
    client.conn.send({ t: 'seated', code: room.code, playerId: seat.id, token: seat.token });
    if (announce) this.broadcast(room);
  }

  private createRoom(game: GameModule<S, A, V>, mode: TableMode, roomId: string | null, size: number): Room<S, A, V> {
    let code: string;
    do code = this.options.code?.() ?? this.randomCode();
    while (this.rooms.has(code));
    const room: Room<S, A, V> = {
      game, code, mode, roomId, hostId: '', size, seats: [], nextSeat: 1, state: null, matchId: '', seed: '', startedAt: '', actions: [],
      recorded: false, clockKey: null, deadline: null, timer: null, idleTimer: null,
    };
    this.rooms.set(code, room);
    return room;
  }

  private addSeat(room: Room<S, A, V>, name: string, accountId: string | null): Seat<V> {
    const seat: Seat<V> = { id: `p${room.nextSeat++}`, name: cleanName(name), token: this.options.randomId(), accountId,
      profile: (accountId && this.options.hooks?.profile?.(accountId)) || null, conn: null, bot: false, filler: false, reactedAt: 0 };
    room.seats.push(seat);
    if (!room.hostId) room.hostId = seat.id;
    return seat;
  }

  /** Completa a mesa com robôs da casa, com nomes da turma que ninguém está usando. */
  private fillWithBots(room: Room<S, A, V>): void {
    const taken = new Set(room.seats.map((s) => s.name));
    const names = BOT_NAMES.filter((n) => !taken.has(n));
    while (room.seats.length < room.size) {
      const seat = this.addSeat(room, names.shift() ?? 'Robô', null);
      seat.bot = true;
      seat.filler = true;
    }
  }

  private startGame(room: Room<S, A, V>, matchId: string): void {
    room.matchId = matchId;
    room.seed = this.options.seed?.() ?? this.options.randomId();
    room.startedAt = new Date().toISOString();
    room.actions = [];
    room.recorded = false;
    room.state = room.game.create(room.seats.map((s) => ({ id: s.id, name: s.name })), room.seed);
    this.changed(room, null);
  }

  // Fila da mesa paga

  /** Esta conta já está numa mesa paga que não terminou, por outra conexão? */
  private inRankedGame(accountId: string): boolean {
    for (const room of this.rooms.values()) {
      if (room.mode !== 'ranked' || !room.state || room.game.outcome(room.state).over) continue;
      if (room.seats.some((s) => s.accountId === accountId && !s.bot)) return true;
    }
    return false;
  }

  private enqueue(client: Client<S, A, V>, gameId: unknown, roomId: string, players: number): void {
    const fail = (message: string) => client.conn.send({ t: 'error', message });
    const { identity } = client;
    if (!identity) return fail('Entre na sua conta para jogar a mesa paga.');
    if (!this.options.hooks?.charge) return fail('A mesa paga não está aberta neste servidor.');
    const blocked = this.options.hooks.admit?.(identity.accountId);
    if (blocked) return fail(blocked);
    if (client.where || client.queue) return fail('Você já está numa mesa.');
    const game = this.gameFor(gameId);
    if (!game) return fail('Jogo desconhecido.');
    const room = findRoom(roomId);
    if (!room) return fail('Sala desconhecida.');
    if (!Number.isInteger(players) || !formatFor(game, players)) {
      return fail(`${game.title} é para ${playersText(game)} jogadores.`);
    }
    // Uma conta em uma fila ou mesa por vez (INTEGRITY 4.2).
    for (const q of this.queues.values()) {
      if (q.some((c) => c.identity!.accountId === identity.accountId)) return fail('Você já está procurando mesa em outra aba.');
    }
    if (this.inRankedGame(identity.accountId)) return fail('Você já está numa mesa paga em outra aba.');
    const key = queueKey(game.id, roomId);
    const queue = this.queues.get(key) ?? [];
    queue.push(client);
    this.queues.set(key, queue);
    client.queue = { gameId: game.id, roomId, wanted: players, min: players };
    this.form(game, roomId);
    // Ficou esperando: quem pediu aviso fica sabendo que há gente nesta sala.
    if (client.queue) this.options.hooks.waiting?.(roomId, players, identity.accountId, { id: game.id, title: game.title });
  }

  /** Esta conta está numa fila ou numa mesa paga em andamento? (Quem está jogando não recebe aviso de fila.) */
  isBusy(accountId: string): boolean {
    for (const q of this.queues.values()) {
      if (q.some((c) => c.identity!.accountId === accountId)) return true;
    }
    return this.inRankedGame(accountId);
  }

  private unqueue(client: Client<S, A, V>): void {
    const { gameId, roomId } = client.queue!;
    client.queue = null;
    const key = queueKey(gameId, roomId);
    const queue = (this.queues.get(key) ?? []).filter((c) => c !== client);
    if (queue.length) this.queues.set(key, queue);
    else this.queues.delete(key);
    this.announceQueue(gameId, roomId);
  }

  private announceQueue(gameId: string, roomId: string): void {
    const queue = this.queues.get(queueKey(gameId, roomId)) ?? [];
    for (const c of queue) c.conn.send({ t: 'queued', game: gameId, roomId, players: c.queue!.wanted, min: c.queue!.min, waiting: queue.length });
  }

  /**
   * A maior mesa que dá para formar agora: quem aceita o tamanho, na ordem de chegada, sem dois do
   * mesmo endereço. Vazio quando não há mesa.
   */
  private nextGroup(game: GameModule<S, A, V>, roomId: string): Client<S, A, V>[] {
    const queue = this.queues.get(queueKey(game.id, roomId)) ?? [];
    for (const { players: size } of formatsOf(game).reverse()) {
      const group: Client<S, A, V>[] = [];
      const ips = new Set<string>();
      for (const c of queue) {
        const { min, wanted } = c.queue!;
        if (size < min || size > wanted || ips.has(c.identity!.ip)) continue;
        ips.add(c.identity!.ip);
        group.push(c);
        if (group.length === size) return group;
      }
    }
    return [];
  }

  /** Forma mesas enquanto a fila tiver gente suficiente. */
  private form(game: GameModule<S, A, V>, roomId: string): void {
    const key = queueKey(game.id, roomId);
    for (;;) {
      const queue = this.queues.get(key) ?? [];
      const group = this.nextGroup(game, roomId);
      if (!group.length) break;
      const matchId = this.options.randomId();
      const charged = this.options.hooks!.charge!(matchId, roomId, group.map((c) => c.identity!.accountId));
      if (!charged.ok) {
        if (charged.broke.length === 0) throw new Error('Cobrança recusada sem dizer quem faltou.');
        // Ninguém pagou; quem não tinha saldo sai da fila, os outros continuam esperando.
        for (const c of group.filter((g) => charged.broke.includes(g.identity!.accountId))) {
          this.unqueue(c);
          c.conn.send({ t: 'error', message: 'Saldo insuficiente para esta sala.' });
          c.conn.send({ t: 'left' });
        }
        continue;
      }
      this.queues.set(key, queue.filter((c) => !group.includes(c)));
      if (!this.queues.get(key)!.length) this.queues.delete(key);
      const room = this.createRoom(game, 'ranked', roomId, group.length);
      for (const c of group) {
        c.queue = null;
        this.sit(c, room, this.addSeat(room, c.identity!.nickname, c.identity!.accountId), false);
      }
      this.startGame(room, matchId);
    }
    this.announceQueue(game.id, roomId);
  }

  private leave(room: Room<S, A, V>, seat: Seat<V>): void {
    if (!room.state) {
      // Antes de começar, sair libera a cadeira; o anfitrião passa para o próximo.
      room.seats = room.seats.filter((s) => s !== seat);
      if (room.seats.length === 0) return this.drop(room);
      if (room.hostId === seat.id) room.hostId = room.seats[0]!.id;
      this.broadcast(room);
      return;
    }
    if (!room.game.outcome(room.state).over && !seat.bot) {
      // Abandono no meio da partida: um bot da casa assume o lugar.
      seat.bot = true;
      // Era a vez de quem saiu: o relógio dele vira a vez do robô.
      if (room.game.turn(room.state)?.playerIds.includes(seat.id)) room.clockKey = null;
      this.changed(room, room.state);
    } else {
      // Partida terminada: quem sai não volta na revanche.
      seat.bot = true;
      this.broadcast(room);
    }
    this.scheduleIdle(room);
  }

  private bots(room: Room<S, A, V>): Record<PlayerId, GameBot<V, A>> {
    return Object.fromEntries(room.seats.filter((s) => s.bot).map((s) => [s.id, room.game.bot]));
  }

  /** Depois de qualquer mudança: bots jogam, o relógio é acertado e todos recebem a visão nova. */
  private changed(room: Room<S, A, V>, before: S | null): void {
    const pace = room.game.botPaceMs;
    if (!pace) room.state = runBots(room.game, room.state!, this.bots(room), (action) => room.actions.push(action));
    const state = room.state!;
    const turn = room.game.turn(state);
    const key = turn?.key ?? null;
    if (key !== room.clockKey) {
      room.clockKey = key;
      this.clearTimer(room);
      room.deadline = null;
      const bot = pace && botToAct(turn, (id) => room.seats.some((s) => s.id === id && s.bot));
      if (pace && bot) {
        room.timer = setTimeout(() => this.botMove(room, bot), pace + room.game.pauseAfter(before, state));
      } else if (turn && turn.limitMs !== null) {
        const wait = turn.limitMs + room.game.pauseAfter(before, state);
        room.deadline = Date.now() + wait;
        room.timer = setTimeout(() => this.expire(room), wait);
      }
    }
    this.broadcast(room);
    if (room.game.outcome(state).over && !room.recorded) {
      room.recorded = true;
      this.record(room);
      this.scheduleIdle(room);
    }
  }

  /** Jogos com ritmo: uma jogada do robô que ficou no lugar de alguém. */
  private botMove(room: Room<S, A, V>, id: PlayerId): void {
    room.timer = null;
    const before = room.state!;
    const action = { ...room.game.bot.act(room.game.view(before, id), id), playerId: id };
    const result = room.game.apply(before, action);
    if (!result.ok) throw new Error(`Robô fez ação inválida: ${result.error}`);
    room.actions.push(action);
    room.state = result.state;
    this.changed(room, before);
  }

  /** Partida terminada: avisa o servidor (prêmio da mesa paga, estatísticas, auditoria). */
  private record(room: Room<S, A, V>): void {
    const finished = this.options.hooks?.finished;
    if (!finished) return;
    // Mesa com amigos só entra no histórico se alguém estava com a conta aberta.
    if (room.mode === 'friends' && !room.seats.some((s) => s.accountId)) return;
    const outcome = room.game.outcome(room.state!);
    const { winner, places } = outcome;
    const winners = winnersOf(outcome);
    // Robô de cadeira vazia não abandonou: ganha ou perde como qualquer um.
    const result = (s: Seat<V>): SeatResult => (s.bot && !s.filler ? 'abandoned' : winners.includes(s.id) ? 'won' : 'lost');
    // Abandono conta como último lugar, mesmo que o bot no lugar tenha vencido: quem ficou é
    // ordenado entre si pela colocação do jogo (sem ela, vencedor à frente dos outros).
    const gamePlace = (s: Seat<V>): number => places?.[s.id] ?? (winners.includes(s.id) ? 1 : 2);
    const quit = (s: Seat<V>) => s.bot && !s.filler;
    const present = room.seats.filter((s) => !quit(s));
    const place = (s: Seat<V>): number =>
      quit(s) ? present.length + 1 : 1 + present.filter((o) => gamePlace(o) < gamePlace(s)).length;
    finished({
      id: room.matchId,
      gameId: room.game.id,
      mode: room.mode,
      roomId: room.roomId,
      seed: room.seed,
      startedAt: room.startedAt,
      endedAt: new Date().toISOString(),
      seats: room.seats.map((s) => ({ seatId: s.id, accountId: s.accountId, name: s.name, result: result(s), place: place(s) })),
      winners: winners.length ? winners : winner ? [winner] : [],
      actions: room.actions,
    });
  }

  /** Tempo esgotado: o sistema joga por quem ainda não jogou (seção 4.4, D15). */
  private expire(room: Room<S, A, V>): void {
    room.timer = null;
    if (!room.state) return;
    const before = room.state;
    let state: S = before;
    const turn = room.game.turn(state);
    for (const id of turn?.playerIds ?? []) {
      const action = room.game.timeout(id);
      const result = room.game.apply(state, action);
      if (result.ok) {
        room.actions.push(action);
        state = result.state;
        // A dupla responde uma vez só.
        if (turn!.anyOf) break;
      }
    }
    room.state = state;
    room.clockKey = null;
    this.changed(room, before);
  }

  private info(room: Room<S, A, V>): RoomInfo {
    return {
      code: room.code,
      gameId: room.game.id,
      hostId: room.hostId,
      started: room.state !== null,
      maxSeats: room.mode === 'ranked' ? room.seats.length : room.size,
      mode: room.mode,
      roomId: room.roomId,
      seats: room.seats.map((s) => ({ id: s.id, name: s.name, connected: s.conn !== null, replacedByBot: s.bot && !s.filler, ...(s.filler ? { bot: true } : {}), ...(s.profile ? { profile: s.profile } : {}) })),
    };
  }

  private broadcast(room: Room<S, A, V>): void {
    const info = this.info(room);
    const msLeft = room.deadline === null ? null : Math.max(0, room.deadline - Date.now());
    for (const seat of room.seats) {
      if (!seat.conn) continue;
      seat.conn.send({ t: 'room', room: info });
      if (room.state) seat.conn.send({ t: 'game', view: room.game.view(room.state, seat.id), msLeft, over: room.game.outcome(room.state).over });
    }
  }

  private clearTimer(room: Room<S, A, V>): void {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
  }

  private cancelIdle(room: Room<S, A, V>): void {
    if (room.idleTimer) clearTimeout(room.idleTimer);
    room.idleTimer = null;
  }

  private scheduleIdle(room: Room<S, A, V>): void {
    if (room.seats.some((s) => s.conn) || room.idleTimer || !this.rooms.has(room.code)) return;
    // Mesa paga em andamento não é apagada: o relógio leva a partida até o fim e o prêmio sai.
    if (room.mode === 'ranked' && room.state && !room.game.outcome(room.state).over) return;
    room.idleTimer = setTimeout(() => this.drop(room), IDLE_ROOM_MS);
  }

  private drop(room: Room<S, A, V>): void {
    this.clearTimer(room);
    this.cancelIdle(room);
    this.rooms.delete(room.code);
  }
}
