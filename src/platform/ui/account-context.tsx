import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AccountApi, Me } from '../accounts/client';

interface AccountContextValue {
  api: AccountApi;
  /** Quem entrou; null sem conta; undefined enquanto pergunta ao servidor. */
  me: Me | null | undefined;
  /** Relê perfil, saldo e estatísticas. */
  refresh: () => Promise<void>;
  /** Entrou: guarda o perfil que o servidor devolveu. */
  signedIn: (me: Me) => void;
  logout: (everywhere?: boolean) => Promise<void>;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function AccountProvider({ api, children }: { api: AccountApi; children: ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const refresh = useCallback(async () => {
    // Servidor fora do ar: segue sem conta (amistoso e partida guiada continuam).
    setMe(await api.me().catch(() => null));
  }, [api]);
  useEffect(() => {
    let alive = true;
    api.me().catch(() => null).then((m) => alive && setMe(m));
    return () => {
      alive = false;
    };
  }, [api]);
  const logout = useCallback(async (everywhere = false) => {
    await (everywhere ? api.logoutAll() : api.logout()).catch(() => undefined);
    setMe(null);
  }, [api]);
  const value = useMemo(() => ({ api, me, refresh, signedIn: setMe, logout }), [api, me, refresh, logout]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount fora do AccountProvider.');
  return ctx;
}
