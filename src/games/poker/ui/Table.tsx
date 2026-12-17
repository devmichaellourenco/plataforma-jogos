import { useEffect, useRef, useState } from 'react';
import { BadgeRow } from '../../../platform/ui/Avatar';
import type { TableProps } from '../../../platform/ui/game-ui';
import { TimerRing } from '../../../platform/ui/Pieces';
import { ReactionBubble, ReactionMenu } from '../../../platform/ui/Reactions';
import { chips } from '../../../platform/ui/format';
import { buzz, play } from '../../../platform/ui/sound';
import { useCountdown } from '../../../platform/ui/use-countdown';
import { Face } from '../../common/Face';
import { seatFaces } from '../../common/faces';
import { PlayingCard } from '../../common/PlayingCard';
import { RANKS, rankOf, suitOf, type Action, type Card, type HandResult, type PlayerView } from '../engine';
import { FOLDED_MS, SHOWDOWN_MS } from '../module';

const TURN_MS = 30_000;
const n = (v: number) => v.toLocaleString('pt-BR');

/** Lugares em volta da mesa para quem não sou eu, na ordem da vez, conforme quantos são. */
const SPOTS: Record<number, string[]> = {
  1: ['top'],
  2: ['tl', 'tr'],
  3: ['left', 'top', 'right'],
  4: ['left', 'tl', 'tr', 'right'],
  5: ['left', 'tl', 'top', 'tr', 'right'],
};

function Cards({ cards, className = '' }: { cards: readonly (Card | null)[]; className?: string }) {
  return <>{cards.map((c, i) => <PlayingCard key={`${c ?? 'x'}-${i}`} {...(c === null ? {} : { rank: RANKS[rankOf(c)]!, suit: suitOf(c) })} className={className} />)}</>;
}

/**
 * O motor fecha a mão e já dá a seguinte na mesma jogada. Para dar tempo de ver quem levou,
 * a tela segura o resultado da mão anterior por alguns segundos.
 */
function useResult(view: PlayerView): HandResult | null {
  const [seen, setSeen] = useState(view.lastHand?.id ?? 0);
  const [showing, setShowing] = useState<HandResult | null>(null);
  if (view.lastHand && view.lastHand.id !== seen) {
    setSeen(view.lastHand.id);
    setShowing(view.lastHand);
  }
  useEffect(() => {
    if (!showing) return;
    const timer = setTimeout(() => setShowing(null), showing.shown.length ? SHOWDOWN_MS : FOLDED_MS);
    return () => clearTimeout(timer);
  }, [showing]);
  return showing;
}

