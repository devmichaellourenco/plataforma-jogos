import { beforeEach, describe, expect, it } from 'vitest';
import { NOTICE, Notifier, NotifyError, type PushMessage, type PushTarget } from '../../../src/platform/notify/notify';
import { SqliteStore } from '../../../server/store';

const target = (n: number, host = 'fcm.googleapis.com'): PushTarget => ({ endpoint: `https://${host}/send/${n}`, p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) });

let store: SqliteStore;
let now: number;
let sent: { endpoint: string; message: PushMessage }[];
let gone: Set<string>;
let skip: Set<string>;
let notifier: Notifier;

beforeEach(() => {
  store = new SqliteStore(':memory:');
  for (const id of ['ana', 'bia', 'caio']) store.createAccount({ id, email: `${id}@x.com`, nickname: id, avatar: '', createdAt: '' });
  now = Date.parse('2026-12-15T12:00:00Z');
  sent = [];
  gone = new Set();
  skip = new Set();
  notifier = new Notifier({
    store, now: () => now, title: 'Pé de Mesa', skip: (id) => skip.has(id),
    send: async (t, message) => {
      if (gone.has(t.endpoint)) return 'gone';
      sent.push({ endpoint: t.endpoint, message });
      return 'sent';
    },
  });
});

describe('aviso de fila', () => {
  it('avisa quem pediu, menos quem entrou na fila, sem dizer quem espera', async () => {
    notifier.subscribe('ana', target(1));
    notifier.subscribe('bia', target(2));
    expect(await notifier.someoneWaiting('mesa-do-canto', 4, 'ana')).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.endpoint).toBe(target(2).endpoint);
    expect(sent[0]!.message).toEqual({
      title: 'Pé de Mesa: tem gente procurando mesa', body: 'Alguém espera em Mesa do canto, entrada de 1000 fichas. Toque para sentar.',
      url: '/?sala=mesa-do-canto&jogadores=4', tag: 'fila',
    });
    expect(JSON.stringify(sent[0]!.message)).not.toMatch(/ana/i);
  });

  it('diz o jogo da fila e leva direto a ele', async () => {
    notifier.subscribe('bia', target(2));
    await notifier.someoneWaiting('balcao', 3, 'ana', { id: 'poker', title: 'Poker' });
    expect(sent[0]!.message.body).toBe('Alguém espera no Poker, Balcão, entrada de 100 fichas. Toque para sentar.');
    expect(sent[0]!.message.url).toBe('/?jogo=poker&sala=balcao&jogadores=3');
  });

  it('no máximo um aviso por conta a cada 30 minutos', async () => {
    notifier.subscribe('bia', target(2));
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(1);
    now += NOTICE.gapMs - 1000;
    expect(await notifier.someoneWaiting('balcao', 2, 'caio')).toBe(0);
    now += 1000;
    expect(await notifier.someoneWaiting('balcao', 2, 'caio')).toBe(1);
  });

  it('não avisa quem está em pausa, na fila ou jogando', async () => {
    notifier.subscribe('bia', target(2));
    skip.add('bia');
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(0);
    // Quem foi pulado não gasta o intervalo: é avisado na próxima.
    skip.clear();
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(1);
  });

  it('inscrição cancelada pelo navegador é apagada', async () => {
    notifier.subscribe('bia', target(2));
    gone.add(target(2).endpoint);
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(0);
    expect(store.pushTargets('bia')).toEqual([]);
    expect(store.pushAccounts('fila')).toEqual([]);
  });

  it('só aceita endereço https dos serviços de aviso dos navegadores', () => {
    for (const ok of ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-by3p.notify.windows.com']) {
      notifier.subscribe('ana', target(1, ok));
    }
    for (const bad of ['http://fcm.googleapis.com/x', 'https://exemplo.com/x', 'https://fcm.googleapis.com.exemplo.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8443/x', 'nada']) {
      expect(() => notifier.subscribe('ana', { ...target(1), endpoint: bad })).toThrow(NotifyError);
    }
    expect(() => notifier.subscribe('ana', { ...target(1), auth: 'curta' })).toThrow(NotifyError);
  });

  it('até 5 aparelhos por conta; o mesmo aparelho muda de conta sem duplicar', () => {
    for (let i = 0; i < NOTICE.maxDevices; i++) notifier.subscribe('ana', target(i));
    expect(() => notifier.subscribe('ana', target(99))).toThrow(/5 aparelhos/);
    notifier.subscribe('ana', target(0));
    notifier.subscribe('bia', target(0));
    expect(notifier.isOn('ana', target(0).endpoint)).toBe(false);
    expect(notifier.isOn('bia', target(0).endpoint)).toBe(true);
  });

  it('só o dono desliga o próprio aviso', () => {
    notifier.subscribe('ana', target(1));
    notifier.unsubscribe('bia', target(1).endpoint);
    expect(notifier.isOn('ana', target(1).endpoint)).toBe(true);
    notifier.unsubscribe('ana', target(1).endpoint);
    expect(notifier.isOn('ana', target(1).endpoint)).toBe(false);
  });
});

