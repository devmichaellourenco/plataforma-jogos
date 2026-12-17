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
  it('com vários jogos, o aviso diz o jogo e leva a ele', async () => {
    notifier.subscribe('bia', target(2));
    expect(await notifier.someoneWaiting('balcao', 6, 'ana', { id: 'poker', title: 'Poker' })).toBe(1);
    expect(sent[0]!.message).toMatchObject({ body: 'Alguém espera no Poker, em Balcão, entrada de 100 fichas. Toque para sentar.', url: '/?jogo=poker&sala=balcao&jogadores=6' });
  });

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
    expect(store.pushAccounts()).toEqual([]);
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
