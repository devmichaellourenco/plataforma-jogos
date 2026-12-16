import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { WalletService } from '../wallet';

interface WalletContextValue {
  /** null: sem carteira (não entrou na conta, E14). */
  wallet: WalletService | null;
  /** Fichas; null enquanto carrega ou sem carteira. */
  balance: number | null;
  refresh: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ wallet, children }: { wallet: WalletService | null; children: ReactNode }) {
  const [loaded, setLoaded] = useState<{ wallet: WalletService; balance: number } | null>(null);
  const refresh = useCallback(async () => {
    if (wallet) setLoaded({ wallet, balance: await wallet.getBalance() });
  }, [wallet]);
  useEffect(() => {
    if (!wallet) return;
    let alive = true;
    wallet.getBalance().then((b) => alive && setLoaded({ wallet, balance: b })).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [wallet]);
  // Saldo de outra carteira (trocou de conta) não aparece nem por um instante.
  const balance = wallet && loaded?.wallet === wallet ? loaded.balance : null;
  const value = useMemo(
    () => ({ wallet, balance, refresh }),
    [wallet, balance, refresh],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet fora do WalletProvider.');
  return ctx;
}

/** Para telas que só abrem com carteira (extrato). */
export function useOpenWallet(): WalletContextValue & { wallet: WalletService } {
  const ctx = useWallet();
  if (!ctx.wallet) throw new Error('Tela de carteira aberta sem carteira.');
  return ctx as WalletContextValue & { wallet: WalletService };
}
