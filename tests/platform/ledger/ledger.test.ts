import { describe, expect, it } from 'vitest';
import { Ledger } from '../../../src/platform/ledger/ledger';
import { STARTER_BALANCE, prizeFor } from '../../../src/platform/wallet';
import { SqliteStore } from '../../../server/store';

function setup(accounts = ['ana', 'bia', 'caio']) {
  const store = new SqliteStore(':memory:');
  for (const id of accounts) store.createAccount({ id, email: `${id}@x.com`, nickname: id, avatar: '', createdAt: '2026-12-15' });
  const ledger = new Ledger(store, () => Date.parse('2026-12-15T12:00:00Z'));
  for (const id of accounts) ledger.grantStarter(id);
  return { store, ledger };
}

describe('extrato no servidor', () => {
  it('boas-vindas só uma vez', () => {
    const { ledger } = setup(['ana']);
    ledger.grantStarter('ana');
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE);
    expect(ledger.transactions('ana')).toHaveLength(1);
  });

  it('mesa de fichas: cobra todos, paga o prêmio ao vencedor e o extrato fecha a conta', () => {
    const { ledger, store } = setup();
    expect(ledger.chargeTable('m1', 'mesa-do-canto', ['ana', 'bia', 'caio'])).toEqual({ ok: true });
    expect(ledger.balance('bia')).toBe(STARTER_BALANCE - 1000);
    expect(store.openTables()).toHaveLength(1);
    ledger.settleTable('m1', ['ana']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE - 1000 + prizeFor(1000, 3));
    expect(store.openTables()).toHaveLength(0);
    const [prize, fee] = ledger.transactions('ana');
    expect(prize).toMatchObject({ kind: 'prize', amount: prizeFor(1000, 3), balanceAfter: STARTER_BALANCE - 1000 + prizeFor(1000, 3) });
    expect(fee).toMatchObject({ kind: 'entry_fee', amount: -1000 });
  });

  it('repetir cobrança ou prêmio não mexe duas vezes no saldo', () => {
    const { ledger } = setup();
    ledger.chargeTable('m1', 'balcao', ['ana', 'bia']);
    ledger.chargeTable('m1', 'balcao', ['ana', 'bia']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE - 100);
    ledger.settleTable('m1', ['ana']);
    ledger.settleTable('m1', ['ana']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE - 100 + prizeFor(100, 2));
  });

  it('se alguém não tem saldo, ninguém paga e a resposta diz quem faltou', () => {
    const { ledger } = setup();
    ledger.chargeTable('m1', 'salao-do-fundo', ['caio', 'bia']);
    ledger.settleTable('m1', ['bia']);
    ledger.chargeTable('m2', 'salao-do-fundo', ['caio', 'ana']);
    ledger.settleTable('m2', ['ana']);
    expect(ledger.balance('caio')).toBe(0);
    expect(ledger.chargeTable('m3', 'balcao', ['ana', 'caio', 'bia'])).toEqual({ ok: false, broke: ['caio'] });
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE - 5000 + prizeFor(5000, 2));
  });

  it('assento abandonado que vence: ninguém recebe', () => {
    const { ledger } = setup(['ana', 'bia']);
    ledger.chargeTable('m1', 'balcao', ['ana', 'bia']);
    ledger.settleTable('m1', [], 1);
    expect(ledger.balance('ana') + ledger.balance('bia')).toBe(2 * STARTER_BALANCE - 200);
  });

  it('mesa que ficou aberta (servidor reiniciou) devolve a entrada uma vez', () => {
    const { ledger } = setup(['ana', 'bia']);
    ledger.chargeTable('m1', 'mesa-do-canto', ['ana', 'bia']);
    expect(ledger.refundOpenTables()).toBe(1);
    expect(ledger.refundOpenTables()).toBe(0);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE);
    expect(ledger.transactions('ana')[0]).toMatchObject({ kind: 'refund', amount: 1000 });
    // Mesa devolvida não paga prêmio depois.
    ledger.settleTable('m1', ['ana']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE);
  });

  it('o extrato não se edita nem se apaga', () => {
    const { store } = setup(['ana']);
    const db = (store as unknown as { db: { exec: (sql: string) => void } }).db;
    expect(() => db.exec("UPDATE ledger SET amount = 999999")).toThrow(/não se edita/);
    expect(() => db.exec('DELETE FROM ledger')).toThrow(/não se apaga/);
  });
});

describe('extrato em duplas', () => {
  it('a dupla vencedora divide a entrada dos quatro, e a soma dos saldos não muda', () => {
    const { ledger } = setup(['ana', 'bia', 'caio', 'duda']);
    ledger.chargeTable('m1', 'balcao', ['ana', 'bia', 'caio', 'duda']);
    ledger.settleTable('m1', ['ana', 'caio']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE + 100);
    expect(ledger.balance('caio')).toBe(STARTER_BALANCE + 100);
    expect(ledger.balance('bia')).toBe(STARTER_BALANCE - 100);
    const total = ['ana', 'bia', 'caio', 'duda'].reduce((n, id) => n + ledger.balance(id), 0);
    expect(total).toBe(4 * STARTER_BALANCE);
    ledger.settleTable('m1', ['ana', 'caio']);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE + 100);
  });

  it('parceiro que abandonou não recebe, e a parte dele não vai para o outro', () => {
    const { ledger } = setup(['ana', 'bia', 'caio', 'duda']);
    ledger.chargeTable('m1', 'mesa-do-canto', ['ana', 'bia', 'caio', 'duda']);
    ledger.settleTable('m1', ['ana'], 2);
    expect(ledger.balance('ana')).toBe(STARTER_BALANCE + 1000);
    expect(ledger.balance('caio')).toBe(STARTER_BALANCE - 1000);
    expect(ledger.transactions('ana')[0]).toMatchObject({ kind: 'prize', amount: 2000 });
  });
});
