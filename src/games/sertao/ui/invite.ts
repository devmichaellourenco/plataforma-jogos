/**
 * Convite para a vizinhança do Sertão Fértil: `?jogo=sertao&convite=<conta de quem chamou>`.
 * Quem abre o link pode ainda não ter entrado na conta: o convite fica guardado no aparelho
 * até a roça abrir, e só então vai para o servidor.
 */
const KEY = 'sertao-convite';
const PARAM = 'convite';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Guarda o convite do endereço (se houver) e tira ele do endereço, para não ser usado de novo. */
export function captureInvite(): void {
  if (typeof location === 'undefined') return;
  const url = new URL(location.href);
  const code = url.searchParams.get(PARAM);
  if (code === null) return;
  if (/^[\w-]{1,64}$/.test(code)) storage()?.setItem(KEY, code);
  url.searchParams.delete(PARAM);
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}

/** Convite à espera de ser aceito, se houver. */
export const pendingInvite = (): string | null => storage()?.getItem(KEY) ?? null;

export const clearInvite = (): void => storage()?.removeItem(KEY);

/** Texto para mandar a um amigo, com o link que faz dele vizinho de `accountId`. */
export const inviteText = (accountId: string): string =>
  `Vem plantar comigo no Sertão Fértil, a roça do Pé de Mesa! Toque no link para a sua roça ficar vizinha da minha: ${location.origin}/?jogo=sertao&${PARAM}=${encodeURIComponent(accountId)}`;
