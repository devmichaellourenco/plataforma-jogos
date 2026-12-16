/**
 * Números e formatos da conta. Espelham a tabela de parâmetros do GDD.
 */

export const LOGIN = {
  /** Tamanho do código mandado por e-mail. */
  codeDigits: 6,
  /** Quanto tempo o código vale. */
  codeTtlMs: 10 * 60_000,
  /** Tentativas erradas até o código ser descartado. */
  codeAttempts: 5,
  /** Intervalo mínimo entre dois códigos para o mesmo e-mail. */
  resendGapMs: 60_000,
  /** Códigos por hora para o mesmo e-mail. */
  perEmailPerHour: 5,
  /** Pedidos de código por hora do mesmo endereço de internet. */
  perIpPerHour: 20,
  /** Sessão sem uso por este tempo expira. */
  sessionIdleMs: 30 * 24 * 60 * 60_000,
} as const;

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 20;

/** E-mail em minúsculas e sem espaços: a mesma pessoa sempre cai na mesma conta. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Formato básico de e-mail. Quem confirma que ele existe é o código. */
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Apelido limpo: letras (com acento), números e espaço, de 3 a 20 caracteres.
 * Devolve null se não der para aproveitar.
 */
export function cleanNickname(nickname: string): string | null {
  const clean = nickname.normalize('NFC').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
  return clean.length >= NICKNAME_MIN && clean.length <= NICKNAME_MAX ? clean : null;
}

/** Apelido inicial a partir do e-mail: "maria.souza@..." vira "maria souza". */
export function nicknameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const guess = cleanNickname(local.replace(/[._\-+]+/g, ' ').slice(0, NICKNAME_MAX));
  return guess ?? 'Jogador';
}

/** Nome curto do aparelho pelo navegador: "Chrome no Android", "Safari no iPhone"... */
export function describeDevice(userAgent: string): string {
  const ua = userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const system = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'sistema desconhecido';
  return `${browser} no ${system}`;
}