describe('tipos de aviso', () => {
  it('fila e roça ficam separados: ligar a roça não entra na fila', async () => {
    notifier.subscribe('bia', target(2), 'roca');
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(0);
    expect(notifier.isOn('bia', target(2).endpoint, 'roca')).toBe(true);
    expect(notifier.isOn('bia', target(2).endpoint)).toBe(false);
    notifier.subscribe('bia', target(2));
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(1);
    // Desligar a fila mantém a roça; o aparelho só sai da lista sem nenhum tipo.
    expect(notifier.unsubscribe('bia', target(2).endpoint)).toBe(1);
    expect(notifier.isOn('bia', target(2).endpoint, 'roca')).toBe(true);
    expect(notifier.unsubscribe('bia', target(2).endpoint, 'roca')).toBe(0);
    expect(store.pushTargets('bia')).toEqual([]);
  });

  it('aviso de um tipo para uma conta, no máximo um por intervalo e com intervalo próprio', async () => {
    notifier.subscribe('bia', target(2), 'roca');
    notifier.subscribe('bia', target(3));
    const msg = { title: 'Sertão Fértil', body: 'Sua roça espera: 1 canteiro para colher.', url: '/?jogo=sertao' };
    expect(await notifier.notify('bia', 'roca', msg, 60_000)).toBe(true);
    expect(sent).toEqual([{ endpoint: target(2).endpoint, message: { ...msg, tag: 'roca' } }]);
    now += 59_000;
    expect(await notifier.notify('bia', 'roca', msg, 60_000)).toBe(false);
    // O intervalo da roça não gasta o da fila.
    expect(await notifier.someoneWaiting('balcao', 2, 'ana')).toBe(1);
    now += 1000;
    expect(await notifier.notify('bia', 'roca', msg, 60_000)).toBe(true);
  });

  it('tipo de aviso estranho é recusado', () => {
    expect(() => notifier.subscribe('ana', target(1), 'Roça!')).toThrow(NotifyError);
  });

  it('banco antigo: as inscrições que já existem continuam sendo da fila', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { DatabaseSync } = await import('node:sqlite');
    const dir = mkdtempSync(join(tmpdir(), 'pedemesa-'));
    try {
      const file = join(dir, 'antigo.db');
      const old = new DatabaseSync(file);
      old.exec(`CREATE TABLE accounts (id TEXT PRIMARY KEY, email TEXT, nickname TEXT, created_at TEXT);
        INSERT INTO accounts (id, email, nickname, created_at) VALUES ('ana', 'ana@x.com', 'ana', '');
        CREATE TABLE push_targets (endpoint TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts (id), p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL);
        INSERT INTO push_targets VALUES ('${target(1).endpoint}', 'ana', '${target(1).p256dh}', '${target(1).auth}', 1);`);
      old.close();
      const migrated = new SqliteStore(file);
      expect(migrated.pushAccounts('fila')).toEqual(['ana']);
      expect(migrated.pushAccounts('roca')).toEqual([]);
      expect(migrated.pushTarget(target(1).endpoint)).toEqual({ accountId: 'ana', topics: ['fila'] });
      migrated.close();
      // Abrir de novo não muda nada.
      const again = new SqliteStore(file);
      expect(again.pushTargets('ana', 'fila')).toHaveLength(1);
      again.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
