/**
 * Contas: tipos e portas. Os casos de uso (`service.ts`) não conhecem banco,
 * e-mail, relógio nem criptografia: recebem tudo por estas interfaces. O servidor liga
 * as implementações de verdade (SQLite, provedor de e-mail, node:crypto).
 */

export interface Account {
  id: string;
  email: string;
  nickname: string;
  /** Id do avatar escolhido; '' enquanto não escolheu. */
  avatar: string;
  createdAt: string;
}

/** Código de entrada pendente. Só o hash do código é guardado. */
export interface LoginCode {
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

/** Sessão aberta num aparelho. Só o hash do token é guardado. */
export interface Session {
  tokenHash: string;
  accountId: string;
  createdAt: number;
  lastSeenAt: number;
  userAgent: string;
  /** Endereço de internet na entrada. */
  ip: string;
}

/** Aviso de entrada por aparelho novo. */
export interface DeviceNotice {
  /** Ex.: "Chrome no Windows". */
  device: string;
  at: number;
}

export interface AccountStore {
  /** Roda tudo de uma vez: ou grava tudo, ou nada. */
  transaction<T>(fn: () => T): T;

  findAccountByEmail(email: string): Account | null;
  findAccount(id: string): Account | null;
  createAccount(account: Account): void;
  setNickname(id: string, nickname: string): void;
  setAvatar(id: string, avatar: string): void;

  getLoginCode(email: string): LoginCode | null;
  putLoginCode(code: LoginCode): void;
  setLoginAttempts(email: string, attempts: number): void;
  deleteLoginCode(email: string): void;
  /** Registra um pedido de código (limite por e-mail e por endereço). */
  logLoginRequest(email: string, ip: string, at: number): void;
  countLoginRequests(by: { email: string } | { ip: string }, since: number): number;
  /** Quando foi o último pedido de código para este e-mail. */
  lastLoginRequest(email: string): number | null;

  createSession(session: Session): void;
  listSessions(accountId: string): Session[];
  /** A conta já entrou deste navegador alguma vez? */
  isKnownDevice(accountId: string, deviceHash: string): boolean;
  rememberDevice(accountId: string, deviceHash: string, at: number): void;
  /** Histórico de entradas (painel de suspeitas, E26). */
  logLogin(accountId: string, ip: string, deviceHash: string, at: number): void;
  findSession(tokenHash: string): Session | null;
  touchSession(tokenHash: string, at: number): void;
  deleteSession(tokenHash: string): void;
  deleteSessions(accountId: string): void;
}

/** O que os casos de uso precisam de fora: relógio, sorteio, hash e e-mail. */
export interface AccountDeps {
  store: AccountStore;
  now: () => number;
  /** Código numérico de `LOGIN.codeDigits` dígitos, sorteado com segurança. */
  randomCode: () => string;
  /** Token de sessão longo e imprevisível. */
  randomToken: () => string;
  randomId: () => string;
  /** Hash de mão única (SHA-256). */
  hash: (text: string) => string;
  /** Manda o código para o e-mail. */
  sendCode: (email: string, code: string) => Promise<void>;
  /** Avisa por e-mail a entrada de um aparelho novo. */
  sendNotice?: (email: string, notice: DeviceNotice) => Promise<void>;
  /** Avatares que o jogo oferece. */
  avatars?: readonly string[];
  /** Conta acabou de nascer (dentro da mesma transação): ex., boas-vindas. */
  onAccountCreated?: (account: Account) => void;
}

export type AccountErrorCode =
  | 'INVALID_EMAIL'
  | 'MAIL_FAILED'
  | 'TOO_SOON'
  | 'TOO_MANY'
  | 'INVALID_CODE'
  | 'CODE_EXPIRED'
  | 'INVALID_NICKNAME'
  | 'INVALID_AVATAR';

export class AccountError extends Error {
  readonly code: AccountErrorCode;
  /** Quando dá para tentar de novo (TOO_SOON, TOO_MANY). */
  readonly retryInMs: number | undefined;
  constructor(code: AccountErrorCode, message: string, retryInMs?: number, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'AccountError';
    this.code = code;
    this.retryInMs = retryInMs;
  }
}
