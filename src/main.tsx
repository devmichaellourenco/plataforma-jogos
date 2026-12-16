import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one/400.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/800.css';
import { createServices, walletFor } from './app/services';
import type { Action, PlayerView } from './games/truco/engine';
import { trucoKit } from './games/truco/kit';
import './games/truco/ui/truco.css';
import { OnlineClient, hasSavedSeat } from './platform/online/client';
import { setupApp } from './platform/pwa/install';
import { App } from './platform/ui/App';
import { AccountProvider, useAccount } from './platform/ui/account-context';
import './platform/ui/styles.css';
import { WalletProvider } from './platform/ui/wallet-context';

setupApp();

// Raiz de composição do site: qual jogo, qual carteira e como falar com o servidor.
const services = createServices();
const connect = () => new OnlineClient<Action, PlayerView>();
// Recarregou a página no meio de uma mesa online: volta para a mesma cadeira.
const resume = hasSavedSeat() ? connect() : null;

/** A carteira acompanha a conta: troca ao entrar e some ao sair. */
function Root() {
  const { me } = useAccount();
  const accountId = me?.account.id ?? null;
  const wallet = useMemo(() => walletFor(services, accountId), [accountId]);
  return <WalletProvider wallet={wallet}><App kit={trucoKit} connect={connect} resume={resume} /></WalletProvider>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><AccountProvider api={services.api}><Root /></AccountProvider></StrictMode>,
);
