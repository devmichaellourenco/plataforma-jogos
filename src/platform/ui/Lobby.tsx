import { useEffect, useState } from 'react';
import { formatsOf, type AnyGameModule, type GameAction } from '../core/game';
import { CODE_LENGTH, normalizeCode } from '../online/protocol';
import { disablePush, enablePush, pushState, type PushState } from '../pwa/push';
import { DEFAULT_ROOM_ID, ROOMS, findRoom, prizeFor } from '../wallet';
import type { OnlineIntent } from './App';
import { WeekStrip } from './Progress';
import { useAccount } from './account-context';
import { chips } from './format';
import type { GameKit } from './game-ui';
import { play } from './sound';
import { useWallet } from './wallet-context';

type Mode = 'bots' | 'friends' | 'chips';
const MODES: { mode: Mode; title: string }[] = [
  { mode: 'bots', title: 'Contra robô' }, { mode: 'friends', title: 'Com amigos' }, { mode: 'chips', title: 'Valendo fichas' },
];
const NAME_KEY = 'pedemesa.nome';

/** Salão: a arte do jogo e o balcão onde se escolhe como jogar. */
export function Lobby<S, A extends GameAction, V>({ kit, games = [kit.module], onGame, onLocal, onOnline, onLogin }: {
  /** O jogo escolhido. */
  kit: GameKit<S, A, V>;
  /** Todos os jogos do site, para escolher; com um só, não há escolha. */
  games?: AnyGameModule[];
  onGame?: (gameId: string) => void;
  onLocal: (name: string, botCount: number) => void;
  onOnline: (intent: OnlineIntent, name: string) => void;
  /** Abre a entrada na conta, dizendo por quê. */
  onLogin: (reason: string) => void;
}) {
  const { module: game, ui } = kit;
  const { balance } = useWallet();
  const { me, api } = useAccount();
  /** Código do convite (`?mesa=ABCDE`) ou chamado para uma sala (`?sala=balcao`). */
  const [invite] = useState(() => normalizeCode(new URLSearchParams(location.search).get('mesa') ?? ''));
  const [called] = useState(() => findRoom(new URLSearchParams(location.search).get('sala') ?? '')?.id);
  const invited = invite.length === CODE_LENGTH;
  const [mode, setMode] = useState<Mode>(invited ? 'friends' : called ? 'chips' : 'bots');
  const [name, setNameState] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [code, setCode] = useState(invite);
  const [roomId, setRoomId] = useState(called ?? DEFAULT_ROOM_ID);
  const [waiting, setWaiting] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState<PushState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formats = formatsOf(game);
  /** Tamanho da mesa: o do convite para a sala (`&jogadores=4`) ou o menor. */
  const [players, setPlayers] = useState(() => {
    const asked = Number(new URLSearchParams(location.search).get('jogadores'));
    return formats.some((f) => f.players === asked) ? asked : formats[0]!.players;
  });
  // Trocou de jogo e o novo não tem esse tamanho: vale o menor dele.
  const format = formats.find((f) => f.players === players) ?? formats[0]!;
  const size = format.players;
  const team = format.winners > 1;
  const room = findRoom(roomId)!;
  const who = name.trim() || 'Visitante';
  const setName = (value: string) => {
    setNameState(value);
    localStorage.setItem(NAME_KEY, value);
  };

  // Com as mesas de fichas na tela, pergunta a cada 5 s quantos esperam em cada uma.
  useEffect(() => {
    if (mode !== 'chips') return;
    let alive = true;
    const load = () => api.queues().then((w) => alive && setWaiting(w)).catch(() => undefined);
    void load();
    const timer = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [mode, api]);

  const signedIn = !!me;
  useEffect(() => {
    if (mode !== 'chips' || !signedIn) return;
    let alive = true;
    pushState(api).then((s) => alive && setNotice(s)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [mode, signedIn, api]);

  async function toggleNotice() {
    play('tap');
    try {
      setNotice(notice === 'on' ? await disablePush(api) : await enablePush(api));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const nameField = (
    <label>Seu nome na mesa
      <input value={name} placeholder="Visitante" maxLength={20} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
    </label>
  );

  return (
    <main className="lobby">
      <div className="hero">
        <div className="welcome"><h1>Puxa a cadeira que a mesa é sua</h1><p>{games.length > 1 ? `${games.slice(0, -1).map((g) => g.title).join(', ')} e ${games.at(-1)!.title}` : game.title} direto no navegador, contra a turma do bar ou com os amigos.</p></div>
        <div className="scene"><ui.Hero /></div>
        <section className="ticket" aria-label="Como você quer jogar">
          {games.length > 1 && !invited ? (
            <div className="segmented games" role="radiogroup" aria-label="Jogo">
              {games.map((g) => (
                <button key={g.id} type="button" role="radio" aria-checked={g.id === game.id} onClick={() => { play('tap'); onGame?.(g.id); setError(null); }}>{g.title}</button>
              ))}
            </div>
          ) : <h2>{invited ? 'Convite para a mesa' : game.title}</h2>}
          <div className="segmented" role="radiogroup" aria-label="Tipo de mesa">
            {MODES.map((m) => (
              <button key={m.mode} type="button" role="radio" aria-checked={mode === m.mode} onClick={() => { play('tap'); setMode(m.mode); setError(null); }}>{m.title}</button>
            ))}
          </div>

          {formats.length > 1 && !invited && (
            <div className="segmented formats" role="radiogroup" aria-label="Tamanho da mesa">
              {formats.map((f) => (
                <button key={f.players} type="button" role="radio" aria-checked={f.players === size} onClick={() => { play('tap'); setPlayers(f.players); }}>
                  {f.title} <small>{f.players} jogadores</small>
                </button>
              ))}
            </div>
          )}

          {mode === 'bots' && <>
            <p>Partida de treino {format.title.toLowerCase()}{team ? ', com um robô de parceiro' : ''}. Não precisa de conta e não vale fichas.</p>
            {nameField}
            <button type="button" className="primary big" onClick={() => { play('tap'); onLocal(who, size - 1); }}>Jogar agora</button>
          </>}

          {mode === 'friends' && <>
            <p>{invited ? 'Você foi convidado para uma mesa. Coloque seu nome e entre.' : `Abra a mesa e mande o convite. Cadeira que ficar vazia vira robô quando você começar. Ninguém precisa de conta e não vale fichas.`}</p>
            {nameField}
            {!invited && <button type="button" className="primary big" onClick={() => { play('tap'); onOnline({ kind: 'create', game: game.id, players: size }, who); }}>Abrir mesa</button>}
            <form className="join-code" onSubmit={(e) => { e.preventDefault(); if (code.length === CODE_LENGTH) onOnline({ kind: 'join', code }, who); }}>
              <label>{invited ? 'Código do convite' : 'Ou entre com um código'}
                <input value={code} placeholder="ABCDE" maxLength={CODE_LENGTH} autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  aria-label="Código da mesa" onChange={(e) => setCode(normalizeCode(e.target.value))} />
              </label>
              <button type="submit" className={invited ? 'primary' : ''} disabled={code.length !== CODE_LENGTH}>Entrar</button>
            </form>
          </>}

          {mode === 'chips' && <>
            <p>{team
              ? `O servidor sorteia parceiro e adversários. A dupla que vence divide a entrada dos ${size}.`
              : size === 2 ? 'O servidor sorteia o adversário. Quem vence leva a entrada dos dois.' : `O servidor sorteia os adversários. Quem vence leva a entrada dos ${size}.`}</p>
            <div className="rooms" role="radiogroup" aria-label="Mesa, pela entrada">
              {ROOMS.map((r) => (
                <button key={r.id} type="button" role="radio" aria-checked={r.id === roomId} onClick={() => { play('chip'); setRoomId(r.id); }}>
                  <b>{r.title}</b>
                  <small>Entrada {r.entryFee.toLocaleString('pt-BR')}</small>
                  <small>Prêmio {Math.floor(prizeFor(r.entryFee, size) / format.winners).toLocaleString('pt-BR')}{team ? ' cada' : ''}</small>
                  {(waiting[`${game.id}/${r.id}`] ?? 0) > 0 && <em>{waiting[`${game.id}/${r.id}`]} na fila</em>}
                </button>
              ))}
            </div>
            {!me ? (
              <button type="button" className="primary big" onClick={() => { play('tap'); onLogin('As fichas ficam guardadas na sua conta.'); }}>Entrar para jogar</button>
            ) : balance !== null && balance < room.entryFee ? (
              <p className="message" role="status">Faltam {chips(room.entryFee - balance)} para essa mesa. Escolha uma entrada menor.</p>
            ) : (
              <button type="button" className="primary big" disabled={balance === null} onClick={() => { play('tap'); onOnline({ kind: 'queue', game: game.id, roomId, players: size }, who); }}>{size === 2 ? 'Procurar adversário' : 'Procurar mesa'}</button>
            )}
            {notice && notice !== 'unsupported' && notice !== 'denied' && (
              <button type="button" aria-pressed={notice === 'on'} onClick={toggleNotice}>{notice === 'on' ? 'Desligar aviso de fila' : 'Avisar quando houver gente'}</button>
            )}
          </>}
          {error && <p className="message">{error}</p>}
        </section>
      </div>
      <div className="floor" aria-hidden="true" />
      {me && <WeekStrip />}
      <ui.HowToPlay />
      <footer>Para maiores de 18 anos. As fichas são virtuais: não se compram, não se vendem e não viram dinheiro nem prêmio. <a href="?privacidade">Privacidade</a></footer>
    </main>
  );
}
