/**
 * Aviso de fila: quem pediu é avisado no aparelho quando alguém começa a esperar numa sala
 * das mesas de fichas. O aviso não diz quem espera. Caso de uso puro: o envio de verdade (Web Push) e o
 * banco entram pelas portas `PushSender` e `PushStore`.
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
  putPushTarget(accountId: string, target: PushTarget, at: number): void;
  deletePushTarget(endpoint: string): void;
  pushTargets(accountId: string): PushTarget[];
  /** Contas com aviso ligado. */
  pushAccounts(): string[];
  lastPushAt(accountId: string): number | null;
  setLastPushAt(accountId: string, at: number): void;
}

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

  /** Liga o aviso neste aparelho. */
  subscribe(accountId: string, target: PushTarget): void {
    if (!validTarget(target)) throw new NotifyError('Este navegador não entregou um endereço de aviso válido.');
    const { store, now } = this.deps;
    store.transaction(() => {
      const mine = store.pushTargets(accountId);
      if (!mine.some((t) => t.endpoint === target.endpoint) && mine.length >= NOTICE.maxDevices) {
        throw new NotifyError(`O aviso já está ligado em ${NOTICE.maxDevices} aparelhos. Desligue em um deles primeiro.`);
      }
      // O mesmo aparelho pode ter trocado de conta: o endereço passa a ser só desta.
      store.deletePushTarget(target.endpoint);
      store.putPushTarget(accountId, { endpoint: target.endpoint, p256dh: target.p256dh, auth: target.auth }, now());
    });
  }

  /** Desliga o aviso de um aparelho da própria conta. */
  unsubscribe(accountId: string, endpoint: string): void {
    if (this.deps.store.pushTargets(accountId).some((t) => t.endpoint === endpoint)) this.deps.store.deletePushTarget(endpoint);
  }

  isOn(accountId: string, endpoint: string): boolean {
    return this.deps.store.pushTargets(accountId).some((t) => t.endpoint === endpoint);
  }

  /**
   * Alguém ficou esperando numa sala: avisa os outros. Devolve quantas contas foram avisadas.
   * Quem espera não é identificado, e ninguém recebe mais de um aviso a cada 30 minutos.
   */
  /** `game`: o jogo da fila, no texto e no endereço do aviso; sem ele, o aviso fala só da sala. */
  async someoneWaiting(roomId: string, players: number, byAccountId: string, game?: { id: string; title: string }): Promise<number> {
    const { store, now, send, skip, title } = this.deps;
    const room = findRoom(roomId);
    if (!room) return 0;
    const at = now();
    const message: PushMessage = {
      title: `${title}: tem gente procurando mesa`,
      body: `Alguém espera ${game ? `no ${game.title}, ` : 'em '}${room.title}, entrada de ${room.entryFee} fichas. Toque para sentar.`,
      url: `/?${game ? `jogo=${encodeURIComponent(game.id)}&` : ''}sala=${encodeURIComponent(roomId)}&jogadores=${players}`,
      tag: 'fila',
    };
    const chosen = store.pushAccounts().filter((id) => {
      if (id === byAccountId || skip?.(id)) return false;
      const last = store.lastPushAt(id);
      return last === null || at - last >= NOTICE.gapMs;
    });
    let notified = 0;
    for (const accountId of chosen) {
      // Marca antes de enviar: dois pedidos seguidos não avisam a mesma conta duas vezes.
      store.setLastPushAt(accountId, at);
      const results = await Promise.all(store.pushTargets(accountId).map(async (target) => {
        const result = await send(target, message, NOTICE.ttlSeconds).catch(() => 'failed' as const);
        if (result === 'gone') store.deletePushTarget(target.endpoint);
        return result;
      }));
      if (results.includes('sent')) notified++;
    }
    return notified;
  }
}
