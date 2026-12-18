import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import { startFriendlyMatch, type Match } from '../match/match';
import type { OnlineClient } from '../online/client';
import { notifyHidden } from '../pwa/push';
import { LoginModal, ProfilePanel } from './Account';
import { AdminPanel } from './Admin';
import { Home } from './Home';
import { AvatarProvider, PlayerAvatar } from './Avatar';
import { InstallButton } from './Install';
import { Lobby } from './Lobby';
import { LocalTable } from './LocalTable';
import { OnlineRoom, useOnlineState } from './Online';
import { ChipIcon, SoundIcon, UserIcon } from './Pieces';
import { PrivacyPolicy } from './Privacy';
import { HowItWorks, TermsOfUse, legalDocFromUrl, type LegalDoc } from './Legal';
import { ReplayView } from './Replay';
import { WalletPanel } from './WalletPanel';
import { useAccount } from './account-context';
import type { AnyGameKit, PageKit } from './game-ui';
import { play, setMuted, useMuted } from './sound';
import { useWallet } from './wallet-context';

export type OnlineIntent =
  /** Mesa com amigos, com o tamanho escolhido. */
  | { kind: 'create'; game: string; players: number }
  /** O código já diz o jogo da mesa. */
  | { kind: 'join'; code: string }
  /** Fila da mesa de fichas. */
  | { kind: 'queue'; game: string; roomId: string; players: number };

/**
 * A página que o endereço pede: a de um jogo (`?jogo=poker`) ou, sem jogo, a página inicial (null).
 * Com um jogo só no site, não há página inicial. Convite (`?mesa=`) e chamado para a fila (`?sala=`)
 * sem jogo no endereço caem no primeiro jogo (links antigos).
 */
function gameFromUrl(kits: AnyGameKit[], pages: PageKit[]): string | null {
  const ids = kits.map((k) => k.module.id);
  const query = new URLSearchParams(location.search);
  const asked = query.get('jogo');
  if (asked && (ids.includes(asked) || pages.some((p) => p.id === asked))) return asked;
  if ((kits.length === 1 && pages.length === 0) || query.has('mesa') || query.has('sala')) return ids[0]!;
  return null;
}

/** Endereço da página: a do jogo ou a inicial. */
const urlFor = (gameId: string | null) => (gameId ? `${location.pathname}?jogo=${encodeURIComponent(gameId)}` : location.pathname);

const NO_PAGES: PageKit[] = [];

/** Semente da partida. `crypto.randomUUID` não existe em http:// pela rede local (celular no mesmo Wi-Fi). */
const newSeed = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('-');

/**
 * A casca do site, igual para qualquer jogo: topo, salão, partida contra robôs, mesa online,
 * abandono e fichas. Os jogos chegam prontos em `kits`; a conexão online, por `connect`.
 */
