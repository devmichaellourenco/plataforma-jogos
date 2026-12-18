import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { trucoPaulista as game } from '../../src/games/truco/module';
import { LimitsService } from '../../src/platform/accounts/limits';
import { PrivacyService } from '../../src/platform/accounts/privacy';
import { AccountService } from '../../src/platform/accounts/service';
import { Challenges } from '../../src/platform/challenges/challenges';
import { Ledger } from '../../src/platform/ledger/ledger';
import { Profiles } from '../../src/platform/accounts/profile';
import { Notifier, type PushMessage } from '../../src/platform/notify/notify';
import { Ratings } from '../../src/platform/rating/elo';
import { Seasons } from '../../src/platform/rating/seasons';
import { replayViews } from '../../src/platform/records/replay';
import { STARTER_BALANCE } from '../../src/platform/wallet';
import { SESSION_COOKIE, createApi } from '../../server/api';
import { SqliteStore } from '../../server/store';

const SITE = 'https://pedemesa.exemplo';
let server: Server;
let base: string;
let codes: string[];
let notices: string[];
let store: SqliteStore;
let queueCounts: Record<string, number>;
let pushed: PushMessage[];
let notifier: Notifier;
let busy: Set<string>;
let n = 0;
let now = Date.parse('2026-12-15T12:00:00Z');

