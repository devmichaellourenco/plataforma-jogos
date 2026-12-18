import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LOGIN, cleanNickname, nicknameFromEmail } from '../../../src/platform/accounts/rules';
import { AccountService } from '../../../src/platform/accounts/service';
import { AccountError } from '../../../src/platform/accounts/types';
import { Ledger } from '../../../src/platform/ledger/ledger';
import { STARTER_BALANCE } from '../../../src/platform/wallet';
import { SqliteStore } from '../../../server/store';

/** Conta com relógio, sorteio e e-mail falsos: o teste vê o código mandado. */
function setup() {
  const store = new SqliteStore(':memory:');
  let now = Date.parse('2026-12-15T12:00:00Z');
  let n = 0;
  const sent: { email: string; code: string }[] = [];
  const notices: { email: string; device: string }[] = [];
  const ledger = new Ledger(store, () => now);
  const service = new AccountService({
    store,
    now: () => now,
    randomCode: () => String(123456 + n++).padStart(6, '0'),
    randomToken: () => `token-${n++}`,
    randomId: () => `acc-${n++}`,
    hash: (t) => createHash('sha256').update(t).digest('hex'),
    sendCode: async (email, code) => { sent.push({ email, code }); },
    sendNotice: async (email, notice) => { notices.push({ email, device: notice.device }); },
    onAccountCreated: (a) => ledger.grantStarter(a.id),
  });
  return {
    store, service, ledger, sent, notices,
    tick: (ms: number) => { now += ms; },
    lastCode: () => sent.at(-1)!.code,
  };
}

async function expectError(promise: Promise<unknown> | (() => unknown), code: string) {
  try {
    await (typeof promise === 'function' ? promise() : promise);
  } catch (err) {
    expect(err).toBeInstanceOf(AccountError);
    expect((err as AccountError).code).toBe(code);
    return err as AccountError;
  }
  throw new Error(`esperava o erro ${code}`);
}

