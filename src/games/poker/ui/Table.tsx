import { useEffect, useRef, useState } from 'react';
import { BadgeRow } from '../../../platform/ui/Avatar';
import type { TableProps } from '../../../platform/ui/game-ui';
import { TimerRing } from '../../../platform/ui/Pieces';
import { ReactionBubble, ReactionMenu } from '../../../platform/ui/Reactions';
import { chips } from '../../../platform/ui/format';
import { buzz, play } from '../../../platform/ui/sound';
import { useCountdown } from '../../../platform/ui/use-countdown';
import { seatFaces } from '../../common/faces';
import { Face } from '../../common/Face';
import { PlayingCard } from '../../common/PlayingCard';
import { RANKS, rankOf, suitOf, type Action, type Card, type HandResult, type PlayerView } from '../engine';
import { FOLD_MS, SHOWDOWN_MS } from '../module';

const TURN_MS = 30_000;
/** Onde cada um senta, a partir de mim e na ordem da vez. */
const SPOTS: Record<number, string[]> = { 2: ['bottom', 'top'], 3: ['bottom', 'right', 'left'], 4: ['bottom', 'right', 'top', 'left'] };

const n = (v: number) => v.toLocaleString('pt-BR');

function CardFace({ card, className = '' }: { card: Card | null; className?: string }) {
  return card === null ? <PlayingCard className={className} /> : <PlayingCard rank={RANKS[rankOf(card)]!} suit={suitOf(card)} className={className} />;
}

interface Frame {
  view: PlayerView;
  /** Mão que acabou de terminar, em destaque. */
  result?: HandResult;
  ms: number;
}

/**
 * O motor paga o pote e já dá a mão seguinte na mesma jogada. Para dar tempo de ver quem levou,
 * a tela mostra antes um quadro com a mesa da mão que acabou e as cartas abertas.
 */
function useFrames(view: PlayerView): { frame: Frame; busy: boolean } {
  const [queue, setQueue] = useState<Frame[]>([{ view, ms: 0 }]);
  const [seen, setSeen] = useState(view);
  if (seen !== view) {
    setSeen(view);
    const result = view.lastHand && view.lastHand.id !== seen.lastHand?.id ? view.lastHand : null;
    const frames: Frame[] = [];
    if (result) {
      // A mesa da mão que acabou: as cartas que saíram, ninguém na vez e o pote ainda no meio.
      const old: PlayerView = {
        ...seen, board: result.board, pot: result.winners.reduce((sum, w) => sum + w.amount, 0), turn: null, toCall: 0, minRaiseTo: null, maxRaiseTo: null, speech: view.speech,
        players: seen.players.map((p) => ({ ...p, bet: 0 })),
      };
      frames.push({ view: old, result, ms: result.shown.length ? SHOWDOWN_MS : FOLD_MS });
    }
    setQueue((q) => [...q, ...frames, { view, ms: 0 }]);
  }
  const frame = queue[0]!;
  const more = queue.length > 1;
  useEffect(() => {
    if (!more) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), frame.ms);
    return () => clearTimeout(timer);
  }, [frame, more]);
  return { frame, busy: more };
}

