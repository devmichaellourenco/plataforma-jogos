/**
 * Jogo responsável: pausa e autoexclusão definidas pela própria pessoa.
 * A pausa só cresce; a autoexclusão não se desfaz pelo jogo.
 */
export const PAUSES = {
  '24h': 24 * 60 * 60_000,
  '7d': 7 * 24 * 60 * 60_000,
  '30d': 30 * 24 * 60 * 60_000,
} as const;

export type PauseKind = keyof typeof PAUSES | 'forever';

export interface AccountLimits {
  /** Pausado até (ms); null sem pausa. */
  pausedUntil: number | null;
  /** Autoexclusão: sem prazo. */
  excluded: boolean;
}

export const NO_LIMITS: AccountLimits = { pausedUntil: null, excluded: false };

export interface LimitsStore {
  getLimits(accountId: string): AccountLimits | null;
  setLimits(accountId: string, limits: AccountLimits): void;
}

export class LimitsError extends Error {}

export class LimitsService {
  constructor(private store: LimitsStore, private now: () => number) {}

  get(accountId: string): AccountLimits {
    const limits = this.store.getLimits(accountId) ?? NO_LIMITS;
    if (limits.pausedUntil === null || limits.pausedUntil > this.now()) return limits;
    const next = { ...limits, pausedUntil: null };
    this.store.setLimits(accountId, next);
    return next;
  }

  /** Pode entrar numa mesa de fichas agora? Devolve o motivo quando não. */
  blocked(accountId: string): string | null {
    const limits = this.get(accountId);
    if (limits.excluded) return 'Você pediu autoexclusão: as mesas de fichas estão fechadas para esta conta.';
    if (limits.pausedUntil !== null) {
      const until = new Date(limits.pausedUntil).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      return `Você está em pausa até ${until}.`;
    }
    return null;
  }

  /** Só aumenta: uma pausa mais curta que a atual não muda nada. */
  pause(accountId: string, kind: PauseKind): AccountLimits {
    const limits = this.get(accountId);
    if (kind !== 'forever' && !PAUSES[kind]) throw new LimitsError('Pausa desconhecida.');
    const next = kind === 'forever'
      ? { ...limits, excluded: true }
      : { ...limits, pausedUntil: Math.max(limits.pausedUntil ?? 0, this.now() + PAUSES[kind]) };
    this.store.setLimits(accountId, next);
    return next;
  }
}
