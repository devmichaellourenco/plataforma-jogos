/**
 * API HTTP da conta: entrar por código, sair, perfil, saldo e extrato, filas, ranking,
 * desafios da semana, rever partida, aparelhos, jogo responsável e o painel de suspeitas.
 * Nenhum pedido do navegador move fichas, fora o "Receber" do desafio, que o servidor confere.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PrivacyError, type PrivacyService } from '../src/platform/accounts/privacy';
import type { AccountService } from '../src/platform/accounts/service';
import { LimitsError, PAUSES, type LimitsService, type PauseKind } from '../src/platform/accounts/limits';
import type { Profiles } from '../src/platform/accounts/profile';
import { AccountError, type Account } from '../src/platform/accounts/types';
import { suspicionReport, type AdminStore } from '../src/platform/admin/suspicions';
import { ChallengeError, type Challenges } from '../src/platform/challenges/challenges';
import type { Ledger } from '../src/platform/ledger/ledger';
import { FILA, NotifyError, isTopic, type Notifier } from '../src/platform/notify/notify';
import type { Ratings } from '../src/platform/rating/elo';
import type { Seasons } from '../src/platform/rating/seasons';
import type { MatchHistoryStore, MatchRecord, RecordStore } from '../src/platform/records/records';

export const SESSION_COOKIE = 'pedemesa_sessao';
const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60;
const MAX_BODY = 2048;

export interface ApiDeps {
  accounts: AccountService;
  ledger: Ledger;
  records: RecordStore;
  /** Endereços do site que podem chamar a API (vazio: qualquer um, só em teste local). */
  origins: string[];
  /** Cookie só por HTTPS (produção). */
  secureCookie: boolean;
  ratings: Ratings;
  challenges: Challenges;
  limits: LimitsService;
  history: MatchHistoryStore;
  admin: AdminStore;
  /** E-mails de quem vê o painel de suspeitas. */
  adminEmails: string[];
  /** Quantos esperam em cada sala das mesas de fichas. */
  queueCounts: () => Record<string, number>;
  /** Passos da partida vistos por um assento. */
  replay: (record: MatchRecord, seatId: string) => unknown[];
  seasons: Seasons;
  profiles: Profiles;
  notifier: Notifier;
  /** Chave pública dos avisos; null com o aviso desligado. */
  pushKey: string | null;
  /** Baixar os dados e excluir a conta. */
  privacy: PrivacyService;
  now: () => number;
  /** Rotas de jogos que não são mesa (ex.: a roça do Sertão Fértil), tentadas antes do 404. */
  routes?: ApiRoutes[];
}

/** O que uma rota de jogo recebe: o caminho, a conta (401 sem sessão) e o corpo JSON. */
export interface RouteRequest {
  method: string;
  path: string;
  accountId: () => string;
  body: () => Promise<Record<string, unknown>>;
}

/** Atende um pedido e devolve o corpo da resposta (200), ou undefined se o caminho não é dela. Recusa com HttpError. */
export type ApiRoutes = (req: RouteRequest) => Promise<unknown>;

/** Lê um cookie do pedido. */
export function readCookie(req: IncomingMessage, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/**
 * Endereço de quem pediu. Atrás do Caddy (pedido vindo desta máquina), vale o último
 * endereço que o Caddy acrescentou em X-Forwarded-For; o resto da lista o navegador pode inventar.
 */
export function clientIp(req: IncomingMessage): string {
  const direct = req.socket.remoteAddress ?? '';
  const local = direct === '127.0.0.1' || direct === '::1' || direct === '::ffff:127.0.0.1';
  const forwarded = req.headers['x-forwarded-for'];
  if (local && typeof forwarded === 'string' && forwarded) return forwarded.split(',').at(-1)!.trim();
  return direct;
}

export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly retryInMs?: number) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body?: unknown, headers: Record<string, string | string[]> = {}): void {
  res.writeHead(status, { 'cache-control': 'no-store', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new HttpError(415, 'Envie JSON.');
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'Pedido grande demais.');
    chunks.push(chunk as Buffer);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object') return body;
  } catch {
    // cai no erro abaixo
  }
  throw new HttpError(400, 'JSON inválido.');
}

function text(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return typeof value === 'string' ? value : '';
}

/** Tipo de aviso do pedido; sem tipo (telas antigas), é o aviso de fila. */
function topicOf(body: Record<string, unknown>): string {
  if (body.topic === undefined) return FILA;
  if (!isTopic(body.topic)) throw new HttpError(400, 'Tipo de aviso desconhecido.');
  return body.topic;
}

