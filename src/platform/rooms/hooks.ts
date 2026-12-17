/**
 * Liga as mesas online ao extrato, ao histórico, ao ranking e aos limites de jogo responsável:
 * a mesa paga cobra ao formar e paga ao terminar; toda partida terminada vira registro;
 * a mesa de fichas mexe no ranking; pausa e autoexclusão barram a fila.
 */
import type { LimitsService } from '../accounts/limits';
import type { Ledger } from '../ledger/ledger';
import type { Ratings } from '../rating/elo';
import type { RecordStore } from '../records/records';
import type { RoomHooks } from './rooms';

export interface TableHookDeps {
  ledger: Ledger;
  records: RecordStore;
  ratings?: Ratings;
  limits?: LimitsService;
  /** Fecha a temporada se o mês virou, antes de mexer nos pontos. */
  seasons?: { rollover(): unknown };
  /** Avisa quem pediu que há gente na fila. */
  waiting?: RoomHooks['waiting'];
  /** Perfil mostrado à mesa. */
  profile?: RoomHooks['profile'];
}

export function tableHooks({ ledger, records, ratings, limits, seasons, waiting, profile }: TableHookDeps): RoomHooks {
  return {
    waiting,
    profile,
    charge: (matchId, roomId, accountIds) => ledger.chargeTable(matchId, roomId, accountIds),
    admit: (accountId) => limits?.blocked(accountId) ?? null,
    finished: (record) => {
      records.saveMatch(record);
      if (record.mode !== 'ranked') return;
      // Assento abandonado que vence tem resultado 'abandoned': a parte dele não é paga.
      const paid = record.seats.filter((s) => s.result === 'won' && s.accountId).map((s) => s.accountId!);
      ledger.settleTable(record.id, paid, record.winners?.length ?? paid.length);
      seasons?.rollover();
      ratings?.applyTable(record.seats.filter((s) => s.accountId).map((s) => ({ accountId: s.accountId!, place: s.place })));
    },
  };
}
