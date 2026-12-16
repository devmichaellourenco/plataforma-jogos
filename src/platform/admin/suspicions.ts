/**
 * Painel de suspeitas: só aponta, nunca bloqueia. Pares que se encontram demais na mesa
 * paga, abandonos que favorecem o mesmo adversário e contas do mesmo endereço e navegador.
 */

export const SUSPICION = {
  windowMs: 30 * 24 * 60 * 60_000,
  /** Mesas pagas juntas para o par aparecer. */
  together: 3,
  /** Vezes que um abandonou e o outro venceu. */
  abandonWins: 2,
} as const;

export interface AdminStore {
  pairsTogether(since: string, min: number): { a: string; b: string; tables: number }[];
  abandonWins(since: string, min: number): { quit: string; won: string; times: number }[];
  sharedDevices(since: number): { ip: string; accounts: string[] }[];
  findAccount(id: string): { id: string; email: string; nickname: string } | null;
}

export interface AccountRef {
  id: string;
  nickname: string;
  email: string;
}

export interface SuspicionReport {
  since: string;
  pairs: { a: AccountRef; b: AccountRef; tables: number }[];
  abandons: { quit: AccountRef; won: AccountRef; times: number }[];
  devices: { ip: string; accounts: AccountRef[] }[];
}

export function suspicionReport(store: AdminStore, now: number): SuspicionReport {
  const ref = (id: string): AccountRef => {
    const a = store.findAccount(id);
    return { id, nickname: a?.nickname ?? '?', email: a?.email ?? '?' };
  };
  const sinceMs = now - SUSPICION.windowMs;
  const since = new Date(sinceMs).toISOString();
  return {
    since,
    pairs: store.pairsTogether(since, SUSPICION.together).map((p) => ({ a: ref(p.a), b: ref(p.b), tables: p.tables })),
    abandons: store.abandonWins(since, SUSPICION.abandonWins).map((p) => ({ quit: ref(p.quit), won: ref(p.won), times: p.times })),
    devices: store.sharedDevices(sinceMs).map((d) => ({ ip: d.ip, accounts: d.accounts.map(ref) })),
  };
}
