/**
 * Partidas que o servidor viu terminar: base das estatísticas do perfil e da auditoria
 * (INTEGRITY: guardar semente e jogadas permite refazer a partida inteira).
 */

import type { TableMode } from '../online/protocol';

export type SeatResult = 'won' | 'lost' | 'abandoned';

export interface SeatRecord {
  seatId: string;
  /** Conta de quem sentou; null para quem jogou sem conta. */
  accountId: string | null;
  name: string;
  result: SeatResult;
  /** Colocação final (1 = primeiro). Assento abandonado fica em último. */
  place: number;
}

export interface MatchRecord {
  id: string;
  gameId: string;
  mode: TableMode;
  /** Sala da mesa paga; null na mesa com amigos. */
  roomId: string | null;
  seed: string;
  startedAt: string;
  endedAt: string;
  seats: SeatRecord[];
  /**
   * Lugares que venceram a partida (a dupla inteira), inclusive quem abandonou.
   * O prêmio da mesa paga se divide entre eles; a parte de quem abandonou não é paga.
   */
  winners?: string[];
  /** Ações aceitas, na ordem (inclui as automáticas por tempo). */
  actions: unknown[];
}

export interface PlayerStats {
  played: number;
  won: number;
  abandoned: number;
}

export interface RecordStore {
  saveMatch(record: MatchRecord): void;
  stats(accountId: string): PlayerStats;
}

/** Partida na lista "últimas partidas" do perfil. */
export interface MatchSummary {
  id: string;
  gameId: string;
  mode: TableMode;
  roomId: string | null;
  endedAt: string;
  seats: { seatId: string; name: string; result: SeatResult; place: number; mine: boolean }[];
}

/** Partidas para rever. */
export interface MatchHistoryStore {
  matchesOf(accountId: string, limit: number): MatchSummary[];
  match(id: string): MatchRecord | null;
}