/** A mesa do poker. Só mostra a visão de quem joga aqui e envia ações; nenhuma regra mora nesta tela. */
export function PokerTable({ view, stake, prizeCredited, deadlineAt, offline = [], onAct, onLeave, onRematch, reactions = [], onReact, profiles = {} }: TableProps<PlayerView, Action>) {
  const result = useResult(view);
  const busy = result !== null;
  const [error, setError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(-1);
  /** Valor escolhido para apostar, na vez em que foi escolhido. */
  const [chosen, setChosen] = useState({ step: -1, value: 0 });
  const me = view.me;
  const mine = view.players.find((p) => p.id === me)!;
  const myTurn = !busy && view.turn === me && sentAt !== view.step;
  const over = !busy && view.phase === 'gameover';
  const nameOf = (id: string | null) => (id === me ? 'Você' : view.players.find((p) => p.id === id)?.name ?? '');
  const raise = view.raise;
  // Nova vez: o valor da aposta volta ao mínimo.
  const bet = raise ? Math.min(raise.max, Math.max(raise.min, chosen.step === view.step ? chosen.value : raise.min)) : 0;
  const setAmount = (value: number) => setChosen({ step: view.step, value });

  function act(action: Action) {
    setSentAt(view.step);
    const err = onAct(action);
    setError(err ?? null);
    if (err) setSentAt(-1);
  }

  // Sons: fichas, cartas novas, resultado e fim.
  const heard = useRef({ speech: view.speech?.id ?? 0, board: view.board.length, result: 0, over: false });
  useEffect(() => {
    const h = heard.current;
    if (view.speech && view.speech.id !== h.speech) {
      h.speech = view.speech.id;
      play(view.speech.text === 'Desisto' ? 'fold' : view.speech.text === 'Mesa' ? 'tap' : view.speech.text === 'All-in!' ? 'shout' : 'chip');
    }
    if (view.board.length > h.board) play('flip');
    h.board = view.board.length;
    if (result && result.id !== h.result) {
      h.result = result.id;
      play('chip');
      if (result.wins.some((w) => w.playerId === me)) buzz(40);
    }
    if (over && !h.over) play(view.winner === me ? 'victory' : 'defeat');
    h.over = over;
  }, [view, result, over, me]);

  const online = deadlineAt !== undefined;
  const ticking = online && deadlineAt !== null && !busy && !over;
  const msLeft = useCountdown(String(view.step), TURN_MS, ticking, () => undefined, deadlineAt ?? undefined);

  const faces = seatFaces(view.players, profiles);
  const mySeat = view.players.findIndex((p) => p.id === me);
  const others = view.players.map((_, i) => view.players[(mySeat + 1 + i) % view.players.length]!).filter((p) => p.id !== me);
  const spots = SPOTS[others.length] ?? SPOTS[5]!;
  const spotOf = (id: string) => (id === me ? 'bottom' : spots[others.findIndex((p) => p.id === id)]!);
  const shownOf = (id: string) => result?.shown.find((s) => s.playerId === id);
  const winsOf = (id: string) => result?.wins.find((w) => w.playerId === id)?.amount ?? 0;
  const bubble = (id: string) => reactions.find((r) => r.playerId === id);
  const speech = busy ? null : view.speech;

  const seat = (id: string) => {
    const p = view.players.find((x) => x.id === id)!;
    const isMe = id === me;
    const shown = shownOf(id);
    const said = bubble(id);
    const profile = profiles[id];
    const status = p.place !== null ? `${p.place}º lugar` : p.allIn ? 'all-in' : p.folded && !busy ? 'desistiu' : '';
    return (
      <div key={id} className={`seat at-${spotOf(id)} ${isMe ? 'mine' : ''} ${view.turn === id && !busy && !over ? 'on' : ''} ${p.folded && !busy ? 'folded' : ''} ${p.place !== null ? 'out' : ''} ${offline.includes(id) ? 'away' : ''} ${winsOf(id) ? 'won' : ''}`}>
        <span className="seat-face"><Face id={faces[id]!} size={52} /></span>
        <b>{isMe ? 'Você' : p.name}</b>
        <small className="stack">{p.place === null ? n(p.stack) : status}</small>
        {view.button === id && p.place === null && <span className="dealer" aria-label="Botão: dá as cartas">D</span>}
        {status && p.place === null && <small className="status">{status}</small>}
        {profile && <small>{n(profile.rating)} pts <BadgeRow badges={profile.badges} size={14} max={3} /></small>}
        {offline.includes(id) && <small>sem conexão</small>}
        {!isMe && (shown
          ? <span className="their-cards shown"><Cards cards={shown.cards} /><em>{shown.hand}</em></span>
          : p.inHand && !busy && <span className="their-cards" aria-label="Duas cartas na mão"><Cards cards={[null, null]} /></span>)}
        {!busy && p.bet > 0 && <span className="bet" aria-label={`Apostou ${n(p.bet)}`}>{n(p.bet)}</span>}
        {busy && winsOf(id) > 0 && <span className="bet win">+{n(winsOf(id))}</span>}
        {said ? <ReactionBubble key={said.id} bubble={said} /> : speech?.playerId === id && <span key={`s${speech.id}`} className="bubble" role="status">{speech.text}</span>}
      </div>
    );
  };

  const board = busy ? result.board : view.board;
  const pot = busy ? result.wins.reduce((x, w) => x + w.amount, 0) : view.pot;

  let note = '';
  if (result) {
    const who = result.wins.map((w) => `${w.playerId === me ? 'Você levou' : `${nameOf(w.playerId)} levou`} ${n(w.amount)}`).join(' · ');
    const out = result.busted.map((id) => (id === me ? 'Você saiu do torneio' : `${nameOf(id)} saiu`)).join(' · ');
    note = [who + (result.winningHand ? ` com ${result.winningHand}` : ''), out].filter(Boolean).join('. ');
  }

  let prompt = '';
  if (busy) prompt = '';
  else if (myTurn) prompt = view.toCall ? `Sua vez: ${n(view.toCall)} para pagar` : 'Sua vez';
  else if (over) prompt = '';
  else if (mine.place !== null) prompt = `Você ficou em ${mine.place}º lugar. Assistindo até o fim.`;
  else if (view.turn === me) prompt = 'Enviando sua jogada';
  else if (view.turn) prompt = `Vez de ${nameOf(view.turn)}${mine.folded ? ' (você desistiu desta mão)' : ''}`;

  const myPlace = mine.place ?? (view.winner === me ? 1 : null);
  const potShare = (f: number) => Math.round((view.current + (view.pot + view.toCall) * f) / 10) * 10;

  return (
    <main className={`poker seats-${view.players.length}`}>
      <div className="poker-bar">
        <p><small>Mão</small><b>{view.handNumber}</b></p>
        <p className="blinds"><strong>Cegas {n(view.smallBlind)}/{n(view.bigBlind)}</strong>
          <small>{view.phase === 'gameover' ? 'Fim do torneio' : `Sobem para ${n(view.nextBlinds.big / 2)}/${n(view.nextBlinds.big)} na mão ${view.nextBlinds.atHand}`}</small></p>
        <p><small>Na mesa</small><b>{view.players.filter((p) => p.place === null).length}</b></p>
      </div>

      <div className="felt">
        {others.map((p) => seat(p.id))}
        <div className="center">
          <div className="board" aria-label="Cartas da mesa">
            {Array.from({ length: 5 }, (_, i) => {
              const c = board[i];
              return c === undefined ? <span key={`e${i}`} className="slot" /> : <PlayingCard key={`${view.handNumber}-${c}`} rank={RANKS[rankOf(c)]!} suit={suitOf(c)} className="land" />;
            })}
          </div>
          <div className="pot">Pote {n(pot)}</div>
        </div>
        {seat(me)}
        {onReact && !over && <ReactionMenu onReact={onReact} />}
        {note && <p className="table-note" role="status">{note}</p>}
        {over && (
          <div className="game-over" role="dialog" aria-label="Fim da partida">
            <h2>{view.winner === me ? 'Você levou a mesa!' : myPlace ? `Você ficou em ${myPlace}º lugar` : `${nameOf(view.winner)} levou a mesa`}</h2>
            <p>{view.winner === me ? 'Ficou com todas as fichas do torneio.' : `${nameOf(view.winner)} ficou com todas as fichas do torneio.`}</p>
            {stake && <p>{view.winner !== me ? `A entrada de ${chips(stake.entryFee)} ficou na mesa.` : prizeCredited ? `Entraram ${chips(stake.prize)} na sua conta.` : 'Creditando o prêmio...'}</p>}
            <div className="row">
              {onRematch && <button type="button" className="primary" onClick={onRematch}>Jogar de novo</button>}
              <button type="button" onClick={onLeave}>Voltar ao salão</button>
            </div>
          </div>
        )}
      </div>

      <div className="dock">
        <div className="prompt" aria-live="polite">
          {ticking && <TimerRing msLeft={msLeft} totalMs={TURN_MS} />}
          <p>{error ?? prompt}</p>
        </div>
        <div className="actions">
          {myTurn && <>
            {view.toCall > 0 && <button type="button" onClick={() => act({ type: 'fold', playerId: me })}>Desistir</button>}
            <button type="button" className="yellow" onClick={() => act({ type: 'call', playerId: me })}>
              {view.toCall === 0 ? 'Mesa' : view.toCall >= mine.stack ? `Pagar ${n(view.toCall)} (all-in)` : `Pagar ${n(view.toCall)}`}
            </button>
            {raise && <button type="button" className="primary" onClick={() => act({ type: 'raise', playerId: me, to: bet })}>
              {bet >= raise.max ? `All-in ${n(raise.max)}` : view.current > 0 ? `Aumentar para ${n(bet)}` : `Apostar ${n(bet)}`}
            </button>}
          </>}
        </div>
        {myTurn && raise && raise.max > raise.min && (
          <div className="bet-size">
            <input type="range" aria-label="Valor da aposta" min={raise.min} max={raise.max} step={10} value={bet} onChange={(e) => setAmount(Number(e.target.value))} />
            <button type="button" onClick={() => setAmount(potShare(0.5))}>½ pote</button>
            <button type="button" onClick={() => setAmount(potShare(1))}>Pote</button>
            <button type="button" onClick={() => setAmount(raise.max)}>Tudo</button>
          </div>
        )}
        <div className="my-hand">
          {busy ? shownOf(me) && <><Cards cards={shownOf(me)!.cards} /><em className="hand-name">{shownOf(me)!.hand}</em></> : <>
            {mine.place === null && view.hand.length > 0 && <Cards cards={view.hand} className={mine.folded ? 'mucked' : ''} />}
            {view.myHandName && <em className="hand-name">{view.myHandName}</em>}
          </>}
        </div>
      </div>
    </main>
  );
}
