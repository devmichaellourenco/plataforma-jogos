/**
 * Banco do servidor em SQLite (node:sqlite, sem dependência externa): contas, sessões, extrato
 * e partidas. Implementa as portas da plataforma; trocar por PostgreSQL é escrever outra
 * classe com as mesmas interfaces.
 */
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { AccountLimits, LimitsStore } from '../src/platform/accounts/limits';
import { ERASED_NICKNAME, type PrivacyStore } from '../src/platform/accounts/privacy';
import type { Account, AccountStore, LoginCode, Session } from '../src/platform/accounts/types';
import type { AdminStore } from '../src/platform/admin/suspicions';
import type { ChallengeStore, WeekCounts } from '../src/platform/challenges/challenges';
import type { PushStore, PushTarget } from '../src/platform/notify/notify';
import type { RatingRow, RatingStore } from '../src/platform/rating/elo';
import type { SeasonResult, SeasonStore } from '../src/platform/rating/seasons';
import type { LedgerEntry, LedgerStore, OpenTable } from '../src/platform/ledger/ledger';
import type { MatchHistoryStore, MatchRecord, MatchSummary, PlayerStats, RecordStore, SeatResult } from '../src/platform/records/records';
import type { TableMode } from '../src/platform/online/protocol';
import type { Transaction, TransactionKind } from '../src/platform/wallet';
import type { FarmRow, FarmStore } from '../src/games/sertao/service';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_requests (
  email TEXT NOT NULL,
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_requests_email ON login_requests (email, at);
CREATE INDEX IF NOT EXISTS login_requests_ip ON login_requests (ip, at);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  user_agent TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);
CREATE TABLE IF NOT EXISTS ledger (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  key TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reference TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (account_id, key)
);
-- O extrato só aceita inclusão.
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'extrato não se edita'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'extrato não se apaga'); END;
CREATE TABLE IF NOT EXISTS open_tables (
  match_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  account_ids TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  room_id TEXT,
  seed TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  actions TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS match_seats (
  match_id TEXT NOT NULL REFERENCES matches (id),
  seat_id TEXT NOT NULL,
  account_id TEXT,
  name TEXT NOT NULL,
  result TEXT NOT NULL,
  PRIMARY KEY (match_id, seat_id)
);
CREATE INDEX IF NOT EXISTS match_seats_account ON match_seats (account_id);
CREATE TABLE IF NOT EXISTS known_devices (
  account_id TEXT NOT NULL REFERENCES accounts (id),
  device_hash TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  PRIMARY KEY (account_id, device_hash)
);
CREATE TABLE IF NOT EXISTS login_events (
  account_id TEXT NOT NULL REFERENCES accounts (id),
  ip TEXT NOT NULL,
  device_hash TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_events_at ON login_events (at);
CREATE TABLE IF NOT EXISTS ratings (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id),
  rating INTEGER NOT NULL,
  games INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS account_limits (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id),
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_targets (
  endpoint TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_targets_account ON push_targets (account_id);
CREATE TABLE IF NOT EXISTS push_notices (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id),
  at INTEGER NOT NULL
);
-- Último aviso de cada tipo que não é a fila (a fila continua em push_notices).
CREATE TABLE IF NOT EXISTS push_topic_notices (
  account_id TEXT NOT NULL REFERENCES accounts (id),
  topic TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (account_id, topic)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS season_results (
  season TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts (id),
  place INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  games INTEGER NOT NULL,
  PRIMARY KEY (season, account_id)
);
CREATE TABLE IF NOT EXISTS farms (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  data TEXT NOT NULL,
  level INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS farms_updated ON farms (updated_at);
-- Vizinhança fixa do Sertão Fértil: quem entrou pelo convite de quem. Guardada nos dois sentidos.
CREATE TABLE IF NOT EXISTS farm_friends (
  account_id TEXT NOT NULL REFERENCES accounts (id),
  friend_id TEXT NOT NULL REFERENCES accounts (id),
  at INTEGER NOT NULL,
  PRIMARY KEY (account_id, friend_id)
);
`;

/** Colunas que chegaram depois da primeira versão do banco: (tabela, coluna, definição). */
const ADDED_COLUMNS: [string, string, string][] = [
  ['sessions', 'ip', "TEXT NOT NULL DEFAULT ''"],
  ['match_seats', 'place', 'INTEGER NOT NULL DEFAULT 0'],
  ['accounts', 'avatar', "TEXT NOT NULL DEFAULT ''"],
  // Tipos de aviso de cada aparelho, separados por vírgula. As inscrições de antes eram só da fila.
  ['push_targets', 'topics', "TEXT NOT NULL DEFAULT 'fila'"],
];

type Row = Record<string, SQLInputValue>;

export class SqliteStore implements AccountStore, LedgerStore, RecordStore, RatingStore, ChallengeStore, MatchHistoryStore, LimitsStore, AdminStore, PushStore, SeasonStore,
  PrivacyStore, FarmStore {
  private db: DatabaseSync;
  private depth = 0;

  /** `path` ':memory:' para testes. */
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(SCHEMA);
    for (const [table, column, definition] of ADDED_COLUMNS) {
      const columns = this.db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
      if (!columns.some((c) => c.name === column)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  close(): void {
    this.db.close();
  }

  private get<T>(sql: string, ...params: SQLInputValue[]): T | null {
    return (this.db.prepare(sql).get(...params) as T | undefined) ?? null;
  }

  private all<T>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  private run(sql: string, ...params: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...params).changes);
  }

  transaction<T>(fn: () => T): T {
    // Transação aninhada vira savepoint: o caso de uso de fora decide se tudo vale.
    const name = `sp${this.depth}`;
    this.db.exec(this.depth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${name}`);
    this.depth++;
    try {
      const result = fn();
      this.depth--;
      this.db.exec(this.depth === 0 ? 'COMMIT' : `RELEASE ${name}`);
      return result;
    } catch (err) {
      this.depth--;
      this.db.exec(this.depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${name}; RELEASE ${name}`);
      throw err;
    }
  }

  // Contas

  private account(row: Row | null): Account | null {
    return row && { id: String(row.id), email: String(row.email), nickname: String(row.nickname), avatar: String(row.avatar ?? ''), createdAt: String(row.created_at) };
  }

  findAccountByEmail(email: string): Account | null {
    return this.account(this.get<Row>('SELECT * FROM accounts WHERE email = ?', email));
  }

  findAccount(id: string): Account | null {
    return this.account(this.get<Row>('SELECT * FROM accounts WHERE id = ?', id));
  }

  createAccount(a: Account): void {
    this.run('INSERT INTO accounts (id, email, nickname, avatar, created_at) VALUES (?, ?, ?, ?, ?)', a.id, a.email, a.nickname, a.avatar, a.createdAt);
  }

  setNickname(id: string, nickname: string): void {
    this.run('UPDATE accounts SET nickname = ? WHERE id = ?', nickname, id);
  }

  setAvatar(id: string, avatar: string): void {
    this.run('UPDATE accounts SET avatar = ? WHERE id = ?', avatar, id);
  }

  getLoginCode(email: string): LoginCode | null {
    const row = this.get<Row>('SELECT * FROM login_codes WHERE email = ?', email);
    return row && { email: String(row.email), codeHash: String(row.code_hash), expiresAt: Number(row.expires_at), attempts: Number(row.attempts) };
  }

  putLoginCode(c: LoginCode): void {
    this.run('INSERT OR REPLACE INTO login_codes (email, code_hash, expires_at, attempts) VALUES (?, ?, ?, ?)', c.email, c.codeHash, c.expiresAt, c.attempts);
  }

  setLoginAttempts(email: string, attempts: number): void {
    this.run('UPDATE login_codes SET attempts = ? WHERE email = ?', attempts, email);
  }

  deleteLoginCode(email: string): void {
    this.run('DELETE FROM login_codes WHERE email = ?', email);
  }

  logLoginRequest(email: string, ip: string, at: number): void {
    this.run('INSERT INTO login_requests (email, ip, at) VALUES (?, ?, ?)', email, ip, at);
    // Pedidos com mais de um dia não servem para nenhum limite.
    this.run('DELETE FROM login_requests WHERE at < ?', at - 24 * 60 * 60_000);
  }

  countLoginRequests(by: { email: string } | { ip: string }, since: number): number {
    const [column, value] = 'email' in by ? ['email', by.email] : ['ip', by.ip];
    return Number(this.get<Row>(`SELECT COUNT(*) AS n FROM login_requests WHERE ${column} = ? AND at >= ?`, value, since)!.n);
  }

  lastLoginRequest(email: string): number | null {
    const row = this.get<Row>('SELECT MAX(at) AS at FROM login_requests WHERE email = ?', email);
    return row?.at == null ? null : Number(row.at);
  }

  createSession(s: Session): void {
    this.run('INSERT INTO sessions (token_hash, account_id, created_at, last_seen_at, user_agent, ip) VALUES (?, ?, ?, ?, ?, ?)',
      s.tokenHash, s.accountId, s.createdAt, s.lastSeenAt, s.userAgent, s.ip);
  }

  private session(row: Row): Session {
    return {
      tokenHash: String(row.token_hash), accountId: String(row.account_id), createdAt: Number(row.created_at),
      lastSeenAt: Number(row.last_seen_at), userAgent: String(row.user_agent), ip: String(row.ip ?? ''),
    };
  }

  listSessions(accountId: string): Session[] {
    return this.all<Row>('SELECT * FROM sessions WHERE account_id = ? ORDER BY last_seen_at DESC', accountId).map((r) => this.session(r));
  }

  isKnownDevice(accountId: string, deviceHash: string): boolean {
    return this.get('SELECT 1 FROM known_devices WHERE account_id = ? AND device_hash = ?', accountId, deviceHash) !== null;
  }

  rememberDevice(accountId: string, deviceHash: string, at: number): void {
    this.run('INSERT OR IGNORE INTO known_devices (account_id, device_hash, first_seen) VALUES (?, ?, ?)', accountId, deviceHash, at);
  }

  logLogin(accountId: string, ip: string, deviceHash: string, at: number): void {
    this.run('INSERT INTO login_events (account_id, ip, device_hash, at) VALUES (?, ?, ?, ?)', accountId, ip, deviceHash, at);
    // Histórico de entradas serve ao painel (30 dias): guarda 90.
    this.run('DELETE FROM login_events WHERE at < ?', at - 90 * 24 * 60 * 60_000);
  }

  findSession(tokenHash: string): Session | null {
    const row = this.get<Row>('SELECT * FROM sessions WHERE token_hash = ?', tokenHash);
    return row && this.session(row);
  }

  touchSession(tokenHash: string, at: number): void {
    this.run('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?', at, tokenHash);
  }

  deleteSession(tokenHash: string): void {
    this.run('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
  }

  deleteSessions(accountId: string): void {
    this.run('DELETE FROM sessions WHERE account_id = ?', accountId);
  }

  // Extrato

  insertEntry(e: LedgerEntry): boolean {
    return this.run(
      'INSERT OR IGNORE INTO ledger (account_id, key, kind, amount, reference, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      e.accountId, e.key, e.kind, e.amount, e.reference, e.createdAt,
    ) === 1;
  }

  hasEntry(accountId: string, key: string): boolean {
    return this.get('SELECT 1 FROM ledger WHERE account_id = ? AND key = ?', accountId, key) !== null;
  }

  balance(accountId: string): number {
    return Number(this.get<Row>('SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE account_id = ?', accountId)!.n);
  }

  transactions(accountId: string, limit: number): Transaction[] {
    const rows = this.all<Row>(`
      SELECT seq, kind, amount, reference, created_at,
        SUM(amount) OVER (ORDER BY seq) AS balance_after
      FROM ledger WHERE account_id = ? ORDER BY seq DESC LIMIT ?`, accountId, limit);
    return rows.map((r) => ({
      id: `tx-${r.seq}`,
      kind: String(r.kind) as TransactionKind,
      amount: Number(r.amount),
      balanceAfter: Number(r.balance_after),
      reference: String(r.reference),
      createdAt: String(r.created_at),
    }));
  }

  openTable(t: OpenTable): void {
    this.run('INSERT OR IGNORE INTO open_tables (match_id, room_id, account_ids) VALUES (?, ?, ?)', t.matchId, t.roomId, JSON.stringify(t.accountIds));
  }

  closeTable(matchId: string): void {
    this.run('DELETE FROM open_tables WHERE match_id = ?', matchId);
  }

  openTables(): OpenTable[] {
    return this.all<Row>('SELECT * FROM open_tables').map((r) => ({
      matchId: String(r.match_id), roomId: String(r.room_id), accountIds: JSON.parse(String(r.account_ids)) as string[],
    }));
  }

  // Partidas

  saveMatch(m: MatchRecord): void {
    this.transaction(() => {
      this.run('INSERT OR IGNORE INTO matches (id, game_id, mode, room_id, seed, started_at, ended_at, actions) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        m.id, m.gameId, m.mode, m.roomId, m.seed, m.startedAt, m.endedAt, JSON.stringify(m.actions));
      for (const s of m.seats) {
        this.run('INSERT OR IGNORE INTO match_seats (match_id, seat_id, account_id, name, result, place) VALUES (?, ?, ?, ?, ?, ?)',
          m.id, s.seatId, s.accountId, s.name, s.result, s.place);
      }
    });
  }

  stats(accountId: string): PlayerStats {
    const row = this.get<Row>(`
      SELECT COUNT(*) AS played,
        COALESCE(SUM(result = 'won'), 0) AS won,
        COALESCE(SUM(result = 'abandoned'), 0) AS abandoned
      FROM match_seats WHERE account_id = ?`, accountId)!;
    return { played: Number(row.played), won: Number(row.won), abandoned: Number(row.abandoned) };
  }

  // Ranking

  getRating(accountId: string): { rating: number; games: number } | null {
    const row = this.get<Row>('SELECT rating, games FROM ratings WHERE account_id = ?', accountId);
    return row && { rating: Number(row.rating), games: Number(row.games) };
  }

  setRating(accountId: string, rating: number, games: number): void {
    this.run('INSERT INTO ratings (account_id, rating, games) VALUES (?, ?, ?) ON CONFLICT (account_id) DO UPDATE SET rating = excluded.rating, games = excluded.games',
      accountId, rating, games);
  }

  private ratingRows(where: string, limit: number): RatingRow[] {
    return this.all<Row>(`
      SELECT r.account_id, a.nickname, r.rating, r.games FROM ratings r JOIN accounts a ON a.id = r.account_id
      ${where} ORDER BY r.rating DESC, r.games DESC, a.created_at, a.id LIMIT ?`, limit)
      .map((r) => ({ accountId: String(r.account_id), nickname: String(r.nickname), rating: Number(r.rating), games: Number(r.games) }));
  }

  leaderboard(limit: number): RatingRow[] {
    return this.ratingRows('WHERE r.games > 0', limit);
  }

  // Temporadas

  allRatings(): RatingRow[] {
    return this.ratingRows('', -1);
  }

  currentSeason(): string | null {
    const row = this.get<Row>("SELECT value FROM settings WHERE key = 'season'");
    return row && String(row.value);
  }

  setCurrentSeason(season: string): void {
    this.run("INSERT INTO settings (key, value) VALUES ('season', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", season);
  }

  saveSeasonResult(r: SeasonResult): void {
    this.run('INSERT OR IGNORE INTO season_results (season, account_id, place, rating, games) VALUES (?, ?, ?, ?, ?)', r.season, r.accountId, r.place, r.rating, r.games);
  }

  seasonResults(accountId: string): SeasonResult[] {
    return this.all<Row>('SELECT * FROM season_results WHERE account_id = ? ORDER BY season DESC', accountId).map((r) => ({
      season: String(r.season), accountId: String(r.account_id), place: Number(r.place), rating: Number(r.rating), games: Number(r.games),
    }));
  }

  // Aviso de fila

  putPushTarget(accountId: string, t: PushTarget, topics: string[], at: number): void {
    this.run('INSERT OR REPLACE INTO push_targets (endpoint, account_id, p256dh, auth, created_at, topics) VALUES (?, ?, ?, ?, ?, ?)',
      t.endpoint, accountId, t.p256dh, t.auth, at, topics.join(','));
  }

  deletePushTarget(endpoint: string): void {
    this.run('DELETE FROM push_targets WHERE endpoint = ?', endpoint);
  }

  pushTarget(endpoint: string): { accountId: string; topics: string[] } | null {
    const row = this.get<Row>('SELECT account_id, topics FROM push_targets WHERE endpoint = ?', endpoint);
    return row && { accountId: String(row.account_id), topics: String(row.topics).split(',').filter(Boolean) };
  }

  pushTargets(accountId: string, topic?: string): PushTarget[] {
    const rows = topic === undefined
      ? this.all<Row>('SELECT endpoint, p256dh, auth FROM push_targets WHERE account_id = ? ORDER BY created_at', accountId)
      : this.all<Row>("SELECT endpoint, p256dh, auth FROM push_targets WHERE account_id = ? AND instr(',' || topics || ',', ',' || ? || ',') > 0 ORDER BY created_at", accountId, topic);
    return rows.map((r) => ({ endpoint: String(r.endpoint), p256dh: String(r.p256dh), auth: String(r.auth) }));
  }

  pushAccounts(topic: string): string[] {
    return this.all<Row>("SELECT DISTINCT account_id FROM push_targets WHERE instr(',' || topics || ',', ',' || ? || ',') > 0", topic).map((r) => String(r.account_id));
  }

  lastPushAt(accountId: string, topic = 'fila'): number | null {
    const row = topic === 'fila'
      ? this.get<Row>('SELECT at FROM push_notices WHERE account_id = ?', accountId)
      : this.get<Row>('SELECT at FROM push_topic_notices WHERE account_id = ? AND topic = ?', accountId, topic);
    return row && Number(row.at);
  }

  setLastPushAt(accountId: string, at: number, topic = 'fila'): void {
    if (topic === 'fila') this.run('INSERT INTO push_notices (account_id, at) VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET at = excluded.at', accountId, at);
    else this.run('INSERT INTO push_topic_notices (account_id, topic, at) VALUES (?, ?, ?) ON CONFLICT (account_id, topic) DO UPDATE SET at = excluded.at', accountId, topic, at);
  }

  position(accountId: string): number | null {
    const mine = this.getRating(accountId);
    if (!mine || mine.games === 0) return null;
    return 1 + Number(this.get<Row>('SELECT COUNT(*) AS n FROM ratings WHERE games > 0 AND rating > ?', mine.rating)!.n);
  }

  // Desafios da semana

  weekCounts(accountId: string, since: string): WeekCounts {
    const row = this.get<Row>(`
      SELECT COALESCE(SUM(m.mode = 'ranked'), 0) AS rp, COALESCE(SUM(m.mode = 'ranked' AND s.result = 'won'), 0) AS rw,
        COALESCE(SUM(m.mode = 'friends'), 0) AS fp
      FROM match_seats s JOIN matches m ON m.id = s.match_id
      WHERE s.account_id = ? AND s.result != 'abandoned' AND m.ended_at >= ?`, accountId, since)!;
    return { rankedPlayed: Number(row.rp), rankedWon: Number(row.rw), friendsPlayed: Number(row.fp) };
  }

  // Rever partida

  matchesOf(accountId: string, limit: number): MatchSummary[] {
    const matches = this.all<Row>(`
      SELECT m.id, m.game_id, m.mode, m.room_id, m.ended_at FROM matches m JOIN match_seats s ON s.match_id = m.id
      WHERE s.account_id = ? ORDER BY m.ended_at DESC LIMIT ?`, accountId, limit);
    return matches.map((m) => ({
      id: String(m.id), gameId: String(m.game_id), mode: String(m.mode) as TableMode, roomId: m.room_id == null ? null : String(m.room_id),
      endedAt: String(m.ended_at),
      seats: this.all<Row>('SELECT * FROM match_seats WHERE match_id = ? ORDER BY seat_id', m.id!).map((s) => ({
        seatId: String(s.seat_id), name: String(s.name), result: String(s.result) as SeatResult, place: Number(s.place),
        mine: s.account_id === accountId,
      })),
    }));
  }

  match(id: string): MatchRecord | null {
    const m = this.get<Row>('SELECT * FROM matches WHERE id = ?', id);
    if (!m) return null;
    const seats = this.all<Row>('SELECT * FROM match_seats WHERE match_id = ?', id);
    return {
      id: String(m.id), gameId: String(m.game_id), mode: String(m.mode) as TableMode, roomId: m.room_id == null ? null : String(m.room_id),
      seed: String(m.seed), startedAt: String(m.started_at), endedAt: String(m.ended_at), actions: JSON.parse(String(m.actions)) as unknown[],
      // A ordem dos assentos é a da criação da partida (p1, p2...): refazer a partida depende dela.
      seats: seats.sort((a, b) => Number(String(a.seat_id).slice(1)) - Number(String(b.seat_id).slice(1))).map((s) => ({
        seatId: String(s.seat_id), accountId: s.account_id == null ? null : String(s.account_id), name: String(s.name),
        result: String(s.result) as SeatResult, place: Number(s.place),
      })),
    };
  }

  // Jogo responsável

  getLimits(accountId: string): AccountLimits | null {
    const row = this.get<Row>('SELECT data FROM account_limits WHERE account_id = ?', accountId);
    return row && (JSON.parse(String(row.data)) as AccountLimits);
  }

  setLimits(accountId: string, limits: AccountLimits): void {
    this.run('INSERT INTO account_limits (account_id, data) VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET data = excluded.data',
      accountId, JSON.stringify(limits));
  }

  // Painel de suspeitas

  pairsTogether(since: string, min: number): { a: string; b: string; tables: number }[] {
    return this.all<Row>(`
      SELECT x.account_id AS a, y.account_id AS b, COUNT(*) AS n
      FROM match_seats x JOIN match_seats y ON x.match_id = y.match_id AND x.account_id < y.account_id
      JOIN matches m ON m.id = x.match_id
      WHERE m.mode = 'ranked' AND m.ended_at >= ?
      GROUP BY x.account_id, y.account_id HAVING n >= ? ORDER BY n DESC LIMIT 100`, since, min)
      .map((r) => ({ a: String(r.a), b: String(r.b), tables: Number(r.n) }));
  }

  abandonWins(since: string, min: number): { quit: string; won: string; times: number }[] {
    return this.all<Row>(`
      SELECT x.account_id AS quit, y.account_id AS won, COUNT(*) AS n
      FROM match_seats x JOIN match_seats y ON x.match_id = y.match_id
      JOIN matches m ON m.id = x.match_id
      WHERE m.mode = 'ranked' AND m.ended_at >= ? AND x.result = 'abandoned' AND y.result = 'won'
        AND x.account_id IS NOT NULL AND y.account_id IS NOT NULL
      GROUP BY x.account_id, y.account_id HAVING n >= ? ORDER BY n DESC LIMIT 100`, since, min)
      .map((r) => ({ quit: String(r.quit), won: String(r.won), times: Number(r.n) }));
  }

  sharedDevices(since: number): { ip: string; accounts: string[] }[] {
    return this.all<Row>(`
      SELECT ip, device_hash, GROUP_CONCAT(DISTINCT account_id) AS accounts, COUNT(DISTINCT account_id) AS n
      FROM login_events WHERE at >= ? AND ip != ''
      GROUP BY ip, device_hash HAVING n >= 2 ORDER BY n DESC LIMIT 100`, since)
      .map((r) => ({ ip: String(r.ip), accounts: String(r.accounts).split(',') }));
  }

  // Seus dados

  /** Entradas guardadas da conta (no máximo 90 dias), mais recente primeiro. */
  loginEvents(accountId: string): { ip: string; at: number }[] {
    return this.all<Row>('SELECT ip, at FROM login_events WHERE account_id = ? ORDER BY at DESC', accountId)
      .map((r) => ({ ip: String(r.ip), at: Number(r.at) }));
  }

  // Sertão Fértil: a roça de cada conta, guardada inteira em JSON.

  getFarm(accountId: string): string | null {
    return this.get<Row>('SELECT data FROM farms WHERE account_id = ?', accountId)?.data as string | undefined ?? null;
  }

  farmUpdatedAt(accountId: string): number | null {
    const row = this.get<Row>('SELECT updated_at FROM farms WHERE account_id = ?', accountId);
    return row && Number(row.updated_at);
  }

  putFarm(accountId: string, data: string, level: number, at: number): void {
    this.run(`INSERT INTO farms (account_id, data, level, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (account_id) DO UPDATE SET data = excluded.data, level = excluded.level, updated_at = excluded.updated_at`, accountId, data, level, at);
  }

  recentFarms(exceptId: string, limit: number): FarmRow[] {
    return this.all<Row>(`SELECT f.account_id, a.nickname, a.avatar, f.data FROM farms f JOIN accounts a ON a.id = f.account_id
      WHERE f.account_id <> ? ORDER BY f.updated_at DESC LIMIT ?`, exceptId, limit)
      .map((r) => ({ accountId: String(r.account_id), nickname: String(r.nickname), avatar: String(r.avatar ?? ''), data: String(r.data) }));
  }

  friendFarms(accountId: string): FarmRow[] {
    return this.all<Row>(`SELECT f.account_id, a.nickname, a.avatar, f.data FROM farm_friends ff
      JOIN farms f ON f.account_id = ff.friend_id JOIN accounts a ON a.id = ff.friend_id
      WHERE ff.account_id = ? ORDER BY f.updated_at DESC`, accountId)
      .map((r) => ({ accountId: String(r.account_id), nickname: String(r.nickname), avatar: String(r.avatar ?? ''), data: String(r.data) }));
  }

  friendCount(accountId: string): number {
    return Number(this.get<Row>('SELECT COUNT(*) AS n FROM farm_friends WHERE account_id = ?', accountId)?.n ?? 0);
  }

  areFriends(a: string, b: string): boolean {
    return this.get<Row>('SELECT 1 AS ok FROM farm_friends WHERE account_id = ? AND friend_id = ?', a, b) !== null;
  }

  addFriends(a: string, b: string, at: number): void {
    this.transaction(() => {
      this.run('INSERT OR IGNORE INTO farm_friends (account_id, friend_id, at) VALUES (?, ?, ?)', a, b, at);
      this.run('INSERT OR IGNORE INTO farm_friends (account_id, friend_id, at) VALUES (?, ?, ?)', b, a, at);
    });
  }

  removeFriends(a: string, b: string): void {
    this.run('DELETE FROM farm_friends WHERE (account_id = ? AND friend_id = ?) OR (account_id = ? AND friend_id = ?)', a, b, b, a);
  }

  eraseAccount(accountId: string, at: number): void {
    this.transaction(() => {
      const account = this.findAccount(accountId);
      if (!account) return;
      this.run('DELETE FROM farm_friends WHERE account_id = ? OR friend_id = ?', accountId, accountId);
      for (const table of ['sessions', 'known_devices', 'login_events', 'push_targets', 'push_notices', 'push_topic_notices', 'account_limits', 'ratings', 'farms']) {
        this.run(`DELETE FROM ${table} WHERE account_id = ?`, accountId);
      }
      this.run('DELETE FROM login_codes WHERE email = ?', account.email);
      this.run('DELETE FROM login_requests WHERE email = ?', account.email);
      this.run('UPDATE match_seats SET name = ? WHERE account_id = ?', ERASED_NICKNAME, accountId);
      // O e-mail some; o marcador não tem @, então nunca casa com um e-mail de entrada.
      this.run("UPDATE accounts SET email = ?, nickname = ?, avatar = '' WHERE id = ?", `excluida:${accountId}:${at}`, ERASED_NICKNAME, accountId);
    });
  }
}