export function createApi(deps: ApiDeps) {
  const { accounts, ledger, records, ratings, challenges, limits, history, seasons, profiles, notifier } = deps;
  const isAdmin = (account: Account) => deps.adminEmails.includes(account.email);

  const cookie = (token: string, maxAge: number) =>
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${deps.secureCookie ? '; Secure' : ''}`;

  const me = (account: Account) => ({
    account: { id: account.id, email: account.email, nickname: account.nickname, avatar: account.avatar, createdAt: account.createdAt },
    badges: profiles.of(account.id)?.badges ?? [],
    season: seasons.current(),
    seasons: seasons.results(account.id).map(({ season, place, rating, games }) => ({ season, place, rating, games })),
    balance: ledger.balance(account.id),
    stats: records.stats(account.id),
    rating: ratings.rating(account.id),
    admin: isAdmin(account) || undefined,
  });

  function auth(req: IncomingMessage): { account: Account; token: string } {
    const token = readCookie(req, SESSION_COOKIE);
    const account = accounts.session(token);
    if (!account || !token) throw new HttpError(401, 'Entre na sua conta.');
    return { account, token };
  }

  /** Atende os pedidos de /api. Devolve false se o caminho não é da API. */
  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const path = (req.url ?? '').split('?')[0]!;
    if (!path.startsWith('/api/')) return false;
    const method = req.method ?? 'GET';
    try {
      // Pedido que muda algo só vem do próprio site (contra outro site usando o cookie).
      if (method !== 'GET') {
        const origin = req.headers.origin;
        if (deps.origins.length > 0 && (!origin || !deps.origins.includes(origin))) throw new HttpError(403, 'Origem não permitida.');
      }
      const replayMatch = /^\/api\/me\/matches\/([\w-]{1,64})$/.exec(path);
      if (method === 'GET' && replayMatch) {
        const { account } = auth(req);
        const record = history.match(replayMatch[1]!);
        // Só quem jogou revê, e só do próprio assento.
        const seat = record?.seats.find((s) => s.accountId === account.id);
        if (!record || !seat) throw new HttpError(404, 'Partida não encontrada.');
        send(res, 200, {
          id: record.id, gameId: record.gameId, mode: record.mode, roomId: record.roomId, endedAt: record.endedAt, seatId: seat.seatId,
          seats: record.seats.map((s) => ({ seatId: s.seatId, name: s.name, result: s.result, place: s.place })),
          steps: deps.replay(record, seat.seatId),
        });
        return true;
      }
      const route = `${method} ${path}`;
      switch (route) {
        case 'POST /api/auth/code': {
          const body = await readJson(req);
          await accounts.requestCode(text(body, 'email'), clientIp(req));
          send(res, 204);
          return true;
        }
        case 'POST /api/auth/verify': {
          const body = await readJson(req);
          const { token, account } = accounts.verifyCode(text(body, 'email'), text(body, 'code'), String(req.headers['user-agent'] ?? ''), clientIp(req));
          send(res, 200, me(account), { 'set-cookie': cookie(token, SESSION_MAX_AGE_S) });
          return true;
        }
        case 'POST /api/auth/logout': {
          const token = readCookie(req, SESSION_COOKIE);
          if (token) accounts.logout(token);
          send(res, 204, undefined, { 'set-cookie': cookie('', 0) });
          return true;
        }
        case 'POST /api/auth/logout-all': {
          const { token } = auth(req);
          accounts.logoutAll(token);
          send(res, 204, undefined, { 'set-cookie': cookie('', 0) });
          return true;
        }
        case 'GET /api/me': {
          // Sem conta não é erro: o site pergunta isso a cada visita (204, sem corpo).
          const account = accounts.session(readCookie(req, SESSION_COOKIE));
          if (account) send(res, 200, me(account));
          else send(res, 204);
          return true;
        }
        case 'PATCH /api/me': {
          const { account } = auth(req);
          const body = await readJson(req);
          // Apelido e avatar chegam juntos ou separados: muda só o que veio.
          let next = account;
          if (typeof body.nickname === 'string') next = accounts.rename(account.id, body.nickname);
          if (typeof body.avatar === 'string') next = accounts.setAvatar(account.id, body.avatar);
          send(res, 200, me(next));
          return true;
        }
        case 'GET /api/me/transactions': {
          send(res, 200, { transactions: ledger.transactions(auth(req).account.id) });
          return true;
        }
        case 'GET /api/queues': {
          send(res, 200, { waiting: deps.queueCounts() });
          return true;
        }
        case 'GET /api/ranking': {
          const account = accounts.session(readCookie(req, SESSION_COOKIE));
          send(res, 200, {
            top: ratings.leaderboard().map(({ accountId, nickname, rating, games }) => {
              const profile = profiles.of(accountId);
              return { nickname, rating, games, avatar: profile?.avatar ?? '', badges: profile?.badges ?? [] };
            }),
            mine: account ? ratings.rating(account.id) : null,
            season: seasons.current(),
          });
          return true;
        }
        case 'GET /api/me/challenges': {
          send(res, 200, challenges.list(auth(req).account.id));
          return true;
        }
        case 'POST /api/me/challenges/claim': {
          const { account } = auth(req);
          const body = await readJson(req);
          challenges.claim(account.id, text(body, 'id'));
          send(res, 200, { ...challenges.list(account.id), balance: ledger.balance(account.id) });
          return true;
        }
        case 'GET /api/me/matches': {
          send(res, 200, { matches: history.matchesOf(auth(req).account.id, 20) });
          return true;
        }
        case 'GET /api/me/sessions': {
          send(res, 200, { devices: accounts.devices(auth(req).token) });
          return true;
        }
        case 'POST /api/me/sessions/revoke': {
          const { token } = auth(req);
          const body = await readJson(req);
          accounts.revokeDevice(token, text(body, 'id'));
          send(res, 200, { devices: accounts.devices(token) });
          return true;
        }
        case 'GET /api/me/limits': {
          send(res, 200, limits.get(auth(req).account.id));
          return true;
        }
        case 'POST /api/me/pause': {
          const { account } = auth(req);
          const body = await readJson(req);
          const kind = text(body, 'kind');
          if (kind !== 'forever' && !(kind in PAUSES)) throw new HttpError(400, 'Escolha o tempo da pausa.');
          send(res, 200, limits.pause(account.id, kind as PauseKind));
          return true;
        }
        case 'GET /api/push/key': {
          send(res, 200, { key: deps.pushKey });
          return true;
        }
        case 'POST /api/me/push': {
          const { account } = auth(req);
          const body = await readJson(req);
          if (!deps.pushKey) throw new HttpError(400, 'Os avisos estão desligados neste servidor.');
          notifier.subscribe(account.id, { endpoint: text(body, 'endpoint'), p256dh: text(body, 'p256dh'), auth: text(body, 'auth') }, topicOf(body));
          send(res, 200, { on: true });
          return true;
        }
        case 'POST /api/me/push/status': {
          const { account } = auth(req);
          const body = await readJson(req);
          send(res, 200, { on: notifier.isOn(account.id, text(body, 'endpoint'), topicOf(body)) });
          return true;
        }
        case 'DELETE /api/me/push': {
          const { account } = auth(req);
          const body = await readJson(req);
          const left = notifier.unsubscribe(account.id, text(body, 'endpoint'), topicOf(body));
          send(res, 200, { on: false, left });
          return true;
        }
        case 'GET /api/me/export': {
          const { account } = auth(req);
          send(res, 200, deps.privacy.exportData(account.id), {
            'content-disposition': `attachment; filename="meus-dados-${new Date(deps.now()).toISOString().slice(0, 10)}.json"`,
          });
          return true;
        }
        case 'POST /api/me/delete': {
          const { account } = auth(req);
          deps.privacy.erase(account.id, text(await readJson(req), 'confirm'));
          send(res, 204, undefined, { 'set-cookie': cookie('', 0) });
          return true;
        }
        case 'GET /api/admin/suspicions': {
          const { account } = auth(req);
          // Para quem não é administrador, o painel nem existe.
          if (!isAdmin(account)) throw new HttpError(404, 'Caminho desconhecido.');
          send(res, 200, suspicionReport(deps.admin, deps.now()));
          return true;
        }
        default: {
          const request: RouteRequest = { method, path, accountId: () => auth(req).account.id, body: () => readJson(req) };
          for (const routes of deps.routes ?? []) {
            const body = await routes(request);
            if (body !== undefined) {
              send(res, 200, body);
              return true;
            }
          }
          throw new HttpError(404, 'Caminho desconhecido.');
        }
      }
    } catch (err) {
      if (err instanceof AccountError) {
        if (err.code === 'MAIL_FAILED') console.error('código de entrada não saiu:', err.cause instanceof Error ? err.cause.message : err.cause);
        const status = err.code === 'TOO_SOON' || err.code === 'TOO_MANY' ? 429 : err.code === 'MAIL_FAILED' ? 503 : 400;
        send(res, status, { error: err.message, code: err.code, retryInMs: err.retryInMs });
      } else if (err instanceof ChallengeError || err instanceof LimitsError || err instanceof NotifyError || err instanceof PrivacyError) {
        send(res, 400, { error: err.message });
      } else if (err instanceof HttpError) {
        send(res, err.status, { error: err.message });
      } else {
        console.error('erro na API', err);
        send(res, 500, { error: 'Erro no servidor.' });
      }
      return true;
    }
  };
}
