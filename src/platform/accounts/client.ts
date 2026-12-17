/**
 * Conversa do navegador com a API da conta. A sessão fica num cookie que o navegador guarda
 * e o script não lê: aqui só pedimos e mostramos.
 */
import type { SuspicionReport } from '../admin/suspicions';
import type { ChallengeProgress } from '../challenges/challenges';
import type { PushTarget } from '../notify/notify';
import type { TableMode } from '../online/protocol';
import type { SeasonInfo } from '../rating/seasons';
import type { MatchSummary, PlayerStats, SeatResult } from '../records/records';
import type { Transaction } from '../wallet/types';
import type { AccountLimits, PauseKind } from './limits';
import type { DeviceInfo } from './service';

export interface Rating {
  rating: number;
  games: number;
  /** Posição no ranking; null antes da primeira mesa de fichas. */
  position: number | null;
}

export interface Me {
  account: { id: string; email: string; nickname: string; avatar: string; createdAt: string };
  /** Insígnias conquistadas. */
  badges: string[];
  /** Temporada aberta. */
  season: SeasonInfo;
  /** Temporadas fechadas em que jogou; `place` 0 = não concorreu ao prêmio. */
  seasons: { season: string; place: number; rating: number; games: number }[];
  balance: number;
  stats: PlayerStats;
  rating: Rating;
  /** Vê o painel de suspeitas. */
  admin?: boolean;
}

export interface Ranking {
  top: { nickname: string; rating: number; games: number; avatar: string; badges: string[] }[];
  mine: Rating | null;
  season: SeasonInfo;
}

export interface WeekChallenges {
  weekStart: string;
  challenges: ChallengeProgress[];
}

/** Uma partida para rever: o que o seu assento viu a cada passo. */
export interface Replay<V = unknown> {
  id: string;
  gameId: string;
  mode: TableMode;
  roomId: string | null;
  endedAt: string;
  seatId: string;
  seats: { seatId: string; name: string; result: SeatResult; place: number }[];
  steps: V[];
}

export type { AccountLimits, DeviceInfo, MatchSummary, PauseKind, SuspicionReport };

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly retryInMs?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Endereço da API: VITE_API no build; sem ele, o mesmo endereço do site (/api). */
export function apiBase(): string {
  return (import.meta.env.VITE_API as string | undefined) ?? '';
}

export class AccountApi {
  constructor(private base = apiBase()) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(this.base + path, {
        method,
        credentials: 'include',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'Sem conexão com o servidor.');
    }
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.error ?? 'Erro no servidor.', data.retryInMs);
    return data as T;
  }

  /** Quem está conectado; null sem sessão (o servidor responde 204). */
  async me(): Promise<Me | null> {
    return (await this.call<Me | undefined>('GET', '/api/me')) ?? null;
  }

  requestCode(email: string): Promise<void> {
    return this.call('POST', '/api/auth/code', { email });
  }

  verify(email: string, code: string): Promise<Me> {
    return this.call('POST', '/api/auth/verify', { email, code });
  }

  logout(): Promise<void> {
    return this.call('POST', '/api/auth/logout');
  }

  logoutAll(): Promise<void> {
    return this.call('POST', '/api/auth/logout-all');
  }

  rename(nickname: string): Promise<Me> {
    return this.call('PATCH', '/api/me', { nickname });
  }

  setAvatar(avatar: string): Promise<Me> {
    return this.call('PATCH', '/api/me', { avatar });
  }

  /** Chave pública dos avisos; null se o servidor não envia avisos. */
  async pushKey(): Promise<string | null> {
    return (await this.call<{ key: string | null }>('GET', '/api/push/key')).key;
  }

  pushOn(target: PushTarget, topic = 'fila'): Promise<void> {
    return this.call('POST', '/api/me/push', { ...target, topic });
  }

  async pushStatus(endpoint: string, topic = 'fila'): Promise<boolean> {
    return (await this.call<{ on: boolean }>('POST', '/api/me/push/status', { endpoint, topic })).on;
  }

  /** Desliga um tipo de aviso neste aparelho; devolve quantos tipos ainda ficam ligados nele. */
  async pushOff(endpoint: string, topic = 'fila'): Promise<number> {
    return (await this.call<{ left?: number }>('DELETE', '/api/me/push', { endpoint, topic })).left ?? 0;
  }

  async transactions(): Promise<Transaction[]> {
    return (await this.call<{ transactions: Transaction[] }>('GET', '/api/me/transactions')).transactions;
  }

  /** Quantos esperam em cada sala das mesas de fichas. */
  async queues(): Promise<Record<string, number>> {
    return (await this.call<{ waiting: Record<string, number> }>('GET', '/api/queues')).waiting;
  }

  ranking(): Promise<Ranking> {
    return this.call('GET', '/api/ranking');
  }

  challenges(): Promise<WeekChallenges> {
    return this.call('GET', '/api/me/challenges');
  }

  claimChallenge(id: string): Promise<WeekChallenges & { balance: number }> {
    return this.call('POST', '/api/me/challenges/claim', { id });
  }

  async matches(): Promise<MatchSummary[]> {
    return (await this.call<{ matches: MatchSummary[] }>('GET', '/api/me/matches')).matches;
  }

  replay<V>(id: string): Promise<Replay<V>> {
    return this.call('GET', `/api/me/matches/${encodeURIComponent(id)}`);
  }

  async devices(): Promise<DeviceInfo[]> {
    return (await this.call<{ devices: DeviceInfo[] }>('GET', '/api/me/sessions')).devices;
  }

  async revokeDevice(id: string): Promise<DeviceInfo[]> {
    return (await this.call<{ devices: DeviceInfo[] }>('POST', '/api/me/sessions/revoke', { id })).devices;
  }

  limits(): Promise<AccountLimits> {
    return this.call('GET', '/api/me/limits');
  }

  pause(kind: PauseKind): Promise<AccountLimits> {
    return this.call('POST', '/api/me/pause', { kind });
  }

  suspicions(): Promise<SuspicionReport> {
    return this.call('GET', '/api/admin/suspicions');
  }

  /** Arquivo com tudo o que o servidor guarda da conta. */
  async exportData(): Promise<Blob> {
    return new Blob([JSON.stringify(await this.call('GET', '/api/me/export'), null, 2)], { type: 'application/json' });
  }

  /** Exclui a conta; `confirm` precisa ser EXCLUIR. */
  deleteAccount(confirm: string): Promise<void> {
    return this.call('POST', '/api/me/delete', { confirm });
  }
}
