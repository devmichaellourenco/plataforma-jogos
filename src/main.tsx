import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one/400.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/800.css';
import { createServices, walletFor } from './app/services';
import { BarScene } from './games/common/BarScene';
import './games/common/table.css';
import { pokerKit } from './games/poker/kit';
import './games/poker/ui/poker.css';
import { sertaoKit } from './games/sertao/kit';
import './games/sertao/ui/sertao.css';
import { trucoKit, trucoMineiroKit } from './games/truco/kit';
import './games/truco/ui/truco.css';
import { OnlineClient, hasSavedSeat } from './platform/online/client';
import { setupApp } from './platform/pwa/install';
import { App } from './platform/ui/App';
import { AccountProvider, useAccount } from './platform/ui/account-context';
import './platform/ui/styles.css';
import { WalletProvider } from './platform/ui/wallet-context';

setupApp();

// Raiz de composição do site: quais jogos, qual carteira e como falar com o servidor.
const services = createServices();
const kits = [trucoKit, trucoMineiroKit, pokerKit];
/** Jogos que não são mesa: página própria. */
const pages = [sertaoKit];
const connect = () => new OnlineClient();
// Recarregou a página no meio de uma mesa online: volta para a mesma cadeira.
const resume = hasSavedSeat() ? connect() : null;

/** A carteira acompanha a conta: troca ao entrar e some ao sair. */
function Root() {
  const { me } = useAccount();
  const accountId = me?.account.id ?? null;
  const wallet = useMemo(() => walletFor(services, accountId), [accountId]);
  return <WalletProvider wallet={wallet}><App kits={kits} pages={pages} HomeArt={BarScene} connect={connect} resume={resume} /></WalletProvider>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><AccountProvider api={services.api}><Root /></AccountProvider></StrictMode>,
);