beforeEach(async () => {
  codes = [];
  notices = [];
  queueCounts = {};
  pushed = [];
  busy = new Set();
  store = new SqliteStore(':memory:');
  const ledger = new Ledger(store, () => Date.now());
  const accounts = new AccountService({
    store,
    now: () => now,
    randomCode: () => String(100000 + n++),
    randomToken: () => `tok${n++}x`,
    randomId: () => `acc${n++}`,
    hash: (t) => createHash('sha256').update(t).digest('hex'),
    sendCode: async (email, code) => { if (email.startsWith('falha@')) throw new Error('Falha ao mandar e-mail: 403'); codes.push(code); },
    sendNotice: async (email, notice) => { notices.push(`${email}: ${notice.device}`); },
    onAccountCreated: (a) => ledger.grantStarter(a.id),
    avatars: ['rei-copas', 'dama-paus'],
  });
  notifier = new Notifier({ store, now: () => now, title: 'Pé de Mesa', send: async (_t, m) => { pushed.push(m); return 'sent'; } });
  const privacy = new PrivacyService({
    store, now: () => now, busy: (id) => busy.has(id),
    collect: (id, at) => ({
      geradoEm: new Date(at).toISOString(),
      conta: { id, email: store.findAccount(id)!.email, apelido: store.findAccount(id)!.nickname, avatar: '', criadaEm: '' },
      aparelhos: [], entradas: store.loginEvents(id).map((e) => ({ enderecoDeInternet: e.ip, em: '' })),
      extrato: ledger.transactions(id, 1000), partidas: [], pontos: null, temporadas: [], limites: null, avisosDeFila: { aparelhos: 0 },
    }),
  });
  const api = createApi({
    privacy,
    accounts, ledger, records: store, origins: [SITE], secureCookie: true,
    ratings: new Ratings(store), challenges: new Challenges(store, ledger, () => now), limits: new LimitsService(store, () => now),
    history: store, admin: store, adminEmails: ['chefe@x.com'], queueCounts: () => queueCounts,
    replay: (record, seatId) => replayViews(game, record, seatId), now: () => now,
    seasons: new Seasons(store, ledger, () => now), notifier, pushKey: 'chave-publica',
    profiles: new Profiles({ findAccount: (id) => store.findAccount(id), records: store, ratings: store, seasonResults: (id) => store.seasonResults(id) }),
  });
  server = createServer((req, res) => {
    void api(req, res).then((handled) => { if (!handled) res.writeHead(404).end(); });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => new Promise<void>((ok) => server.close(() => ok())));

function call(path: string, init: { method?: string; body?: unknown; cookie?: string; origin?: string | null; type?: string } = {}) {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['content-type'] = init.type ?? 'application/json';
  if (init.cookie) headers.cookie = init.cookie;
  if (init.origin !== null) headers.origin = init.origin ?? SITE;
  return fetch(base + path, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}

async function login(email = 'ana@x.com'): Promise<string> {
  expect((await call('/api/auth/code', { method: 'POST', body: { email } })).status).toBe(204);
  const res = await call('/api/auth/verify', { method: 'POST', body: { email, code: codes.at(-1) } });
  expect(res.status).toBe(200);
  const setCookie = res.headers.get('set-cookie')!;
  expect(setCookie).toMatch(/HttpOnly/);
  expect(setCookie).toMatch(/Secure/);
  expect(setCookie).toMatch(/SameSite=Lax/);
  return setCookie.split(';')[0]!;
}

describe('API da conta', () => {
  it('entra por código e devolve perfil, saldo e estatísticas', async () => {
    const cookie = await login();
    expect(cookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    const me = await (await call('/api/me', { cookie })).json();
    expect(me.account).toMatchObject({ email: 'ana@x.com', nickname: 'ana' });
    expect(me.balance).toBe(STARTER_BALANCE);
    expect(me.stats).toEqual({ played: 0, won: 0, abandoned: 0 });
    const { transactions } = await (await call('/api/me/transactions', { cookie })).json();
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({ kind: 'starter', amount: STARTER_BALANCE });
  });

  it('sem sessão, o perfil responde vazio e o resto responde 401', async () => {
    expect((await call('/api/me')).status).toBe(204);
    expect((await call('/api/me', { cookie: `${SESSION_COOKIE}=inventado` })).status).toBe(204);
    expect((await call('/api/me/transactions')).status).toBe(401);
    expect((await call('/api/me', { method: 'PATCH', body: { nickname: 'Fulano' } })).status).toBe(401);
  });

  it('código errado responde 400 com a mensagem', async () => {
    await call('/api/auth/code', { method: 'POST', body: { email: 'ana@x.com' } });
    const res = await call('/api/auth/verify', { method: 'POST', body: { email: 'ana@x.com', code: '000000' } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Código errado/);
  });

  it('e-mail que não sai responde 503 com mensagem clara, não "Erro no servidor."', async () => {
    const res = await call('/api/auth/code', { method: 'POST', body: { email: 'falha@x.com' } });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('Não consegui mandar o código para este e-mail agora. Tente de novo em alguns minutos.');
  });

  it('pedir código de novo cedo demais responde 429', async () => {
    await call('/api/auth/code', { method: 'POST', body: { email: 'ana@x.com' } });
    const res = await call('/api/auth/code', { method: 'POST', body: { email: 'ana@x.com' } });
    expect(res.status).toBe(429);
    expect((await res.json()).retryInMs).toBeGreaterThan(0);
  });

  it('troca o apelido', async () => {
    const cookie = await login();
    const res = await call('/api/me', { method: 'PATCH', cookie, body: { nickname: 'Tia Mil' } });
    expect((await res.json()).account.nickname).toBe('Tia Mil');
    expect((await call('/api/me', { method: 'PATCH', cookie, body: { nickname: '?' } })).status).toBe(400);
  });

  it('sair apaga o cookie e encerra a sessão', async () => {
    const cookie = await login();
    const res = await call('/api/auth/logout', { method: 'POST', cookie });
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect((await call('/api/me', { cookie })).status).toBe(204);
  });

  it('sair de todos encerra as outras sessões', async () => {
    const phone = await login();
    now += 61_000;
    const laptop = await login();
    expect(laptop).not.toBe(phone);
    expect((await call('/api/auth/logout-all', { method: 'POST', cookie: laptop })).status).toBe(204);
    expect((await call('/api/me', { cookie: phone })).status).toBe(204);
  });

  it('pedido que muda algo vindo de outro site é recusado', async () => {
    expect((await call('/api/auth/code', { method: 'POST', body: { email: 'a@x.com' }, origin: 'https://golpe.exemplo' })).status).toBe(403);
    expect((await call('/api/auth/code', { method: 'POST', body: { email: 'a@x.com' }, origin: null })).status).toBe(403);
    expect(codes).toHaveLength(0);
  });

  it('só aceita JSON e corpo pequeno', async () => {
    expect((await call('/api/auth/code', { method: 'POST', body: { email: 'a@x.com' }, type: 'text/plain' })).status).toBe(415);
    expect((await call('/api/auth/code', { method: 'POST', body: { email: 'a'.repeat(5000) } })).status).toBe(413);
  });

  it('nenhum caminho da API move moedas', async () => {
    const cookie = await login();
    for (const path of ['/api/me/credit', '/api/wallet/prize', '/api/me/transactions']) {
      const res = await call(path, { method: 'POST', cookie, body: { amount: 1000000 } });
      expect(res.status).toBe(404);
    }
  });
});

describe('API de filas, ranking, desafios, partidas, aparelhos, limites e painel', () => {
  it('quantos esperam em cada sala e ranking não pedem conta', async () => {
    queueCounts = { 'balcao': 3 };
    expect(await (await call('/api/queues')).json()).toEqual({ waiting: { 'balcao': 3 } });
    expect(await (await call('/api/ranking')).json()).toMatchObject({ top: [], mine: null });
  });

  it('perfil traz os pontos de habilidade; ranking mostra apelido, nunca e-mail', async () => {
    const cookie = await login();
    const me = await (await call('/api/me', { cookie })).json();
    expect(me.rating).toEqual({ rating: 1000, games: 0, position: null });
    expect(me.admin).toBeUndefined();
    const ana = store.findAccountByEmail('ana@x.com')!;
    store.setRating(ana.id, 1050, 2);
    const ranking = await (await call('/api/ranking', { cookie })).json();
    expect(ranking.top).toEqual([{ nickname: 'ana', rating: 1050, games: 2, avatar: '', badges: [] }]);
    expect(ranking.mine.position).toBe(1);
  });

  it('desafio cumprido paga uma vez pelo "Receber"', async () => {
    const cookie = await login();
    const ana = store.findAccountByEmail('ana@x.com')!;
    store.saveMatch({
      id: 'm1', gameId: 'truco-paulista', mode: 'ranked', roomId: 'balcao', seed: 's', startedAt: '', endedAt: new Date(now).toISOString(), actions: [],
      seats: [{ seatId: 'p1', accountId: ana.id, name: 'ana', result: 'won', place: 1 }, { seatId: 'p2', accountId: null, name: 'x', result: 'lost', place: 2 }],
    });
    const list = await (await call('/api/me/challenges', { cookie })).json();
    expect(list.challenges.find((c: { id: string }) => c.id === 'vitoria-bonus').done).toBe(true);
    const claim = await call('/api/me/challenges/claim', { method: 'POST', cookie, body: { id: 'vitoria-bonus' } });
    expect((await claim.json()).balance).toBe(STARTER_BALANCE + 150);
    await call('/api/me/challenges/claim', { method: 'POST', cookie, body: { id: 'vitoria-bonus' } });
    expect((await (await call('/api/me', { cookie })).json()).balance).toBe(STARTER_BALANCE + 150);
    expect((await call('/api/me/challenges/claim', { method: 'POST', cookie, body: { id: 'mesas-bonus' } })).status).toBe(400);
  });

  it('rever a partida: só quem jogou, do próprio assento', async () => {
    const cookie = await login();
    now += 61_000;
    const other = await login('bia@x.com');
    const ana = store.findAccountByEmail('ana@x.com')!;
    store.saveMatch({
      id: 'm-rever', gameId: 'truco-paulista', mode: 'friends', roomId: null, seed: 'semente', startedAt: '', endedAt: new Date(now).toISOString(), actions: [],
      seats: [{ seatId: 'p1', accountId: ana.id, name: 'ana', result: 'lost', place: 2 }, { seatId: 'p2', accountId: null, name: 'Visita', result: 'won', place: 1 }],
    });
    const { matches } = await (await call('/api/me/matches', { cookie })).json();
    expect(matches).toHaveLength(1);
    expect(matches[0].seats[0]).toMatchObject({ mine: true });
    expect(JSON.stringify(matches)).not.toMatch(/accountId|seed/);
    const replay = await (await call('/api/me/matches/m-rever', { cookie })).json();
    expect(replay.seatId).toBe('p1');
    expect(replay.steps).toHaveLength(1);
    expect(JSON.stringify(replay)).not.toMatch(/semente/);
    expect((await call('/api/me/matches/m-rever', { cookie: other })).status).toBe(404);
  });

  it('lista e desconecta aparelhos; entrar de outro navegador avisa por e-mail', async () => {
    const phone = await login();
    now += 61_000;
    expect((await call('/api/auth/code', { method: 'POST', body: { email: 'ana@x.com' } })).status).toBe(204);
    const res = await fetch(`${base}/api/auth/verify`, {
      method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Macintosh) Firefox/130.0' },
      body: JSON.stringify({ email: 'ana@x.com', code: codes.at(-1) }),
    });
    const laptop = res.headers.get('set-cookie')!.split(';')[0]!;
    await new Promise((ok) => setTimeout(ok, 10));
    expect(notices).toEqual(['ana@x.com: Firefox no Mac']);
    const { devices } = await (await call('/api/me/sessions', { cookie: laptop })).json();
    expect(devices).toHaveLength(2);
    const old = devices.find((d: { current: boolean }) => !d.current);
    const after = await (await call('/api/me/sessions/revoke', { method: 'POST', cookie: laptop, body: { id: old.id } })).json();
    expect(after.devices).toHaveLength(1);
    expect((await call('/api/me', { cookie: phone })).status).toBe(204);
  });

  it('pausa', async () => {
    const cookie = await login();
    expect((await call('/api/me/pause', { method: 'POST', cookie, body: { kind: '1h' } })).status).toBe(400);
    const paused = await (await call('/api/me/pause', { method: 'POST', cookie, body: { kind: '24h' } })).json();
    expect(paused.pausedUntil).toBe(now + 24 * 60 * 60_000);
    expect((await (await call('/api/me/limits', { cookie })).json()).pausedUntil).toBe(paused.pausedUntil);
  });

  it('painel de suspeitas só para administradores; para os outros, nem existe', async () => {
    const cookie = await login();
    expect((await call('/api/admin/suspicions', { cookie })).status).toBe(404);
    expect((await call('/api/admin/suspicions')).status).toBe(401);
    now += 61_000;
    const chefe = await login('chefe@x.com');
    expect((await (await call('/api/me', { cookie: chefe })).json()).admin).toBe(true);
    const report = await (await call('/api/admin/suspicions', { cookie: chefe })).json();
    expect(report).toMatchObject({ pairs: [], abandons: [] });
    // As duas contas entraram deste mesmo endereço e navegador: o painel aponta.
    expect(report.devices[0].accounts.map((a: { email: string }) => a.email).sort()).toEqual(['ana@x.com', 'chefe@x.com']);
  });
});

describe('identidade, temporada e aviso de fila', () => {
  const target = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) };

  it('escolhe avatar só da lista do jogo; o perfil traz avatar e insígnias', async () => {
    const cookie = await login();
    const ok = await call('/api/me', { method: 'PATCH', cookie, body: { avatar: 'rei-copas' } });
    expect(ok.status).toBe(200);
    const me = await ok.json();
    expect(me.account.avatar).toBe('rei-copas');
    expect(me.account.nickname).toBe('ana');
    expect(me.badges).toEqual([]);
    expect(me.seasons).toEqual([]);
    expect((await call('/api/me', { method: 'PATCH', cookie, body: { avatar: '<svg>' } })).status).toBe(400);
    expect((await (await call('/api/me', { cookie })).json()).account.avatar).toBe('rei-copas');
  });

  it('o ranking mostra a temporada, avatar e insígnias, nunca o e-mail', async () => {
    const cookie = await login();
    const id = (await (await call('/api/me', { cookie })).json()).account.id;
    store.setRating(id, 1210, 3);
    const body = await (await call('/api/ranking')).json();
    expect(body.season).toMatchObject({ id: '2026-12', name: 'dezembro de 2026', prizes: [1000, 600, 300], minGames: 5 });
    expect(body.top).toEqual([{ nickname: 'ana', rating: 1210, games: 3, avatar: '', badges: ['mestre'] }]);
    expect(JSON.stringify(body)).not.toContain('@');
  });

  it('liga, confere e desliga o aviso; endereço fora dos serviços de aviso é recusado', async () => {
    expect(await (await call('/api/push/key')).json()).toEqual({ key: 'chave-publica' });
    expect((await call('/api/me/push', { method: 'POST', body: target })).status).toBe(401);
    const cookie = await login();
    expect((await call('/api/me/push', { method: 'POST', cookie, body: { ...target, endpoint: 'https://atacante.exemplo/x' } })).status).toBe(400);
    expect((await call('/api/me/push', { method: 'POST', cookie, body: target })).status).toBe(200);
    expect(await (await call('/api/me/push/status', { method: 'POST', cookie, body: { endpoint: target.endpoint } })).json()).toEqual({ on: true });
    expect(await notifier.someoneWaiting('balcao', 3, 'outra-conta')).toBe(1);
    expect(pushed[0]).toMatchObject({ url: '/?sala=balcao&jogadores=3' });
    expect((await call('/api/me/push', { method: 'DELETE', cookie, body: { endpoint: target.endpoint } })).status).toBe(200);
    expect(await (await call('/api/me/push/status', { method: 'POST', cookie, body: { endpoint: target.endpoint } })).json()).toEqual({ on: false });
  });

  it('cada tipo de aviso liga e desliga sozinho; tipo estranho é recusado', async () => {
    const cookie = await login();
    expect((await call('/api/me/push', { method: 'POST', cookie, body: { ...target, topic: 'roca' } })).status).toBe(200);
    expect((await call('/api/me/push', { method: 'POST', cookie, body: { ...target, topic: '../x' } })).status).toBe(400);
    const status = async (topic?: string) => (await (await call('/api/me/push/status', { method: 'POST', cookie, body: { endpoint: target.endpoint, topic } })).json()).on;
    expect(await status('roca')).toBe(true);
    expect(await status()).toBe(false);
    expect((await call('/api/me/push', { method: 'POST', cookie, body: target })).status).toBe(200);
    expect(await (await call('/api/me/push', { method: 'DELETE', cookie, body: { endpoint: target.endpoint, topic: 'roca' } })).json()).toEqual({ on: false, left: 1 });
    expect(await status()).toBe(true);
    expect(await (await call('/api/me/push', { method: 'DELETE', cookie, body: { endpoint: target.endpoint } })).json()).toEqual({ on: false, left: 0 });
  });
});

describe('seus dados', () => {
  it('baixa os dados num arquivo', async () => {
    const ana = await login();
    const res = await call('/api/me/export', { cookie: ana });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="meus-dados-2026-12-15\.json"/);
    const data = await res.json();
    expect(data.conta.email).toBe('ana@x.com');
    expect(data.entradas.length).toBeGreaterThan(0);
    expect(data.extrato).toHaveLength(1);
    expect((await call('/api/me/export')).status).toBe(401);
  });

  it('exclui a conta: apaga o que identifica, mantém o extrato e libera o e-mail', async () => {
    const ana = await login();
    const old = store.findAccountByEmail('ana@x.com')!;
    store.setRating(old.id, 1040, 3);
    store.saveMatch({
      id: 'm-ex', gameId: 'truco-paulista', mode: 'friends', roomId: null, seed: 's', startedAt: '', endedAt: new Date(now).toISOString(), actions: [],
      seats: [{ seatId: 'p1', accountId: old.id, name: 'ana', result: 'won', place: 1 }],
    });

    expect((await call('/api/me/delete', { method: 'POST', cookie: ana, body: { confirm: 'não' } })).status).toBe(400);
    busy.add(old.id);
    expect((await (await call('/api/me/delete', { method: 'POST', cookie: ana, body: { confirm: 'EXCLUIR' } })).json()).error).toMatch(/fila/);
    busy.clear();

    const res = await call('/api/me/delete', { method: 'POST', cookie: ana, body: { confirm: 'EXCLUIR' } });
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect((await call('/api/me', { cookie: ana })).status).toBe(204);

    const gone = store.findAccount(old.id)!;
    expect(gone.email).not.toContain('ana@x.com');
    expect(gone.nickname).toBe('Conta excluída');
    expect(store.getRating(old.id)).toBeNull();
    expect(store.loginEvents(old.id)).toEqual([]);
    expect(store.listSessions(old.id)).toEqual([]);
    expect(store.match('m-ex')!.seats[0]!.name).toBe('Conta excluída');
    expect(store.balance(old.id)).toBe(STARTER_BALANCE);

    now += 61_000;
    const again = await login();
    const fresh = await (await call('/api/me', { cookie: again })).json();
    expect(fresh.account.id).not.toBe(old.id);
  });
});