export function App({ kits, pages = NO_PAGES, connect, resume = null, HomeArt }: {
  kits: AnyGameKit[];
  /** Jogos que não são mesa: só página própria e cartão na página inicial. */
  pages?: PageKit[];
  /** Ilustração da página inicial. */
  HomeArt?: ComponentType;
  connect: () => OnlineClient;
  /** Conexão já aberta ao carregar (recarregou a página no meio de uma mesa online). */
  resume?: OnlineClient | null;
}) {
  /** Jogo da página aberta; null na página inicial. */
  const [gameId, setGameIdState] = useState(() => gameFromUrl(kits, pages));
  /** Abre a página de um jogo (ou a inicial, com null), guardando no histórico: o "voltar" do navegador funciona. */
  const openPage = (id: string | null) => {
    history.pushState(null, '', urlFor(id));
    setGameIdState(id);
    window.scrollTo(0, 0);
  };
  // Voltar e avançar do navegador trocam a página.
  useEffect(() => {
    const onPop = () => setGameIdState(gameFromUrl(kits, pages));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [kits, pages]);
  const page = pages.find((p) => p.id === gameId);
  const single = kits.length === 1 && pages.length === 0;
  const kitOf = (id: string | undefined) => kits.find((k) => k.module.id === id);
  const { wallet, balance, refresh: refreshWallet } = useWallet();
  const { me, refresh: refreshAccount } = useAccount();
  /** Entrar na conta aberto, com o motivo (ou '' sem motivo). */
  const [login, setLogin] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [replayId, setReplayId] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(() => new URLSearchParams(location.search).has('painel'));
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(() => legalDocFromUrl(location.search));
  const privacyOpen = legalDoc !== null;
  const [match, setMatch] = useState<Match | null>(null);
  /** Espaço do topo que uma página pode preencher (saldos do jogo dela). */
  const [topbarSlot, setTopbarSlot] = useState<HTMLElement | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [online, setOnline] = useState<OnlineClient | null>(resume);
  const onlineState = useOnlineState(online);
  // O jogo na tela: o da partida em andamento, o da mesa online ou o escolhido no salão.
  const kit = (match && kitOf(match.gameId)) || kitOf(onlineState?.room?.gameId ?? onlineState?.queue?.gameId) || kitOf(gameId ?? undefined) || kits[0]!;
  const { module: game, ui } = kit;
  const onlineStarted = !!onlineState?.room?.started;
  const onlineOver = !!onlineState?.over;
  const playing = (match !== null && !game.outcome(match.state).over) || (onlineStarted && !onlineOver);
  const inGame = match !== null || onlineStarted || replayId !== null;
  const rankedStarted = onlineStarted && onlineState?.room?.mode === 'ranked';
  // A página própria de um jogo (ex.: a roça) está na tela, sem nada por cima dela.
  const pageShown = !inGame && !online && !privacyOpen && !(adminOpen && me) ? page : undefined;
  const muted = useMuted();
  // Página cheia em tela estreita: som e instalar vão para um menu, e o topo fica só com saldos e conta.
  const compactBar = useMedia('(max-width: 480px)') && !!pageShown?.fullscreen;

  // A mesa de fichas formou enquanto a pessoa olhava outra aba: chama de volta.
  useEffect(() => {
    if (rankedStarted) void notifyHidden('Pé de Mesa: sua mesa começou', 'O adversário chegou. Volte para jogar.');
  }, [rankedStarted]);

  // Partida online terminou: o servidor já pagou o prêmio e contou a partida.
  useEffect(() => {
    if (!onlineOver) return;
    void refreshWallet();
    void refreshAccount();
  }, [onlineOver, refreshWallet, refreshAccount]);

  function goOnline(intent: OnlineIntent, name: string) {
    const client = connect();
    // O convite já foi usado: tira o código do endereço.
    if (location.search !== new URL(urlFor(gameId), location.href).search) history.replaceState(null, '', urlFor(gameId));
    if (intent.kind === 'create') client.create(name, intent.players, intent.game);
    else if (intent.kind === 'join') client.join(intent.code, name);
    else client.queueFor(intent.game, intent.roomId, intent.players);
    setOnline(client);
  }

  function exitOnline() {
    online?.leave();
    online?.close();
    setOnline(null);
  }

  const startLocal = useCallback((target: AnyGameKit, humanName: string, botCount: number) => {
    setMatch(startFriendlyMatch(target.module, { humanName, botCount, seed: newSeed() }));
  }, []);

  function abandon() {
    if (online) exitOnline();
    setLeaving(false);
    setMatch(null);
  }

  /** Fecha privacidade ou painel: o endereço volta para a página em que estava. */
  const home = () => history.replaceState(null, '', urlFor(gameId));
  const closeLegal = () => { home(); setLegalDoc(null); };

  return (
    <AvatarProvider Avatar={ui.Avatar} avatars={ui.avatars}>
      <div className={`app ${inGame ? 'in-game' : ''} ${pageShown?.fullscreen ? 'page-full' : ''}`}>
        <header className="topbar">
          <div className="bar">
            {inGame || single ? <ui.Logo compact={inGame} /> : (
              <a className="logo-link" href="/" aria-label="Pé de Mesa: página inicial" onClick={(e) => { e.preventDefault(); play('tap'); openPage(null); }}>
                <ui.Logo />
              </a>
            )}
            {playing && <button type="button" className="quiet" onClick={() => { play('tap'); setLeaving(true); }}>Abandonar</button>}
            <span className="grow" />
            {!inGame && <>
              {pageShown?.ownsTopbar && <span className="topbar-slot" ref={setTopbarSlot} />}
              {wallet && !pageShown?.ownsTopbar && (
                <button type="button" className="quiet" data-testid="balance" title="Suas fichas" onClick={() => setWalletOpen(true)}>
                  <ChipIcon /> {balance === null ? '...' : balance.toLocaleString('pt-BR')}
                </button>
              )}
              {me ? (
                <button type="button" className="quiet" data-testid="account" title="Seu perfil" onClick={() => { play('tap'); setProfileOpen(true); }}>
                  <PlayerAvatar id={me.account.avatar} size={30} /> <span className="nick">{me.account.nickname}</span>
                </button>
              ) : me === null && (
                <button type="button" className="quiet" data-testid="login" onClick={() => { play('tap'); setLogin(''); }}><UserIcon /> Entrar</button>
              )}
              {!compactBar && <InstallButton />}
            </>}
            {compactBar ? <BarMenu muted={muted} /> : (
              <button type="button" className="quiet icon" aria-pressed={muted} aria-label={muted ? 'Ligar som' : 'Desligar som'} onClick={() => setMuted(!muted)}>
                <SoundIcon muted={muted} />
              </button>
            )}
          </div>
          {!inGame && !pageShown?.fullscreen && <div className="awning" aria-hidden="true" />}
        </header>
        {match ? (
          <LocalTable kit={kit} match={match} onChange={setMatch} onLeave={() => setMatch(null)} onRematch={() => startLocal(kit, match.seats[0]!.name, match.seats.length - 1)} />
        ) : replayId ? (
          <ReplayView kits={kits} matchId={replayId} onClose={() => setReplayId(null)} />
        ) : legalDoc === 'privacidade' ? (
          <PrivacyPolicy title="Pé de Mesa" extra={pages.flatMap((p) => p.legal?.privacy ?? [])} onClose={closeLegal} />
        ) : legalDoc === 'termos' ? (
          <TermsOfUse title="Pé de Mesa" games={[...kits.map((k) => ({ title: k.module.title })), ...pages]} onClose={closeLegal} />
        ) : legalDoc === 'como-funciona' ? (
          <HowItWorks title="Pé de Mesa" games={[...kits.map((k) => ({ id: k.module.id, title: k.module.title, tagline: k.ui.tagline })), ...pages]} onClose={closeLegal} />
        ) : adminOpen && me ? (
          <AdminPanel onClose={() => { home(); setAdminOpen(false); }} />
        ) : online && onlineState ? (
          <OnlineRoom kit={kit} client={online} state={onlineState} onExit={exitOnline} />
        ) : (
          gameId === null ? <Home kits={kits} pages={pages} Art={HomeArt} onGame={openPage} /> :
          page ? <page.Page key={page.id} onHome={() => openPage(null)} onLogin={setLogin} topbarSlot={pageShown?.ownsTopbar ? topbarSlot : null} /> :
          <Lobby key={kit.module.id} kit={kit} onHome={single ? undefined : () => openPage(null)} onLocal={(name, bots) => startLocal(kit, name, bots)} onOnline={goOnline} onLogin={setLogin} />
        )}
        {leaving && playing && (
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="leave-title">
            <div className="modal">
              <h2 id="leave-title">Abandonar a partida?</h2>
              <p>{match ? 'A partida acaba aqui e você volta ao salão.' : 'Um robô assume o seu lugar e joga até o fim. Você não volta para esta partida.'}</p>
              {rankedStarted && <p className="message">A sua entrada não volta e você não recebe o prêmio.</p>}
              <div className="row">
                <button type="button" className="primary" autoFocus onClick={() => setLeaving(false)}>Continuar jogando</button>
                <button type="button" className="danger" onClick={abandon}>Abandonar</button>
              </div>
            </div>
          </div>
        )}
        {login !== null && !me && <LoginModal reason={login || undefined} onClose={() => setLogin(null)} />}
        {profileOpen && me && <ProfilePanel onClose={() => setProfileOpen(false)} onWallet={() => { setProfileOpen(false); setWalletOpen(true); }}
          onReplay={(id) => { setProfileOpen(false); setReplayId(id); }} gameTitle={(id) => kitOf(id)?.module.title ?? ''} onPrivacy={() => { setProfileOpen(false); setLegalDoc('privacidade'); }} onTerms={() => { setProfileOpen(false); setLegalDoc('termos'); }} />}
        {walletOpen && wallet && <WalletPanel onClose={() => setWalletOpen(false)} />}
      </div>
    </AvatarProvider>
  );
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (fn) => {
      const mq = matchMedia(query);
      mq.addEventListener('change', fn);
      return () => mq.removeEventListener('change', fn);
    },
    () => matchMedia(query).matches,
  );
}

/** Menu "mais" do topo em tela estreita: som e instalar. */
function BarMenu({ muted }: { muted: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!(e.target as Element).closest?.('.bar-menu')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="bar-menu">
      <button type="button" className="quiet icon" aria-expanded={open} aria-label="Mais opções" onClick={() => { play('tap'); setOpen(!open); }}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g fill="currentColor"><circle cx="12" cy="5" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="12" cy="19" r="2.2" /></g></svg>
      </button>
      {open && (
        <span className="bar-menu-list" role="group" aria-label="Mais opções">
          <button type="button" aria-pressed={muted} onClick={() => setMuted(!muted)}><SoundIcon muted={muted} /> {muted ? 'Ligar o som' : 'Desligar o som'}</button>
          <span className="bar-menu-install"><InstallButton /> <small>Instalar o jogo</small></span>
        </span>
      )}
    </span>
  );
}
