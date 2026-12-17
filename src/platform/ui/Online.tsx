import { useEffect, useState } from 'react';
import { formatFor, formatsOf, type GameAction } from '../core/game';
import { stakeFor } from '../match/match';
import { findRoom } from '../wallet';
import { chips } from './format';
import type { OnlineClient, OnlineState } from '../online/client';
import type { GameKit } from './game-ui';
import { PlayerAvatar } from './Avatar';
import { InviteIcon } from './Pieces';
import { shareText } from './share';
import { play } from './sound';

/** Acompanha o estado de uma conexão online. */
export function useOnlineState<A, V>(client: OnlineClient<A, V> | null): OnlineState<V> | null {
  const [state, setState] = useState<OnlineState<V> | null>(client?.state ?? null);
  const [seen, setSeen] = useState(client);
  if (seen !== client) {
    setSeen(client);
    setState(client?.state ?? null);
  }
  useEffect(() => client?.subscribe(setState), [client]);
  return state;
}

/** Depois deste tempo na fila, a tela oferece mesa menor. */
export const FLEX_AFTER_MS = 60_000;

/** Relógio que anda a cada segundo enquanto `on`. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

const STATUS_TEXT: Record<OnlineState['status'], string> = {
  connecting: 'Conectando ao servidor...',
  open: '',
  reconnecting: 'Conexão perdida. Tentando voltar...',
  closed: 'Desconectado.',
};

/** Mesa online: sala de espera com o código e, depois de começar, a mesa. */
export function OnlineRoom<S, A extends GameAction, V>({ kit, client, state, onExit }: {
  kit: GameKit<S, A, V>;
  client: OnlineClient<A, V>;
  state: OnlineState<V>;
  onExit: () => void;
}) {
  const { ui } = kit;
  const [copied, setCopied] = useState(false);
  const { room, view, playerId } = state;
  const now = useNow(!room && !!state.queue);

  if (room?.started && view) {
    const ranked = room.mode === 'ranked';
    return (
      <>
        {state.status !== 'open' && <p className="online-banner">{STATUS_TEXT[state.status]}</p>}
        {state.error && <p className="online-banner error">{state.error}</p>}
        <ui.Table
          view={view}
          stake={ranked && room.roomId ? stakeFor(room.roomId, room.seats.length, formatFor(kit.module, room.seats.length)?.winners) : null}
          prizeCredited={ranked && state.over}
          deadlineAt={state.deadlineAt}
          offline={room.seats.filter((s) => !s.connected && !s.replacedByBot && !s.bot).map((s) => s.id)}
          onAct={(action) => {
            client.act(action);
            return undefined;
          }}
          onLeave={onExit}
          onRematch={ranked ? undefined : () => client.rematch()}
          reactions={state.reactions}
          onReact={ranked ? undefined : (reaction) => client.react(reaction)}
          profiles={Object.fromEntries(room.seats.filter((s) => s.profile).map((s) => [s.id, s.profile!]))}
        />
      </>
    );
  }

  // Na fila da mesa paga: o servidor forma a mesa quando houver gente suficiente.
  if (!room && state.queue && !state.error) {
    const { queue } = state;
    const paid = findRoom(queue.roomId);
    const waited = Math.max(0, now - queue.since);
    const smallest = formatsOf(kit.module)[0]!.players;
    const canFlex = !queue.flexible && queue.players > smallest && waited >= FLEX_AFTER_MS;
    const others = Math.max(0, queue.waiting - 1);
    const invite = async () => {
      play('tap');
      const text = `Bora jogar ${kit.module.title}? Estou esperando numa mesa de fichas${paid ? ` de ${paid.entryFee}` : ''}. Toque para sentar na mesma sala: ${location.origin}/?jogo=${kit.module.id}&sala=${queue.roomId}&jogadores=${queue.players}`;
      if ((await shareText(text)) === 'copied') setCopied(true);
    };
    return (
      <main className="online-wait">
        <section className="ticket waiting-room queue-room">
          <h2>Procurando mesa</h2>
          <p className="mode-note">
            {paid?.title ?? 'Mesa de fichas'}, mesa {queue.flexible ? `de ${smallest} a ${queue.players}` : `de ${queue.players}`} jogadores{paid && <>, entrada de {chips(paid.entryFee)}</>}. A entrada só é cobrada quando a mesa formar.
          </p>
          <div className="queue-seats" aria-label={`${queue.waiting} esperando nesta sala`}>
            {Array.from({ length: queue.players }, (_, i) => (
              <span key={i} className={i < queue.waiting ? 'taken' : ''} />
            ))}
          </div>
          <p className="ticket-hint" data-testid="queue-status">
            {state.status !== 'open'
              ? STATUS_TEXT[state.status]
              : others === 0
                ? 'Esperando outros jogadores...'
                : `Você e mais ${others} ${others === 1 ? 'pessoa esperam' : 'pessoas esperam'} nesta sala.`}
            {' '}<span className="queue-clock">{Math.floor(waited / 60_000)}:{String(Math.floor(waited / 1000) % 60).padStart(2, '0')}</span>
          </p>
          {canFlex && (
            <div className="queue-flex">
              <p>A fila está demorando. Aceita jogar numa mesa menor, a partir de {smallest} jogadores? A entrada é a mesma e o prêmio segue o número de jogadores.</p>
              <button type="button" className="primary" onClick={() => { play('tap'); client.flex(); }}>
                Jogar com menos gente
              </button>
            </div>
          )}
          {queue.flexible && <p className="ticket-hint">Você aceita mesa de {smallest} a {queue.players} jogadores.</p>}
          <button type="button" className="link share" data-testid="queue-invite" onClick={invite}>
            <InviteIcon size={16} /> {copied ? 'Convite copiado' : 'Chamar gente para esta sala'}
          </button>
          <button type="button" className="link leave-room" onClick={onExit}>
            Cancelar
          </button>
        </section>
      </main>
    );
  }

  // Ainda sem mesa: entrando, ou a entrada foi recusada (código errado, mesa cheia...).
  if (!room) {
    return (
      <main className="online-wait">
        <section className="ticket waiting-room">
          <h2>{state.queue ? 'Mesa de fichas' : 'Mesa com amigos'}</h2>
          <p className="mode-note">{state.error ?? (STATUS_TEXT[state.status] || 'Entrando na mesa...')}</p>
          <button type="button" className="primary big" onClick={onExit}>
            Voltar ao salão
          </button>
        </section>
      </main>
    );
  }

  const isHost = room.hostId === playerId;
  const empty = room.maxSeats - room.seats.length;
  const format = formatFor(kit.module, room.maxSeats);

  async function copy() {
    const text = `Vamos jogar ${kit.module.title}? Toque para entrar na mesa: ${location.origin}/?jogo=${kit.module.id}&mesa=${room!.code}`;
    if ((await shareText(text)) === 'copied') setCopied(true);
  }

  return (
    <main className="online-wait">
      <section className="ticket waiting-room">
        <h2>Mesa com amigos{format && formatsOf(kit.module).length > 1 ? `, ${format.title.toLowerCase()}` : ''}</h2>
        <p className="mode-note">Mande o convite para quem vai jogar: o link já entra nesta mesa. Cadeira que ficar vazia vira robô quando a partida começar. Não vale fichas.</p>
        <div className="room-code" aria-label={`Código da mesa: ${room.code.split('').join(' ')}`}>
          {room.code.split('').map((ch, i) => <span key={i}>{ch}</span>)}
        </div>
        <button type="button" className="link share" onClick={copy}>
          {copied ? 'Convite copiado' : 'Copiar convite'}
        </button>
        <ol className="room-seats">
          {room.seats.map((s) => (
            <li key={s.id} className={s.connected ? '' : 'away'}>
              {s.profile && <PlayerAvatar id={s.profile.avatar} size={28} />}
              <b>{s.name}</b>
              {s.id === playerId && <small>você</small>}
              {s.id === room.hostId && <small>anfitrião</small>}
              {!s.connected && <small>sem conexão</small>}
            </li>
          ))}
          {Array.from({ length: empty }, (_, i) => <li key={`v${i}`} className="free">Cadeira livre: robô, se ninguém sentar</li>)}
        </ol>
        {state.status !== 'open' && <p className="message">{STATUS_TEXT[state.status]}</p>}
        {state.error && <p className="message">{state.error}</p>}
        {isHost ? (
          <button type="button" className="primary big" onClick={() => { play('tap'); client.start(); }}>
            {empty === 0 ? `Começar com ${room.seats.length} jogadores` : `Começar com ${empty} ${empty === 1 ? 'robô' : 'robôs'}`}
          </button>
        ) : (
          <p className="ticket-hint">Esperando o anfitrião começar...</p>
        )}
        <button type="button" className="link leave-room" onClick={onExit}>
          Sair da mesa
        </button>
      </section>
    </main>
  );
}