describe('conta sem senha', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => { t = setup(); });

  it('e-mail que não sai vira erro claro (MAIL_FAILED), com a causa guardada para o log', async () => {
    const { store } = t;
    const failing = new AccountService({
      store, now: () => Date.parse('2026-12-15T12:00:00Z'), randomCode: () => '111111', randomToken: () => 'tk', randomId: () => 'id',
      hash: (x) => x, sendCode: async () => { throw new Error('Falha ao mandar e-mail: 403 recusado'); }, sendNotice: async () => {},
    });
    const err = await expectError(failing.requestCode('a@b.com', 'ip'), 'MAIL_FAILED');
    expect(err.message).toBe('Não consegui mandar o código para este e-mail agora. Tente de novo em alguns minutos.');
    expect((err.cause as Error).message).toContain('403');
  });

  it('primeira entrada cria a conta, abre a sessão e dá as boas-vindas uma vez', async () => {
    await t.service.requestCode('  Maria.Souza@Exemplo.com ', '1.1.1.1');
    expect(t.sent[0]!.email).toBe('maria.souza@exemplo.com');
    const first = t.service.verifyCode('maria.souza@exemplo.com', t.lastCode(), 'teste');
    expect(first.created).toBe(true);
    expect(first.account.nickname).toBe('maria souza');
    expect(t.service.session(first.token)?.id).toBe(first.account.id);
    expect(t.ledger.balance(first.account.id)).toBe(STARTER_BALANCE);

    t.tick(LOGIN.resendGapMs);
    await t.service.requestCode('maria.souza@exemplo.com', '1.1.1.1');
    const again = t.service.verifyCode('MARIA.SOUZA@exemplo.com', t.lastCode(), 'teste');
    expect(again.created).toBe(false);
    expect(again.account.id).toBe(first.account.id);
    expect(t.ledger.balance(first.account.id)).toBe(STARTER_BALANCE);
  });

  it('código errado conta tentativa; na quinta, o código é descartado', async () => {
    await t.service.requestCode('a@b.com', 'ip');
    const right = t.lastCode();
    for (let i = 1; i < LOGIN.codeAttempts; i++) {
      const err = await expectError(() => t.service.verifyCode('a@b.com', '000000', 'x'), 'INVALID_CODE');
      expect(err.message).toContain(String(LOGIN.codeAttempts - i));
    }
    await expectError(() => t.service.verifyCode('a@b.com', '000000', 'x'), 'INVALID_CODE');
    // Nem o código certo vale mais.
    await expectError(() => t.service.verifyCode('a@b.com', right, 'x'), 'INVALID_CODE');
  });

  it('código vence em 10 minutos e só vale uma vez', async () => {
    await t.service.requestCode('a@b.com', 'ip');
    t.tick(LOGIN.codeTtlMs);
    await expectError(() => t.service.verifyCode('a@b.com', t.lastCode(), 'x'), 'CODE_EXPIRED');

    t.tick(LOGIN.resendGapMs);
    await t.service.requestCode('a@b.com', 'ip');
    t.service.verifyCode('a@b.com', t.lastCode(), 'x');
    await expectError(() => t.service.verifyCode('a@b.com', t.lastCode(), 'x'), 'INVALID_CODE');
  });

  it('código novo só depois de 60 s, até 5 por hora por e-mail', async () => {
    await t.service.requestCode('a@b.com', 'ip');
    const soon = await expectError(t.service.requestCode('a@b.com', 'ip'), 'TOO_SOON');
    expect(soon.retryInMs).toBe(LOGIN.resendGapMs);
    for (let i = 1; i < LOGIN.perEmailPerHour; i++) {
      t.tick(LOGIN.resendGapMs);
      await t.service.requestCode('a@b.com', 'ip');
    }
    t.tick(LOGIN.resendGapMs);
    await expectError(t.service.requestCode('a@b.com', 'ip'), 'TOO_MANY');
    t.tick(60 * 60_000);
    await t.service.requestCode('a@b.com', 'ip');
  });

  it('no máximo 20 pedidos por hora do mesmo endereço de internet', async () => {
    for (let i = 0; i < LOGIN.perIpPerHour; i++) await t.service.requestCode(`p${i}@b.com`, '9.9.9.9');
    await expectError(t.service.requestCode('outro@b.com', '9.9.9.9'), 'TOO_MANY');
    await t.service.requestCode('outro@b.com', '8.8.8.8');
  });

  it('e-mail inválido é recusado antes de mandar código', async () => {
    await expectError(t.service.requestCode('sem-arroba', 'ip'), 'INVALID_EMAIL');
    expect(t.sent).toHaveLength(0);
  });

  it('sessão expira com 30 dias sem uso e se renova com o uso', async () => {
    await t.service.requestCode('a@b.com', 'ip');
    const { token } = t.service.verifyCode('a@b.com', t.lastCode(), 'x');
    t.tick(LOGIN.sessionIdleMs - 1000);
    expect(t.service.session(token)).not.toBeNull();
    t.tick(LOGIN.sessionIdleMs - 1000);
    expect(t.service.session(token)).not.toBeNull();
    t.tick(LOGIN.sessionIdleMs + 1);
    expect(t.service.session(token)).toBeNull();
  });

  it('sair encerra este aparelho; sair de todos encerra todos', async () => {
    const login = async () => {
      t.tick(LOGIN.resendGapMs);
      await t.service.requestCode('a@b.com', 'ip');
      return t.service.verifyCode('a@b.com', t.lastCode(), 'x').token;
    };
    const phone = await login();
    const laptop = await login();
    const tablet = await login();
    t.service.logout(phone);
    expect(t.service.session(phone)).toBeNull();
    expect(t.service.session(laptop)).not.toBeNull();
    t.service.logoutAll(laptop);
    expect(t.service.session(laptop)).toBeNull();
    expect(t.service.session(tablet)).toBeNull();
  });

  it('o banco guarda só o hash do código e do token', async () => {
    await t.service.requestCode('a@b.com', 'ip');
    const code = t.lastCode();
    expect(JSON.stringify(t.store.getLoginCode('a@b.com'))).not.toContain(code);
    const { token } = t.service.verifyCode('a@b.com', code, 'x');
    expect(t.store.findSession(token)).toBeNull();
  });

  it('apelido: 3 a 20 letras, números ou espaço', async () => {
    expect(cleanNickname('  Zé   da  Silva!! ')).toBe('Zé da Silva');
    expect(cleanNickname('ab')).toBeNull();
    expect(cleanNickname('<script>')).toBe('script');
    expect(cleanNickname('x'.repeat(21))).toBeNull();
    expect(nicknameFromEmail('jo@b.com')).toBe('Jogador');
    await t.service.requestCode('a@b.com', 'ip');
    const { account } = t.service.verifyCode('a@b.com', t.lastCode(), 'x');
    expect(t.service.rename(account.id, ' Tio Mil ').nickname).toBe('Tio Mil');
    await expectError(() => t.service.rename(account.id, '!!'), 'INVALID_NICKNAME');
  });
});

describe('aparelhos conectados', () => {
  const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

  async function enter(t: ReturnType<typeof setup>, ua: string) {
    await t.service.requestCode('ana@x.com', '1.1.1.1');
    const result = t.service.verifyCode('ana@x.com', t.lastCode(), ua, '1.1.1.1');
    t.tick(61_000);
    await Promise.resolve();
    return result;
  }

  it('avisa por e-mail ao entrar de um navegador novo, não na primeira entrada nem no mesmo navegador', async () => {
    const t = setup();
    await enter(t, CHROME);
    expect(t.notices).toEqual([]);
    await enter(t, CHROME);
    expect(t.notices).toEqual([]);
    await enter(t, IPHONE);
    expect(t.notices).toEqual([{ email: 'ana@x.com', device: 'Safari no iPhone' }]);
  });

  it('lista os aparelhos e desconecta um deles', async () => {
    const t = setup();
    const pc = await enter(t, CHROME);
    const phone = await enter(t, IPHONE);
    const list = t.service.devices(pc.token);
    expect(list.map((d) => [d.device, d.current])).toEqual([['Safari no iPhone', false], ['Chrome no Windows', true]]);
    t.service.revokeDevice(pc.token, list[0]!.id);
    expect(t.service.session(phone.token)).toBeNull();
    expect(t.service.session(pc.token)).not.toBeNull();
    // Id de outra conta ou inventado não faz nada.
    t.service.revokeDevice(pc.token, 'nao-existe');
    expect(t.service.devices(pc.token)).toHaveLength(1);
  });
});
