/**
 * Extrato no servidor: a fonte da verdade do saldo de cada conta.
 * Cada movimento é uma linha que nunca é apagada nem editada, com chave única por conta
 * (repetir o mesmo movimento não cobra nem paga de novo). O saldo é a soma das linhas.
 * Não conhece banco: grava pela porta `LedgerStore`.
 */
import { STARTER_BALANCE, findRoom, prizeFor, type Coins, type Transaction, type TransactionKind } from '../wallet';

export interface LedgerEntry {
  accountId: string;
  /** Chave única do movimento dentro da conta (ex.: `fee:<partida>`). */
  key: string;
  kind: TransactionKind;
  /** Positivo entra, negativo sai. */
  amount: Coins;
  /** Partida ou compra a que o movimento se refere. */
  reference: string;
  createdAt: string;
}

/** Mesa paga que cobrou a entrada e ainda não terminou. */
export interface OpenTable {
  matchId: string;
  roomId: string;
  accountIds: string[];
}

export interface LedgerStore {
  transaction<T>(fn: () => T): T;
  /** Grava o movimento. Devolve false (sem gravar) se a chave já existe nesta conta. */
  insertEntry(entry: LedgerEntry): boolean;
  hasEntry(accountId: string, key: string): boolean;
  balance(accountId: string): Coins;
  /** Extrato, mais recente primeiro, com o saldo depois de cada linha. */
  transactions(accountId: string, limit: number): Transaction[];
  openTable(table: OpenTable): void;
  closeTable(matchId: string): void;
  openTables(): OpenTable[];
}

export type ChargeResult = { ok: true } | { ok: false; broke: string[] };

export class Ledger {
  constructor(private store: LedgerStore, private now: () => number) {}

  private stamp(): string {
    return new Date(this.now()).toISOString();
  }

  balance(accountId: string): Coins {
    return this.store.balance(accountId);
  }

  transactions(accountId: string, limit = 100): Transaction[] {
    return this.store.transactions(accountId, limit);
  }

  hasEntry(accountId: string, key: string): boolean {
    return this.store.hasEntry(accountId, key);
  }

  /** Crédito com chave única (ex.: desafio da semana, E22). Repetir não paga de novo. */
  credit(accountId: string, key: string, kind: TransactionKind, amount: Coins, reference: string): boolean {
    return this.store.insertEntry({ accountId, key, kind, amount, reference, createdAt: this.stamp() });
  }

  /** Boas-vindas: uma vez por conta. */
  grantStarter(accountId: string): void {
    this.store.insertEntry({
      accountId, key: 'starter', kind: 'starter', amount: STARTER_BALANCE, reference: 'boas-vindas', createdAt: this.stamp(),
    });
  }

  /**
   * Mesa paga formada: cobra a entrada de todos de uma vez. Se alguém não tiver
   * fichas para a sala, ninguém paga e a resposta diz quem faltou.
   */
  chargeTable(matchId: string, roomId: string, accountIds: string[]): ChargeResult {
    const room = findRoom(roomId);
    if (!room) throw new Error(`Sala desconhecida: ${roomId}`);
    return this.store.transaction(() => {
      const fresh = accountIds.filter((id) => !this.store.hasEntry(id, `fee:${matchId}`));
      const broke = fresh.filter((id) => this.store.balance(id) < room.entryFee);
      if (broke.length > 0) return { ok: false, broke };
      const createdAt = this.stamp();
      for (const accountId of fresh) {
        this.store.insertEntry({ accountId, key: `fee:${matchId}`, kind: 'entry_fee', amount: -room.entryFee, reference: matchId, createdAt });
      }
      this.store.openTable({ matchId, roomId, accountIds });
      return { ok: true };
    });
  }

  /**
   * Fim da mesa paga: quem venceu recebe o prêmio e a mesa fecha.
   * Em duplas, o prêmio (a entrada de todos) se divide em `shares` partes iguais, uma por
   * vencedor. A parte de um vencedor que abandonou não é paga a ninguém (E16), por isso ele
   * não vem em `winners` mas conta em `shares`. Sobra da divisão fica com o primeiro da lista.
   * Repetir não paga de novo.
   */
  settleTable(matchId: string, winners: string[], shares = winners.length): void {
    this.store.transaction(() => {
      const table = this.store.openTables().find((t) => t.matchId === matchId);
      if (!table) return;
      const room = findRoom(table.roomId)!;
      const paid = [...new Set(winners)].filter((id) => table.accountIds.includes(id));
      const parts = Math.max(shares, paid.length, 1);
      const pot = prizeFor(room.entryFee, table.accountIds.length);
      const share = Math.floor(pot / parts);
      const createdAt = this.stamp();
      paid.forEach((accountId, i) => {
        // A sobra só existe se a divisão não for exata, e só o primeiro a recebe.
        const extra = i === 0 && paid.length === parts ? pot - share * parts : 0;
        this.store.insertEntry({ accountId, key: `prize:${matchId}`, kind: 'prize', amount: share + extra, reference: matchId, createdAt });
      });
      this.store.closeTable(matchId);
    });
  }

  /** Mesa que não vai terminar (servidor reiniciou no meio): a entrada volta a todos. */
  refundTable(matchId: string): void {
    this.store.transaction(() => {
      const table = this.store.openTables().find((t) => t.matchId === matchId);
      if (!table) return;
      const room = findRoom(table.roomId)!;
      const createdAt = this.stamp();
      for (const accountId of table.accountIds) {
        if (!this.store.hasEntry(accountId, `fee:${matchId}`)) continue;
        this.store.insertEntry({ accountId, key: `refund:${matchId}`, kind: 'refund', amount: room.entryFee, reference: matchId, createdAt });
      }
      this.store.closeTable(matchId);
    });
  }

  /** Ao ligar o servidor: devolve a entrada das mesas que ficaram abertas. Devolve quantas eram. */
  refundOpenTables(): number {
    const open = this.store.openTables();
    for (const table of open) this.refundTable(table.matchId);
    return open.length;
  }
}
