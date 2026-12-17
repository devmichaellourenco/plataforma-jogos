/**
 * Conexão do navegador com o servidor da mesa online. Reconecta sozinha e volta
 * à mesma cadeira pelo token guardado nesta aba (sessionStorage: cada aba é um jogador).
 */
import type { ClientMessage, RoomInfo, ServerMessage } from './protocol';

/** Reação na tela por alguns segundos. */
export interface ShownReaction {
  id: number;
  playerId: string;
  reaction: number;
}

const REACTION_SHOWN_MS = 3200;

export interface OnlineState<V = unknown> {
  status: 'connecting' | 'open' | 'reconnecting' | 'closed';
  code: string | null;
  playerId: string | null;
  room: RoomInfo | null;
  view: V | null;
  /** A partida da mesa acabou. */
  over: boolean;
  /** Quando o tempo da vez acaba, no relógio deste navegador. */
  deadlineAt: number | null;
  error: string | null;
  reactions: ShownReaction[];
  /** Esperando na fila da mesa paga. */
  queue: QueueState | null;
}

export interface QueueState {
  roomId: string;
  players: number;
  /** Quantas pessoas esperam nesta sala, de todos os tamanhos de mesa. */
  waiting: number;
  /** Aceita mesa de 2 até `players`. */
  flexible: boolean;
  /** Quando entrou na fila (relógio deste aparelho), para oferecer mesa menor depois de 1 minuto. */
  since: number;
}

const SEAT_KEY = 'pedemesa.online.seat';

interface SavedSeat {
  code: string;
  token: string;
  /** Jogo da mesa, para voltar à tela certa. Cadeiras antigas, sem ele, são do primeiro jogo. */
  gameId?: string;
}

