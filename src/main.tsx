import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one/400.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/800.css';
import { createServices, walletFor } from './app/services';
import { pokerKit } from './games/poker/kit';
import './games/poker/ui/poker.css';
import { trucoKit } from './games/truco/kit';
import './games/truco/ui/truco.css';
import { OnlineClient, savedSeatGame, serverUrl } from './platform/online/client';
import { setupApp } from './platform/pwa/install';
import { App } from './platform/ui/App';
import { AccountProvider, useAccount } from './platform/ui/account-context';
import type { AnyGameKit } from './platform/ui/game-ui';
import './platform/ui/styles.css';
import { WalletProvider } from './platform/ui/wallet-context';

setupApp();

// Raiz de composição do site: quais jogos, qual carteira e como falar com o servidor.
const services = createServices();
const GAMES: readonly AnyGameKit[] = [trucoKit, pokerKit];
const GAME_KEY = 'pedemesa.jogo';
const kitOf = (id: string | null) => GAMES.find((k) => k.module.id === id);

// Recarregou a página no meio de uma mesa online: volta para a mesma cadeira, no jogo dela.
// Cadeira guardada antes de haver vários jogos não diz o jogo: é do primeiro.
const seatGame = savedSeatGame();
const resumeKit = seatGame === null ? null : kitOf(seatGame) ?? GAMES[0]!;
const resume = resumeKit && new OnlineClient(serverUrl(resumeKit.module.id), resumeKit.module.id);

/** Jogo do salão: o da mesa para voltar, o do convite (`?jogo=poker`), o último escolhido ou o primeiro. */
function firstGame(): AnyGameKit {
  return resumeKit ?? kitOf(new URLSearchParams(location.search).get('jogo')) ?? kitOf(localStorage.getItem(GAME_KEY)) ?? GAMES[0]!;
}

/** A carteira acompanha a conta: troca ao entrar e some ao sair. */
function Root() {
  const { me } = useAccount();
  const accountId = me?.account.id ?? null;
  const wallet = useMemo(() => walletFor(services, accountId), [accountId]);
  const [kit, setKit] = useState(firstGame);
  // A cadeira guardada vale só para a primeira tela: trocar de jogo começa do salão.
  const [resuming, setResuming] = useState(resume);
  const connect = useMemo(() => () => new OnlineClient(serverUrl(kit.module.id), kit.module.id), [kit]);

  function pick(gameId: string) {
    const next = kitOf(gameId);
    if (!next) return;
    localStorage.setItem(GAME_KEY, gameId);
    // O convite e a sala chamada eram do jogo anterior.
    history.replaceState(null, '', `${location.pathname}?jogo=${gameId}`);
    setResuming(null);
    setKit(next);
  }

  return (
    <WalletProvider wallet={wallet}>
      <App key={kit.module.id} kit={kit} games={GAMES} onPickGame={pick} connect={connect} resume={resuming} />
    </WalletProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><AccountProvider api={services.api}><Root /></AccountProvider></StrictMode>,
);
