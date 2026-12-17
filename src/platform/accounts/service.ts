/**
 * Casos de uso da conta: pedir código, entrar, reconhecer a sessão, sair e trocar o apelido.
 */
import { LOGIN, cleanNickname, describeDevice, isValidEmail, nicknameFromEmail, normalizeEmail } from './rules';
import { AccountError, type Account, type AccountDeps, type Session } from './types';

/** Aparelho conectado, como o dono vê. */
export interface DeviceInfo {
  id: string;
  device: string;
  lastSeenAt: number;
  createdAt: number;
  current: boolean;
}

const HOUR = 60 * 60_000;

export class AccountService {
  constructor(private deps: AccountDeps) {}

  private codeHash(email: string, code: string): string {
    return this.deps.hash(`login:${email}:${code}`);
  }

  /** Manda um código para o e-mail. Não diz se a conta existe: entrar e criar são o mesmo passo. */
  async requestCode(rawEmail: string, ip: string): Promise<void> {
    const { store, now } = this.deps;
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) throw new AccountError('INVALID_EMAIL', 'Confira o e-mail.');
    const at = now();
    const last = store.lastLoginRequest(email);
    if (last !== null && at - last < LOGIN.resendGapMs) {
      const wait = LOGIN.resendGapMs - (at - last);
      throw new AccountError('TOO_SOON', `Espere ${Math.ceil(wait / 1000)} s para pedir outro código.`, wait);
    }
    if (store.countLoginRequests({ email }, at - HOUR) >= LOGIN.perEmailPerHour
      || store.countLoginRequests({ ip }, at - HOUR) >= LOGIN.perIpPerHour) {
      throw new AccountError('TOO_MANY', 'Muitos pedidos de código. Tente de novo daqui a uma hora.', HOUR);
    }
    const code = this.deps.randomCode();
    store.transaction(() => {
      store.logLoginRequest(email, ip, at);
      store.putLoginCode({ email, codeHash: this.codeHash(email, code), expiresAt: at + LOGIN.codeTtlMs, attempts: 0 });
    });
    try {
      await this.deps.sendCode(email, code);
    } catch (err) {
      // A causa (sem segredos) vai junto para o log do servidor; a pessoa recebe uma mensagem clara.
      throw new AccountError('MAIL_FAILED', 'Não consegui mandar o código para este e-mail agora. Tente de novo em alguns minutos.', undefined, err);
    }
  }

  /** Confere o código. Certo: abre a sessão (criando a conta na primeira vez) e devolve o token. */
  verifyCode(rawEmail: string, rawCode: string, userAgent: string, ip = ''): { token: string; account: Account; created: boolean } {
    const { store, now } = this.deps;
    const email = normalizeEmail(rawEmail);
    const code = rawCode.replace(/\D/g, '');
    const at = now();
    // Erros saem da transação como valor, não como exceção: a tentativa errada precisa ficar gravada.
    const result = store.transaction((): AccountError | { token: string; account: Account; created: boolean; newDevice: boolean } => {
      const pending = store.getLoginCode(email);
      if (!pending) return new AccountError('INVALID_CODE', 'Peça um código novo.');
      if (pending.expiresAt <= at) {
        store.deleteLoginCode(email);
        return new AccountError('CODE_EXPIRED', 'O código venceu. Peça outro.');
      }
      if (this.codeHash(email, code) !== pending.codeHash) {
        const attempts = pending.attempts + 1;
        if (attempts >= LOGIN.codeAttempts) {
          store.deleteLoginCode(email);
          return new AccountError('INVALID_CODE', 'Código errado. Peça um código novo.');
        }
        store.setLoginAttempts(email, attempts);
        const left = LOGIN.codeAttempts - attempts;
        return new AccountError('INVALID_CODE', `Código errado. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}.`);
      }
      store.deleteLoginCode(email);
      let account = store.findAccountByEmail(email);
      const created = account === null;
      if (!account) {
        account = { id: this.deps.randomId(), email, nickname: nicknameFromEmail(email), avatar: '', createdAt: new Date(at).toISOString() };
        store.createAccount(account);
        this.deps.onAccountCreated?.(account);
      }
      const token = this.deps.randomToken();
      const ua = userAgent.slice(0, 200);
      store.createSession({ tokenHash: this.tokenHash(token), accountId: account.id, createdAt: at, lastSeenAt: at, userAgent: ua, ip });
      const device = this.deviceHash(ua);
      const known = store.isKnownDevice(account.id, device);
      store.rememberDevice(account.id, device, at);
      store.logLogin(account.id, ip, device, at);
      return { token, account, created, newDevice: !known && !created };
    });
    if (result instanceof AccountError) throw result;
    // Aparelho novo numa conta que já existia: avisa por e-mail. Falha no aviso não impede a entrada.
    if (result.newDevice && this.deps.sendNotice) {
      this.deps.sendNotice(result.account.email, { device: describeDevice(userAgent), at }).catch(() => undefined);
    }
    return { token: result.token, account: result.account, created: result.created };
  }

  /** Identifica o navegador (não a pessoa): hash do user agent. */
  deviceHash(userAgent: string): string {
    return this.deps.hash(`device:${userAgent.slice(0, 200)}`).slice(0, 32);
  }

  private publicId(session: Session): string {
    return session.tokenHash.slice(0, 16);
  }

  /** Aparelhos conectados desta conta, o atual marcado. */
  devices(token: string): DeviceInfo[] {
    const current = this.deps.store.findSession(this.tokenHash(token));
    if (!current) return [];
    return this.deps.store.listSessions(current.accountId).map((s) => ({
      id: this.publicId(s), device: describeDevice(s.userAgent), lastSeenAt: s.lastSeenAt, createdAt: s.createdAt,
      current: s.tokenHash === current.tokenHash,
    }));
  }

  /** Desconecta um aparelho da própria conta. */
  revokeDevice(token: string, id: string): void {
    const current = this.deps.store.findSession(this.tokenHash(token));
    if (!current) return;
    const target = this.deps.store.listSessions(current.accountId).find((s) => this.publicId(s) === id);
    if (target) this.deps.store.deleteSession(target.tokenHash);
  }

  private tokenHash(token: string): string {
    return this.deps.hash(`session:${token}`);
  }

  /** De quem é este token. Sessão parada há mais de 30 dias expira. */
  session(token: string | null | undefined): Account | null {
    if (!token) return null;
    const { store, now } = this.deps;
    const hash = this.tokenHash(token);
    const session = store.findSession(hash);
    if (!session) return null;
    const at = now();
    if (at - session.lastSeenAt > LOGIN.sessionIdleMs) {
      store.deleteSession(hash);
      return null;
    }
    // Grava o uso no máximo uma vez por minuto: cada pedido não precisa escrever no banco.
    if (at - session.lastSeenAt > 60_000) store.touchSession(hash, at);
    return store.findAccount(session.accountId);
  }

  logout(token: string): void {
    this.deps.store.deleteSession(this.tokenHash(token));
  }

  /** Sai de todos os aparelhos desta conta. */
  logoutAll(token: string): void {
    const session = this.deps.store.findSession(this.tokenHash(token));
    if (session) this.deps.store.deleteSessions(session.accountId);
  }

  rename(accountId: string, nickname: string): Account {
    const clean = cleanNickname(nickname);
    if (!clean) throw new AccountError('INVALID_NICKNAME', 'O apelido precisa de 3 a 20 letras ou números.');
    this.deps.store.setNickname(accountId, clean);
    return this.deps.store.findAccount(accountId)!;
  }

  /** Escolhe o avatar entre os que o jogo oferece; '' volta ao desenho padrão. */
  setAvatar(accountId: string, avatar: string): Account {
    if (avatar !== '' && !(this.deps.avatars ?? []).includes(avatar)) throw new AccountError('INVALID_AVATAR', 'Escolha um dos avatares da lista.');
    this.deps.store.setAvatar(accountId, avatar);
    return this.deps.store.findAccount(accountId)!;
  }
}