/** A mesa do poker. Só mostra a visão de quem joga aqui e envia ações; nenhuma regra mora nesta tela. */
export function PokerTable({ view: latest, stake, prizeCredited, deadlineAt, offline = [], onAct, onLeave, onRematch, reactions = [], onReact, profiles = {} }: TableProps<PlayerView, Action>) {
  const { frame, busy } = useFrames(latest);
  const { view, result } = frame;
  const [error, setError] = useState<string | null>(null);
  /** Ação já enviada para esta vez: na mesa online a resposta demora um instante. */
  const [sentAt, setSentAt] = useState(-1);
  const [amount, setAmount] = useState(0);
  const me = view.me;
  const mine = view.players.find((p) => p.id === me)!;
  const myTurn = !busy && view.turn === me && sentAt !== view.step;
  const over = !busy && view.phase === 'gameover';
  const nameOf = (id: string | null) => (id === me ? 'Você' : view.players.find((p) => p.id === id)?.name ?? '');
  const shown = new Map((result?.shown ?? []).map((s) => [s.playerId, s]));
  const winners = new Set((result?.winners ?? []).map((w) => w.playerId));

  function act(action: Action) {
    setSentAt(view.step);
    const err = onAct(action);
    setError(err ?? null);
    if (err) setSentAt(-1);
  }

  // Valor do aumento: começa no mínimo a cada vez nova.
  const { minRaiseTo, maxRaiseTo } = view;
  const [amountStep, setAmountStep] = useState(-1);
  if (myTurn && minRaiseTo !== null && amountStep !== view.step) {
    setAmountStep(view.step);
    setAmount(minRaiseTo);
  }
  const raiseTo = minRaiseTo === null || maxRaiseTo === null ? 0 : Math.min(maxRaiseTo, Math.max(minRaiseTo, amount));
  const current = mine.bet + view.toCall;
  /** Pote depois de eu pagar: base do "meio pote" e do "pote". */
  const potAfterCall = view.pot + view.toCall;

  // Sons: aposta, cartas na mesa, pote e fim.
  const heard = useRef({ speech: latest.speech?.id ?? 0, board: latest.board.length, result: latest.lastHand?.id ?? 0, over: false });
  useEffect(() => {
    const h = heard.current;
    if (view.board.length > h.board) play('slide');
    h.board = view.board.length;
    if (view.speech && view.speech.id !== h.speech) {
      h.speech = view.speech.id;
      const text = view.speech.text;
      play(text === 'Passo' ? 'fold' : text === 'All-in!' ? 'shout' : 'chip');
      if (text === 'All-in!') buzz([60, 40, 90]);
    }
    if (result && result.id !== h.result) {
      h.result = result.id;
      play('chip');
      if (result.winners.some((w) => w.playerId === me)) buzz(40);
    }
    if (over && !h.over) play(view.winner === me ? 'victory' : 'defeat');
    h.over = over;
  }, [view, result, over, me]);

  // O relógio só existe na mesa online, e quem conta é o servidor.
  const online = deadlineAt !== undefined;
  const ticking = online && deadlineAt !== null && !busy && !over && view.turn !== null;
  const msLeft = useCountdown(String(view.step), TURN_MS, ticking, () => undefined, deadlineAt ?? undefined);

  const faces = seatFaces(view.players, profiles);
  const mySeat = view.players.findIndex((p) => p.id === me);
  const spots = SPOTS[view.players.length] ?? SPOTS[4]!;
  const spotOf = (id: string) => spots[(view.players.findIndex((p) => p.id === id) - mySeat + view.players.length) % view.players.length]!;
  const bubble = (id: string) => reactions.find((r) => r.playerId === id);
  const speech = view.speech;

  const seat = (id: string) => {
    const p = view.players.find((x) => x.id === id)!;
    const isMe = id === me;
    const profile = profiles[id];
    const said = bubble(id);
    const open = shown.get(id);
    const out = p.place !== null && !p.inHand;
    return (
      <div key={id} className={`seat at-${spotOf(id)} ${isMe ? 'mine' : 'rival'} ${view.turn === id && !over ? 'on' : ''} ${p.folded && !out ? 'folded' : ''} ${out ? 'out' : ''} ${winners.has(id) ? 'winner' : ''} ${offline.includes(id) ? 'away' : ''}`}>
        <span className="seat-face"><Face id={faces[id]!} size={56} /></span>
        {view.button === id && !out && <span className="dealer" aria-label="Botão: dá as cartas">D</span>}
        <b>{isMe ? 'Você' : p.name}</b>
        <small className="stack" aria-label={`${n(p.stack)} fichas da mesa`}>{out ? `Fora · ${p.place}º` : p.allIn ? 'All-in' : n(p.stack)}</small>
        {profile && <small>{profile.rating.toLocaleString('pt-BR')} pts <BadgeRow badges={profile.badges} size={14} max={3} /></small>}
        {offline.includes(id) && <small>sem conexão</small>}
        {!isMe && (open ? (
          <span className="rival-hand open" aria-label={`Cartas de ${p.name}: ${open.rank}`}>{open.cards.map((c) => <CardFace key={c} card={c} />)}<em>{open.rank}</em></span>
        ) : p.inHand && (
          <span className="rival-hand" aria-label="Duas cartas na mão"><PlayingCard /><PlayingCard /></span>
        ))}
        {p.bet > 0 && <span className="bet" aria-label={`Apostou ${n(p.bet)}`}>{n(p.bet)}</span>}
        {said ? <ReactionBubble key={said.id} bubble={said} /> : speech?.playerId === id && <span key={`s${speech.id}`} className="bubble" role="status">{speech.text}</span>}
      </div>
    );
  };

  const prompt = busy || over || view.turn === null ? ''
    : !myTurn ? (view.turn === me ? 'Enviando sua jogada' : `Vez de ${nameOf(view.turn)}`)
      : view.toCall > 0 ? `Sua vez: ${n(view.toCall)} para pagar` : 'Sua vez: dê mesa ou aposte';

  const resultText = result && result.winners.map((w) => `${nameOf(w.playerId)} levou ${n(w.amount)}`).join(' · ');
  const myPlace = mine.place;
  const lastLevel = view.nextLevelIn === 1 ? 'sobem na próxima mão' : `sobem em ${view.nextLevelIn} mãos`;

  return (
    <main className={`poker seats-${view.players.length}`}>
      <div className="poker-bar">
        <span>Mão <b>{view.handNumber}</b></span>
        <p><strong>Cegas {n(view.smallBlind)}/{n(view.bigBlind)}</strong><small>{lastLevel}</small></p>
        <span>Na mesa <b>{view.players.filter((p) => p.place === null || p.inHand).length}</b></span>
      </div>

      <div className="felt">
        {view.players.filter((p) => p.id !== me).map((p) => seat(p.id))}
        <div className="center">
          <p className="pot" data-testid="pot">Pote <b>{n(view.pot)}</b></p>
          <div className="board" aria-label="Cartas da mesa">
            {Array.from({ length: 5 }, (_, i) => (view.board[i] === undefined ? <span key={i} className="slot" /> : <CardFace key={`${view.handNumber}-${i}`} card={view.board[i]!} className="dealt" />))}
          </div>
          {result && (
            <p className="table-note" role="status">
              {resultText}{result.rank && <><br /><small>{result.rank}</small></>}
            </p>
          )}
        </div>
        {seat(me)}
        {onReact && !over && <ReactionMenu onReact={onReact} />}
        {over && (
          <div className="game-over" role="dialog" aria-label="Fim da partida">
            <h2>{view.winner === me ? 'Você levou a mesa!' : `${nameOf(view.winner)} levou a mesa`}</h2>
            <p>{view.winner === me ? 'Você ficou com todas as fichas da mesa.' : `Você ficou em ${myPlace}º lugar.`}</p>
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
          <p>{error ?? (myPlace !== null && !over && !mine.inHand ? `Você saiu em ${myPlace}º lugar. ${online ? 'Assistindo até o fim.' : 'Os robôs jogam até o fim.'}` : prompt)}</p>
        </div>
        {/* Contra robôs, quem saiu não precisa esperar o fim. */}
        {!online && myPlace !== null && !over && !mine.inHand && (
          <div className="actions">
            {onRematch && <button type="button" className="primary" onClick={onRematch}>Jogar de novo</button>}
            <button type="button" onClick={onLeave}>Voltar ao salão</button>
          </div>
        )}
        <div className="actions">
          {myTurn && <>
            {view.toCall > 0 && <button type="button" onClick={() => act({ type: 'fold', playerId: me })}>Desistir</button>}
            <button type="button" className="yellow" onClick={() => act({ type: 'call', playerId: me })}>
              {view.toCall === 0 ? 'Mesa' : view.toCall >= mine.stack ? `All-in ${n(view.toCall)}` : `Pagar ${n(view.toCall)}`}
            </button>
            {minRaiseTo !== null && maxRaiseTo !== null && (
              <button type="button" className="primary" onClick={() => act({ type: 'raise', playerId: me, to: raiseTo })}>
                {raiseTo === maxRaiseTo ? `All-in ${n(raiseTo)}` : current === 0 ? `Apostar ${n(raiseTo)}` : `Aumentar para ${n(raiseTo)}`}
              </button>
            )}
          </>}
        </div>
        {myTurn && minRaiseTo !== null && maxRaiseTo !== null && minRaiseTo < maxRaiseTo && (
          <div className="raise">
            <input type="range" min={minRaiseTo} max={maxRaiseTo} step={view.smallBlind} value={raiseTo} aria-label="Valor da aposta"
              onChange={(e) => setAmount(Number(e.target.value))} />
            <button type="button" onClick={() => setAmount(current + Math.round(potAfterCall / 2))}>½ pote</button>
            <button type="button" onClick={() => setAmount(current + potAfterCall)}>Pote</button>
            <button type="button" onClick={() => setAmount(maxRaiseTo)}>Tudo</button>
          </div>
        )}
        <div className="my-hand">
          {!over && view.hand.map((c) => <CardFace key={`${view.handNumber}-${c}`} card={c} className={mine.folded ? 'mucked' : ''} />)}
          {view.myRank && !busy && <small className="my-rank">Você tem<br /><b>{view.myRank}</b></small>}
        </div>
      </div>
    </main>
  );
}
