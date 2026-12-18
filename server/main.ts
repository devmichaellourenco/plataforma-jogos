/**
 * Servidor do Pé de Mesa: API da conta (HTTP /api), mesas online (WebSocket) e /saude para monitorar.
 * Raiz de composição do servidor: quais jogos, qual banco, de onde vêm os sorteios e como sai o e-mail.
 *
 * Variáveis:
 * - PORT (padrão 8787)
 * - ALLOWED_ORIGINS: endereços do site, separados por vírgula; vazio aceita qualquer um (só para testes locais)
 * - DB_FILE: arquivo do banco SQLite (padrão data/pedemesa.db)
 * - COOKIE_SECURE=1: cookie da sessão só por HTTPS (produção)
 * - RESEND_API_KEY e MAIL_FROM: envio do código e do aviso de aparelho novo; sem eles, vão para o log
 * - ADMIN_EMAILS: e-mails que veem o painel de suspeitas, separados por vírgula
 * - VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT: avisos de fila no aparelho; sem eles, ficam desligados
 */
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { AVATARS } from '../src/games/common/avatars';
import { poker } from '../src/games/poker/module';
import { FARM_NOTICE, parseFarm } from '../src/games/sertao/engine';
import { FarmService, mockPayments } from '../src/games/sertao/service';
import { trucoMineiro, trucoPaulista } from '../src/games/truco/module';
import type { AnyGameModule } from '../src/platform/core/game';
import { LimitsService } from '../src/platform/accounts/limits';
import { PrivacyService } from '../src/platform/accounts/privacy';
import { Profiles } from '../src/platform/accounts/profile';
import { LOGIN, describeDevice } from '../src/platform/accounts/rules';
import { AccountService } from '../src/platform/accounts/service';
import { Challenges } from '../src/platform/challenges/challenges';
import { Ledger } from '../src/platform/ledger/ledger';
import { Notifier } from '../src/platform/notify/notify';
import { Ratings } from '../src/platform/rating/elo';
import { Seasons } from '../src/platform/rating/seasons';
import { replayViews } from '../src/platform/records/replay';
import type { ClientMessage } from '../src/platform/online/protocol';
import { tableHooks } from '../src/platform/rooms/hooks';
import { RoomServer, type Identity } from '../src/platform/rooms/rooms';
import { SESSION_COOKIE, clientIp, createApi, readCookie } from './api';
import { createMailer } from './mailer';
import { createPush } from './push';
import { sertaoRoutes } from './sertao';
import { SqliteStore } from './store';

const PORT = Number(process.env.PORT ?? 8787);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
const DB_PATH = process.env.DB_FILE ?? 'data/pedemesa.db';
const KINDS = new Set(['create', 'join', 'resume', 'start', 'act', 'rematch', 'react', 'queue', 'flex', 'unqueue', 'leave']);
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
const now = () => Date.now();
/** Jogos das mesas online. O primeiro vale para quem não diz o jogo (site antigo aberto no navegador). */
const games: AnyGameModule[] = [trucoPaulista, trucoMineiro, poker];

mkdirSync(dirname(DB_PATH), { recursive: true });
const store = new SqliteStore(DB_PATH);
const ledger = new Ledger(store, now);
const ratings = new Ratings(store);
const challenges = new Challenges(store, ledger, now);
const limits = new LimitsService(store, now);
const seasons = new Seasons(store, ledger, now);
const profiles = new Profiles({ findAccount: (id) => store.findAccount(id), records: store, ratings: store, seasonResults: (id) => store.seasonResults(id) });
const mailer = createMailer(process.env);
const push = createPush(process.env);
const accounts = new AccountService({
  store,
  now,
  randomCode: () => String(randomInt(0, 10 ** LOGIN.codeDigits)).padStart(LOGIN.codeDigits, '0'),
  randomToken: () => randomBytes(32).toString('base64url'),
  randomId: () => randomUUID(),
  hash: (text) => createHash('sha256').update(text).digest('hex'),
  sendCode: mailer.send,
  sendNotice: mailer.notice,
  avatars: AVATARS,
  onAccountCreated: (account) => ledger.grantStarter(account.id),
});

// Mesa paga que ficou aberta quando o servidor caiu não vai terminar: a entrada volta.
const refunded = ledger.refundOpenTables();
if (refunded) console.log(`${refunded} mesa(s) paga(s) interrompida(s): entrada devolvida.`);

// Temporada: fecha a do mês passado ao ligar e confere a cada minuto se o mês virou.
function rollSeason() {
  const closed = seasons.rollover();
  if (closed) console.log(`Temporada ${closed} fechada: prêmios pagos e pontos aproximados de 1.000.`);
}
rollSeason();
const seasonClock = setInterval(rollSeason, 60_000);

const notifier: Notifier = new Notifier({
  store, send: push.send, now, title: 'Pé de Mesa',
  skip: (accountId) => limits.blocked(accountId) !== null || rooms.isBusy(accountId),
});

const rooms = new RoomServer(games, {
  randomBytes: (n) => randomBytes(n),
  randomId: () => randomUUID(),
  hooks: tableHooks({
    ledger, records: store, ratings, limits, seasons,
    waiting: (roomId, players, accountId, game) => {
      if (push.publicKey) notifier.someoneWaiting(roomId, players, accountId, game).catch((err) => console.error('erro no aviso de fila', err));
    },
    profile: (accountId) => {
      const profile = profiles.of(accountId);
      return profile && { avatar: profile.avatar, rating: profile.rating, badges: profile.badges };
    },
  }),
});

