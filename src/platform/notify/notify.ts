/**
 * Avisos no aparelho, por tipo. Cada aparelho escolhe os tipos que quer (um nome curto, como 'fila');
 * a plataforma não sabe o que cada tipo quer dizer, só guarda e envia.
 * - Aviso de fila ('fila'): quem pediu é avisado quando alguém começa a esperar numa sala das mesas
 *   de fichas. O aviso não diz quem espera.
 * - Outros tipos (um jogo avisando o dono, por exemplo) passam por `notify`.
 * Caso de uso puro: o envio de verdade (Web Push) e o banco entram pelas portas `PushSender` e `PushStore`.
 */
import { findRoom } from '../wallet/economy';

export const NOTICE = {
  /** No máximo um aviso por conta neste intervalo. */
  gapMs: 30 * 60_000,
  /** Aparelhos com aviso ligado por conta. */
  maxDevices: 5,
  /** O aviso vale por este tempo: depois disso, o serviço do navegador desiste de entregar. */
  ttlSeconds: 10 * 60,
} as const;

/** Só serviços de aviso dos navegadores: o servidor não faz pedidos a endereços quaisquer. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];

/** O endereço e as chaves que o navegador entrega ao aceitar avisos. */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Para onde o toque no aviso leva (caminho dentro do site). */
  url: string;
  /** Avisos com a mesma etiqueta se substituem. */
  tag: string;
}

export interface PushStore {
  transaction<T>(fn: () => T): T;
  putPushTarget(accountId: string, target: PushTarget, topics: string[], at: number): void;
  deletePushTarget(endpoint: string): void;
  /** Dono e tipos de aviso de um aparelho. */
  pushTarget(endpoint: string): { accountId: string; topics: string[] } | null;
  /** Aparelhos da conta; com `topic`, só os que querem esse tipo. */
  pushTargets(accountId: string, topic?: string): PushTarget[];
  /** Contas com algum aparelho querendo este tipo de aviso. */
  pushAccounts(topic: string): string[];
  lastPushAt(accountId: string, topic?: string): number | null;
  setLastPushAt(accountId: string, at: number, topic?: string): void;
}

/** Tipo de aviso: nome curto em letras minúsculas. Sem tipo, é o aviso de fila. */
export const FILA = 'fila';
export const isTopic = (topic: unknown): topic is string => typeof topic === 'string' && /^[a-z]{2,12}$/.test(topic);

/** 'gone': o navegador cancelou a inscrição; ela deve ser apagada. */
export type PushSender = (target: PushTarget, message: PushMessage, ttlSeconds: number) => Promise<'sent' | 'gone' | 'failed'>;

export class NotifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotifyError';
  }
}

export interface NotifierDeps {
  store: PushStore;
  send: PushSender;
  now: () => number;
  /** Nome do jogo no título do aviso. */
  title: string;
  /** Quem não deve ser avisado agora: em pausa, autoexcluído, já na fila ou numa mesa. */
  skip?: (accountId: string) => boolean;
}

const KEY = /^[A-Za-z0-9_-]{16,200}$/;

