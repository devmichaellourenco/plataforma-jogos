/**
 * Desafios da semana: metas simples que valem para qualquer jogo, pagas em fichas.
 * O progresso vem só das partidas que o servidor viu; o pagamento sai pelo extrato, uma vez por semana.
 */
import type { Ledger } from '../ledger/ledger';

export type ChallengeMetric = 'rankedPlayed' | 'rankedWon' | 'friendsPlayed';

export interface Challenge {
  id: string;
  title: string;
  metric: ChallengeMetric;
  goal: number;
  /** Prêmio em fichas. */
  reward: number;
}

export const CHALLENGES: readonly Challenge[] = [
  { id: 'mesas-bonus', title: 'Jogue 3 mesas de fichas', metric: 'rankedPlayed', goal: 3, reward: 100 },
  { id: 'vitoria-bonus', title: 'Vença 1 mesa de fichas', metric: 'rankedWon', goal: 1, reward: 150 },
  { id: 'com-amigos', title: 'Jogue 2 partidas com amigos', metric: 'friendsPlayed', goal: 2, reward: 100 },
];

/** Brasília não tem horário de verão: sempre UTC−3. */
const BRASILIA_OFFSET_MS = -3 * 60 * 60_000;

/** Começo da semana (segunda 00h de Brasília) que contém `now`, em ISO (UTC). */
export function weekStart(now: number): string {
  const local = new Date(now + BRASILIA_OFFSET_MS);
  const daysSinceMonday = (local.getUTCDay() + 6) % 7;
  const monday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysSinceMonday);
  return new Date(monday - BRASILIA_OFFSET_MS).toISOString();
}

export type WeekCounts = Record<ChallengeMetric, number>;

export interface ChallengeStore {
  /** Partidas da conta terminadas desde `since` (ISO), por métrica. Abandono não conta. */
  weekCounts(accountId: string, since: string): WeekCounts;
}

export interface ChallengeProgress extends Challenge {
  progress: number;
  done: boolean;
  claimed: boolean;
}

export class ChallengeError extends Error {}

export class Challenges {
  constructor(private store: ChallengeStore, private ledger: Ledger, private now: () => number) {}

  private key(week: string, id: string): string {
    return `challenge:${week.slice(0, 10)}:${id}`;
  }

  list(accountId: string): { weekStart: string; challenges: ChallengeProgress[] } {
    const week = weekStart(this.now());
    const counts = this.store.weekCounts(accountId, week);
    return {
      weekStart: week,
      challenges: CHALLENGES.map((c) => {
        const progress = Math.min(c.goal, counts[c.metric]);
        return { ...c, progress, done: progress >= c.goal, claimed: this.ledger.hasEntry(accountId, this.key(week, c.id)) };
      }),
    };
  }

  /** Paga o prêmio de um desafio cumprido nesta semana. Repetir não paga de novo. */
  claim(accountId: string, id: string): ChallengeProgress {
    const week = weekStart(this.now());
    const challenge = this.list(accountId).challenges.find((c) => c.id === id);
    if (!challenge) throw new ChallengeError('Desafio desconhecido.');
    if (!challenge.done) throw new ChallengeError('Esse desafio ainda não foi cumprido.');
    this.ledger.credit(accountId, this.key(week, id), 'challenge', challenge.reward, `desafio ${id}`);
    return { ...challenge, claimed: true };
  }
}