const iso = (at: number) => new Date(at).toISOString();
const privacy = new PrivacyService({
  store, now,
  busy: (accountId) => rooms.isBusy(accountId),
  collect: (accountId, at) => {
    const account = store.findAccount(accountId)!;
    return {
      geradoEm: iso(at),
      conta: { id: account.id, email: account.email, apelido: account.nickname, avatar: account.avatar, criadaEm: account.createdAt },
      aparelhos: store.listSessions(accountId).map((s) => ({ aparelho: describeDevice(s.userAgent), enderecoDeInternet: s.ip, entrou: iso(s.createdAt), ultimoUso: iso(s.lastSeenAt) })),
      entradas: store.loginEvents(accountId).map((e) => ({ enderecoDeInternet: e.ip, em: iso(e.at) })),
      extrato: ledger.transactions(accountId, 100_000),
      partidas: store.matchesOf(accountId, 100_000),
      pontos: ratings.rating(accountId),
      temporadas: store.seasonResults(accountId).map(({ season, place, rating, games }) => ({ season, place, rating, games })),
      limites: limits.get(accountId),
      avisosDeFila: { aparelhos: store.pushTargets(accountId, 'fila').length },
      avisosDaRoca: { aparelhos: store.pushTargets(accountId, 'roca').length },
      jogos: { sertaoFertil: parseFarm(store.getFarm(accountId) ?? ''), sertaoFertilVizinhos: store.friendFarms(accountId).map((f) => ({ apelido: f.nickname })) },
    };
  },
});

/** Sertão Fértil: a roça de cada conta, com moeda própria (tostões), separada das fichas. */
const farms = new FarmService({
  store, now, chips: ledger, randomSeed: () => randomBytes(12).toString('base64url'),
  // Loja de joias: compra simulada (não cobra nada). SERTAO_LOJA_JOIAS=off fecha a loja.
  payments: mockPayments(() => randomBytes(9).toString('base64url'), process.env.SERTAO_LOJA_JOIAS === 'off' ? 'off' : 'mock'),
  profile: (accountId) => {
    const account = store.findAccount(accountId);
    return account && { nickname: account.nickname, avatar: account.avatar };
  },
});

// Sertão Fértil: de 5 em 5 minutos, avisa no celular quem pediu e tem coisa pronta na roça.
async function farmNotices() {
  if (!push.publicKey) return;
  for (const { accountId, body } of farms.dueNotices(store.pushAccounts('roca'), (id) => store.lastPushAt(id, 'roca'))) {
    await notifier.notify(accountId, 'roca', { title: 'Sertão Fértil', body, url: '/?jogo=sertao' }, FARM_NOTICE.gapMs)
      .catch((err) => console.error('erro no aviso da roça', err));
  }
}
const farmClock = setInterval(() => void farmNotices(), FARM_NOTICE.checkMs);

const api = createApi({
  accounts, ledger, records: store, ratings, challenges, limits, history: store, admin: store,
  origins: ORIGINS, secureCookie: process.env.COOKIE_SECURE === '1', adminEmails: ADMIN_EMAILS,
  queueCounts: () => rooms.queueCounts(),
  seasons, profiles, notifier, pushKey: push.publicKey, privacy,
  replay: (record, seatId) => {
    const game = games.find((g) => g.id === record.gameId);
    return game ? replayViews(game, record, seatId) : [];
  },
  routes: [sertaoRoutes(farms)],
  now,
});

const http = createServer((req, res) => {
  if (req.url === '/saude') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, mesas: rooms.size, fila: rooms.waiting }));
    return;
  }
  api(req, res).then((handled) => {
    if (!handled) res.writeHead(404).end();
  }).catch((err) => {
    console.error('erro no pedido', err);
    if (!res.headersSent) res.writeHead(500).end();
  });
});

const wss = new WebSocketServer({
  server: http,
  maxPayload: 16 * 1024,
  verifyClient: ({ origin }: { origin: string }) => ORIGINS.length === 0 || ORIGINS.includes(origin),
});

const alive = new WeakMap<WebSocket, boolean>();

wss.on('connection', (ws, req) => {
  alive.set(ws, true);
  ws.on('pong', () => alive.set(ws, true));
  // Quem está conectado: o cookie da sessão vem junto na abertura do WebSocket.
  const account = accounts.session(readCookie(req, SESSION_COOKIE));
  const identity: Identity | null = account && { accountId: account.id, nickname: account.nickname, ip: clientIp(req) };
  const session = rooms.connect({
    send: (message) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
    },
  }, identity);
  ws.on('message', (data) => {
    let message: ClientMessage<never>;
    try {
      message = JSON.parse(String(data));
    } catch {
      return;
    }
    if (!message || typeof message !== 'object' || !KINDS.has(message.t)) return;
    try {
      session.receive(message);
    } catch (err) {
      console.error('erro ao tratar mensagem', err);
      ws.send(JSON.stringify({ t: 'error', message: 'Erro no servidor.' }));
    }
  });
  ws.on('close', () => session.close());
});

// Conexão que parou de responder (celular que perdeu o sinal) é fechada em até 20 s.
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.get(ws)) {
      ws.terminate();
      continue;
    }
    alive.set(ws, false);
    ws.ping();
  }
}, 10_000);

http.listen(PORT, () => console.log(`Pé de Mesa online na porta ${PORT}${mailer.real ? '' : ' (códigos de entrada no log)'}`));

function stop() {
  clearInterval(heartbeat);
  clearInterval(seasonClock);
  clearInterval(farmClock);
  rooms.shutdown();
  wss.close();
  http.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