function validTarget(target: PushTarget): boolean {
  if (typeof target.endpoint !== 'string' || target.endpoint.length > 1000) return false;
  if (typeof target.p256dh !== 'string' || typeof target.auth !== 'string') return false;
  if (!KEY.test(target.p256dh) || !KEY.test(target.auth)) return false;
  let url: URL;
  try {
    url = new URL(target.endpoint);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && !url.username && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
}

export class Notifier {
  constructor(private deps: NotifierDeps) {}

  /** Liga um tipo de aviso neste aparelho, somando aos tipos que ele já tem. */
  subscribe(accountId: string, target: PushTarget, topic: string = FILA): void {
    if (!validTarget(target)) throw new NotifyError('Este navegador não entregou um endereço de aviso válido.');
    if (!isTopic(topic)) throw new NotifyError('Tipo de aviso desconhecido.');
    const { store, now } = this.deps;
    store.transaction(() => {
      const mine = store.pushTargets(accountId);
      if (!mine.some((t) => t.endpoint === target.endpoint) && mine.length >= NOTICE.maxDevices) {
        throw new NotifyError(`O aviso já está ligado em ${NOTICE.maxDevices} aparelhos. Desligue em um deles primeiro.`);
      }
      // O mesmo aparelho pode ter trocado de conta: o endereço passa a ser só desta, sem os tipos da outra.
      const old = store.pushTarget(target.endpoint);
      const topics = old?.accountId === accountId ? [...new Set([...old.topics, topic])] : [topic];
      store.deletePushTarget(target.endpoint);
      store.putPushTarget(accountId, { endpoint: target.endpoint, p256dh: target.p256dh, auth: target.auth }, topics, now());
    });
  }

  /**
   * Desliga um tipo de aviso num aparelho da própria conta. Devolve quantos tipos o aparelho ainda
   * tem: com zero, ele sai da lista, e a tela pode cancelar a inscrição do navegador.
   */
  unsubscribe(accountId: string, endpoint: string, topic: string = FILA): number {
    const { store } = this.deps;
    return store.transaction(() => {
      const old = store.pushTarget(endpoint);
      if (!old || old.accountId !== accountId) return 0;
      const topics = old.topics.filter((t) => t !== topic);
      const target = store.pushTargets(accountId).find((t) => t.endpoint === endpoint)!;
      store.deletePushTarget(endpoint);
      if (topics.length) store.putPushTarget(accountId, target, topics, this.deps.now());
      return topics.length;
    });
  }

  isOn(accountId: string, endpoint: string, topic: string = FILA): boolean {
    return this.deps.store.pushTargets(accountId, topic).some((t) => t.endpoint === endpoint);
  }

  /**
   * Avisa uma conta nos aparelhos que querem este tipo, no máximo uma vez a cada `gapMs`.
   * Devolve true se algum aparelho recebeu.
   */
  async notify(accountId: string, topic: string, message: Omit<PushMessage, 'tag'>, gapMs: number): Promise<boolean> {
    const { store, now, skip } = this.deps;
    const at = now();
    if (skip?.(accountId)) return false;
    const last = store.lastPushAt(accountId, topic);
    if (last !== null && at - last < gapMs) return false;
    store.setLastPushAt(accountId, at, topic);
    return this.deliver(accountId, topic, { ...message, tag: topic });
  }

  private async deliver(accountId: string, topic: string, message: PushMessage): Promise<boolean> {
    const { store, send } = this.deps;
    const results = await Promise.all(store.pushTargets(accountId, topic).map(async (target) => {
      const result = await send(target, message, NOTICE.ttlSeconds).catch(() => 'failed' as const);
      if (result === 'gone') store.deletePushTarget(target.endpoint);
      return result;
    }));
    return results.includes('sent');
  }

  /**
   * Alguém ficou esperando numa sala: avisa os outros. Devolve quantas contas foram avisadas.
   * Quem espera não é identificado, e ninguém recebe mais de um aviso a cada 30 minutos.
   */
  /** `game`: o jogo da fila, no texto e no endereço do aviso; sem ele, o aviso fala só da sala. */
  async someoneWaiting(roomId: string, players: number, byAccountId: string, game?: { id: string; title: string }): Promise<number> {
    const { store, now, skip, title } = this.deps;
    const room = findRoom(roomId);
    if (!room) return 0;
    const at = now();
    const message: PushMessage = {
      title: `${title}: tem gente procurando mesa`,
      body: `Alguém espera ${game ? `no ${game.title}, ` : 'em '}${room.title}, entrada de ${room.entryFee} fichas. Toque para sentar.`,
      url: `/?${game ? `jogo=${encodeURIComponent(game.id)}&` : ''}sala=${encodeURIComponent(roomId)}&jogadores=${players}`,
      tag: 'fila',
    };
    const chosen = store.pushAccounts(FILA).filter((id) => {
      if (id === byAccountId || skip?.(id)) return false;
      const last = store.lastPushAt(id, FILA);
      return last === null || at - last >= NOTICE.gapMs;
    });
    let notified = 0;
    for (const accountId of chosen) {
      // Marca antes de enviar: dois pedidos seguidos não avisam a mesma conta duas vezes.
      store.setLastPushAt(accountId, at, FILA);
      if (await this.deliver(accountId, FILA, message)) notified++;
    }
    return notified;
  }
}
