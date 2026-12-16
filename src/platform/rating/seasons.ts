/**
 * Temporadas do ranking: uma por mês, no horário de Brasília. Na virada, a colocação de cada
 * um é guardada, os três primeiros recebem fichas e os pontos de todos voltam metade do caminho até
 * o ponto de partida, para a temporada nova começar disputada.
 */
import type { Ledger } from '../ledger/ledger';
import { RATING, type RatingRow } from './elo';

export const SEASON = {
  /** Prêmio em fichas do 1º, 2º e 3º. */
  prizes: [1000, 600, 300],
  /** Mesas na temporada para concorrer ao prêmio. */
  minGames: 5,
  /** Quanto da distância até o ponto de partida os pontos percorrem na virada. */
  pull: 0.5,
} as const;

/** Brasília não tem horário de verão: sempre 3 horas atrás do horário universal. */
const BRASILIA_MS = 3 * 60 * 60_000;
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Temporada de um instante: 'AAAA-MM' de Brasília. */
export function seasonOf(at: number): string {
  return new Date(at - BRASILIA_MS).toISOString().slice(0, 7);
}

/** "dezembro de 2026". */
export function seasonName(season: string): string {
  const [year, month] = season.split('-');
  return `${MONTHS[Number(month) - 1]} de ${year}`;
}

/** Instante em que a temporada termina (meia-noite de Brasília do dia 1º seguinte). */
export function seasonEnd(season: string): number {
  const [year, month] = season.split('-').map(Number) as [number, number];
  return Date.UTC(year, month, 1) + BRASILIA_MS;
}

/** Pontos depois da virada. */
export function pulled(rating: number): number {
  return Math.round(RATING.start + (rating - RATING.start) * (1 - SEASON.pull));
}

/** Como uma conta terminou uma temporada. */
export interface SeasonResult {
  season: string;
  accountId: string;
  /** Colocação entre quem concorria ao prêmio; 0 para quem jogou menos que o mínimo. */
  place: number;
  rating: number;
  games: number;
}

export interface SeasonStore {
  transaction<T>(fn: () => T): T;
  /** Temporada aberta; null no banco novo. */
  currentSeason(): string | null;
  setCurrentSeason(season: string): void;
  /** Todas as contas com pontos, das melhores para as piores (inclui quem não jogou na temporada). */
  allRatings(): RatingRow[];
  setRating(accountId: string, rating: number, games: number): void;
  saveSeasonResult(result: SeasonResult): void;
  seasonResults(accountId: string): SeasonResult[];
}

export interface SeasonInfo {
  id: string;
  name: string;
  endsAt: number;
  prizes: readonly number[];
  minGames: number;
}

export class Seasons {
  constructor(private store: SeasonStore, private ledger: Pick<Ledger, 'credit'>, private now: () => number) {}

  current(): SeasonInfo {
    const id = seasonOf(this.now());
    return { id, name: seasonName(id), endsAt: seasonEnd(id), prizes: SEASON.prizes, minGames: SEASON.minGames };
  }

  results(accountId: string): SeasonResult[] {
    return this.store.seasonResults(accountId);
  }

  /**
   * Fecha a temporada que passou, se o mês virou. Pode ser chamado a qualquer hora e quantas vezes
   * for: só a primeira chamada depois da virada faz algo. Devolve a temporada fechada, ou null.
   */
  rollover(): string | null {
    const { store } = this;
    const season = seasonOf(this.now());
    return store.transaction(() => {
      const open = store.currentSeason();
      if (open === season) return null;
      store.setCurrentSeason(season);
      // Banco novo: a primeira temporada começa agora, sem nada a fechar.
      if (open === null) return null;
      const all = store.allRatings();
      // Concorrem ao prêmio os que jogaram o mínimo. Mesmos pontos: mais mesas, depois conta mais antiga (ordem do banco).
      const ranked = all.filter((r) => r.games >= SEASON.minGames);
      ranked.forEach((r, i) => {
        const prize = SEASON.prizes[i];
        if (prize) this.ledger.credit(r.accountId, `season:${open}`, 'season', prize, `temporada ${open}, ${i + 1}º lugar`);
      });
      for (const r of all) {
        if (r.games > 0) {
          const place = ranked.indexOf(r) + 1;
          store.saveSeasonResult({ season: open, accountId: r.accountId, place, rating: r.rating, games: r.games });
        }
        store.setRating(r.accountId, pulled(r.rating), 0);
      }
      return open;
    });
  }
}