function loadSeat(): SavedSeat | null {
  try {
    return JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Há uma mesa para voltar nesta aba (recarregou a página no meio do jogo)? */
export function hasSavedSeat(): boolean {
  return loadSeat() !== null;
}

/** Jogo da mesa guardada nesta aba; '' quando a cadeira é antiga e não diz; null sem mesa. */
export function savedSeatGame(): string | null {
  const seat = loadSeat();
  return seat ? seat.gameId ?? '' : null;
}

/**
 * Endereço do servidor: VITE_SERVER no build; sem ele, a porta 8787 desta mesma máquina.
 * Com `gameId`, as mesas são desse jogo (`?jogo=poker`).
 */
export function serverUrl(gameId?: string): string {
  const configured = import.meta.env.VITE_SERVER as string | undefined;
  const secure = location.protocol === 'https:';
  const url = new URL(configured || `${secure ? 'wss' : 'ws'}://${location.hostname}:8787`);
  if (gameId) url.searchParams.set('jogo', gameId);
  return url.toString();
}

export class OnlineClient<A = unknown, V = unknown> {
  state: OnlineState<V> = { status: 'connecting', code: null, playerId: null, room: null, view: null, over: false, deadlineAt: null, error: null, reactions: [], queue: null };
  private ws: WebSocket | null = null;
  private listeners = new Set<(s: OnlineState<V>) => void>();
  private queue: ClientMessage<A>[] = [];
  private retries = 0;
  private closedByUser = false;
  /** Já abriu uma vez: a próxima abertura é reconexão. */
  private reconnected = false;
  private nextReaction = 1;

  constructor(private url = serverUrl(), private gameId?: string) {
    this.open();
  }

  subscribe(fn: (s: OnlineState<V>) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  create(name: string, players?: number) {
    this.send({ t: 'create', name, players });
  }

  join(code: string, name: string) {
    this.send({ t: 'join', code, name });
  }

  /** Entra na fila da mesa paga (precisa de conta). */
  queueFor(roomId: string, players: number) {
    this.set({ queue: { roomId, players, waiting: 0, flexible: false, since: Date.now() } });
    this.send({ t: 'queue', roomId, players });
  }

  /** "Jogar com menos gente": aceita mesa menor que a escolhida. */
  flex() {
    if (!this.state.queue) return;
    this.set({ queue: { ...this.state.queue, flexible: true } });
    this.send({ t: 'flex' });
  }

  start() {
    this.send({ t: 'start' });
  }

  rematch() {
    this.send({ t: 'rematch' });
  }

  react(reaction: number) {
    this.send({ t: 'react', reaction });
  }

  act(action: A) {
    this.send({ t: 'act', action });
  }

  /** Sair da mesa (antes de começar, libera a cadeira; durante, um bot assume). */
  leave() {
    // Esquece a cadeira já: a resposta do servidor pode não chegar se a conexão fechar logo em seguida.
    sessionStorage.removeItem(SEAT_KEY);
    this.send({ t: 'leave' });
  }

  /** Fecha a conexão sem sair da mesa. */
  close() {
    this.closedByUser = true;
    this.ws?.close();
  }

  private set(patch: Partial<OnlineState<V>>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }

  private send(message: ClientMessage<A>) {
    this.set({ error: null });
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
    else this.queue.push(message);
  }

  private open() {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retries = 0;
      this.set({ status: 'open', error: null });
      const seat = loadSeat();
      if (seat) ws.send(JSON.stringify({ t: 'resume', code: seat.code, token: seat.token } satisfies ClientMessage<A>));
      // Caiu enquanto esperava na fila: o servidor tirou da fila, então entra de novo.
      const { queue } = this.state;
      if (this.reconnected && queue && !seat) {
        ws.send(JSON.stringify({ t: 'queue', roomId: queue.roomId, players: queue.players } satisfies ClientMessage<A>));
        if (queue.flexible) ws.send(JSON.stringify({ t: 'flex' } satisfies ClientMessage<A>));
      }
      this.reconnected = true;
      for (const m of this.queue.splice(0)) ws.send(JSON.stringify(m));
    };
    ws.onmessage = (event) => this.receive(JSON.parse(String(event.data)) as ServerMessage<V>);
    ws.onclose = () => {
      if (this.closedByUser) return this.set({ status: 'closed' });
      // Caiu: tenta de novo, cada vez esperando um pouco mais (até 10 s).
      const wait = Math.min(10_000, 500 * 2 ** this.retries++);
      this.set({ status: 'reconnecting' });
      window.setTimeout(() => this.open(), wait);
    };
  }

  private receive(message: ServerMessage<V>) {
    switch (message.t) {
      case 'seated':
        sessionStorage.setItem(SEAT_KEY, JSON.stringify({ code: message.code, token: message.token, ...(this.gameId ? { gameId: this.gameId } : {}) } satisfies SavedSeat));
        return this.set({ code: message.code, playerId: message.playerId, queue: null });
      case 'queued':
        return this.set({
          queue: {
            roomId: message.roomId, players: message.players, waiting: message.waiting, flexible: message.min < message.players,
            since: this.state.queue?.since ?? Date.now(),
          },
        });
      case 'room':
        // Mesa de volta à sala de espera (jogar de novo): a partida antiga sai da tela.
        return this.set(message.room.started ? { room: message.room } : { room: message.room, view: null, over: false, deadlineAt: null });
      case 'game':
        return this.set({ view: message.view, over: message.over, deadlineAt: message.msLeft === null ? null : Date.now() + message.msLeft });
      case 'reaction': {
        // Uma por pessoa: a nova troca a anterior. Some sozinha depois de alguns segundos.
        const id = this.nextReaction++;
        window.setTimeout(() => this.set({ reactions: this.state.reactions.filter((r) => r.id !== id) }), REACTION_SHOWN_MS);
        return this.set({
          reactions: [...this.state.reactions.filter((r) => r.playerId !== message.playerId), { id, playerId: message.playerId, reaction: message.reaction }],
        });
      }
      case 'error':
        return this.set({ error: message.message });
      case 'left':
        sessionStorage.removeItem(SEAT_KEY);
        // A fila fica anotada: se saiu por falta de saldo, a tela ainda diz de que mesa era.
        return this.set({ code: null, playerId: null, room: null, view: null, over: false, deadlineAt: null, reactions: [] });
    }
  }
}
