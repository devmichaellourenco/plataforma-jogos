import { useEffect, useRef, useState } from 'react';
import { BadgeRow } from '../../../platform/ui/Avatar';
import type { TableProps } from '../../../platform/ui/game-ui';
import { TimerRing } from '../../../platform/ui/Pieces';
import { ReactionBubble, ReactionMenu } from '../../../platform/ui/Reactions';
import { chips } from '../../../platform/ui/format';
import { buzz, play } from '../../../platform/ui/sound';
import { useCountdown } from '../../../platform/ui/use-countdown';
import { AVATARS, avatarFor } from '../../common/avatars';
import { Face } from '../../common/Face';
import { PlayingCard } from '../../common/PlayingCard';
import { RANKS, rankOf, strength, suitOf, trumpRank, type Action, type Card, type PlayerView } from '../engine';
import { useFrames } from './frames';

const SHOUT: Record<number, string> = { 3: 'Truco!', 6: 'Seis!', 9: 'Nove!', 12: 'Doze!' };
const TURN_MS = 30_000;

/** A mesa do truco. Só mostra a visão de quem joga aqui e envia ações; nenhuma regra mora nesta tela. */
export function TrucoTable({ view: latest, stake, prizeCredited, deadlineAt, offline = [], onAct, onLeave, onRematch, reactions = [], onReact, profiles = {} }: TableProps<PlayerView, Action>) {
  const [playedIndex, setPlayedIndex] = useState<number | null>(null);
  const { frame, busy } = useFrames(latest, playedIndex);
  const { view, trick, result } = frame;
  const [faceDown, setFaceDown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Ação já enviada para esta vez: na mesa online a resposta demora um instante. */
  const [sentAt, setSentAt] = useState(-1);
  const me = view.me;
  const rival = view.players.find((p) => p.id !== me)!;
  const myTurn = !busy && view.turn === me && sentAt !== view.step;
  const over = !busy && view.phase === 'gameover';
  const theirs = view.myTeam === 0 ? 1 : 0;

  function act(action: Action) {
    setSentAt(view.step);
    setPlayedIndex(action.type === 'play' ? action.index : null);
    setFaceDown(false);
    const err = onAct(action);
    setError(err ?? null);
    if (err) setSentAt(-1);
  }

  // Sons: carta na mesa, grito, vaza, mão e fim.
  const heard = useRef({ speech: latest.speech?.id ?? 0, cards: 0, trick: 0, result: 0, over: false });
  useEffect(() => {
    const h = heard.current;
    if (view.table.length > h.cards) play('slide');
    h.cards = view.table.length;
    if (view.speech && view.speech.id !== h.speech) {
      h.speech = view.speech.id;
      const shout = view.speech.text in { 'Truco!': 1, 'Seis!': 1, 'Nove!': 1, 'Doze!': 1 };
      play(shout ? 'shout' : 'fold');
      if (shout) buzz([60, 40, 90]);
    }
    if (result && result.id !== h.result) {
      h.result = result.id;
      play('chip');
      if (result.team === view.myTeam) buzz(40);
    }
    if (over && !h.over) play(view.winner === view.myTeam ? 'victory' : 'defeat');
    h.over = over;
  }, [view, result, over]);

  // O relógio só existe na mesa online, e quem conta é o servidor.
  const online = deadlineAt !== undefined;
  const ticking = online && deadlineAt !== null && !busy && !over;
  const msLeft = useCountdown(String(view.step), TURN_MS, ticking, () => undefined, deadlineAt ?? undefined);

  const trump = trumpRank(view.vira);
  const isTrump = (c: Card | null) => c !== null && strength(c, view.vira) >= 100;
  const bubble = (id: string) => reactions.find((r) => r.playerId === id);
  const speech = view.speech;

  // Dois lugares com o mesmo rosto confundem: sem perfil escolhido, o meu passa para o personagem seguinte.
  const rivalFace = profiles[rival.id]?.avatar || avatarFor(rival.name);
  const guess = avatarFor(view.players.find((p) => p.id === me)!.name);
  const myFace = profiles[me]?.avatar || (guess === rivalFace ? AVATARS[(AVATARS.indexOf(guess) + 1) % AVATARS.length]! : guess);

  const seat = (id: string, mine: boolean) => {
    const p = view.players.find((x) => x.id === id)!;
    const profile = profiles[id];
    const said = bubble(id);
    return (
      <div className={`seat ${mine ? 'mine' : 'rival'} ${view.turn === id && !over ? 'on' : ''} ${offline.includes(id) ? 'away' : ''}`}>
        <span className="seat-face"><Face id={mine ? myFace : rivalFace} size={60} /></span>
        <b>{mine ? 'Você' : p.name}</b>
        {profile && <small>{profile.rating.toLocaleString('pt-BR')} pts <BadgeRow badges={profile.badges} size={14} max={3} /></small>}
        {offline.includes(id) && <small>sem conexão</small>}
        {!mine && <span className="rival-hand" aria-label={`${p.cards} cartas na mão`}>{Array.from({ length: p.cards }, (_, i) => <PlayingCard key={i} />)}</span>}
        {said ? <ReactionBubble key={said.id} bubble={said} /> : speech?.playerId === id && <span key={`s${speech.id}`} className="bubble" role="status">{speech.text}</span>}
      </div>
    );
  };

  let prompt = '';
  if (!myTurn && !over && !busy) prompt = view.turn === me ? 'Enviando sua jogada' : `Vez de ${rival.name}`;
  else if (myTurn && view.phase === 'raise') prompt = `${SHOUT[view.raise!.to]} A mão passa a valer ${view.raise!.to}.`;
  else if (myTurn && view.phase === 'eleven') prompt = 'Mão de onze: jogar valendo 3 ou entregar 1 ponto?';
  else if (myTurn) prompt = view.blind ? 'Mão de ferro: jogue no escuro' : 'Sua vez: escolha uma carta';

  return (
    <main className="truco">
      <div className="score-bar">
        <div><small>Você</small><b data-testid="score-me">{view.score[view.myTeam]}</b></div>
        <p>
          <strong>Vale {view.value}</strong>
          <span role="img" aria-label={`Vazas: ${view.tricks.map((t) => (t === null ? 'empate' : t === view.myTeam ? 'sua' : 'do adversário')).join(', ') || 'nenhuma ainda'}`}>
            {[0, 1, 2].map((i) => <i key={i} className={view.tricks[i] === undefined ? '' : view.tricks[i] === null ? 'tie' : view.tricks[i] === view.myTeam ? 'won' : 'lost'} />)}
          </span>
        </p>
        <div><small>{rival.name}</small><b data-testid="score-rival">{view.score[theirs]}</b></div>
      </div>

      <div className="felt">
        {seat(rival.id, false)}
        <div className="played">
          {view.table.map((p, i) => (
            <PlayingCard key={`${view.handNumber}-${view.tricks.length}-${i}`} {...(p.card === null ? {} : { rank: RANKS[rankOf(p.card)]!, suit: suitOf(p.card) })}
              className={`${p.playerId === me ? 'from-me' : 'from-rival'} ${isTrump(p.card) ? 'trump' : ''} ${trick && trick.winner !== p.playerId ? 'beaten' : ''}`} />
          ))}
        </div>
        <div className="vira">
          <PlayingCard rank={RANKS[rankOf(view.vira)]!} suit={suitOf(view.vira)} />
          <small>Manilha: <b>{RANKS[trump]}</b></small>
        </div>
        {seat(me, true)}
        {onReact && !over && <ReactionMenu onReact={onReact} />}
        {trick && !result && trick.winner === null && <p className="table-note" role="status">Empachou</p>}
        {result && (
          <p className="table-note" role="status">
            {result.team === null ? 'Tudo empatado, ninguém pontua'
              : `${result.team === view.myTeam ? 'Você fez' : `${rival.name} fez`} ${result.points} ${result.points === 1 ? 'ponto' : 'pontos'}`}
          </p>
        )}
        {over && (
          <div className="game-over" role="dialog" aria-label="Fim da partida">
            <h2>{view.winner === view.myTeam ? 'Você levou a mesa!' : `${rival.name} levou a mesa`}</h2>
            <p>Placar final: {view.score[view.myTeam]} a {view.score[theirs]}.</p>
            {stake && <p>{view.winner !== view.myTeam ? `A entrada de ${chips(stake.entryFee)} ficou na mesa.` : prizeCredited ? `Entraram ${chips(stake.prize)} na sua conta.` : 'Creditando o prêmio...'}</p>}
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
          {myTurn && (view.phase === 'raise' || view.phase === 'eleven') && <>
            <button type="button" className="yellow" onClick={() => act({ type: 'accept', playerId: me })}>{view.phase === 'raise' ? 'Aceitar' : 'Jogar'}</button>
            {view.phase === 'raise' && view.canRaiseTo && <button type="button" className="primary" onClick={() => act({ type: 'raise', playerId: me })}>{SHOUT[view.canRaiseTo]}</button>}
            <button type="button" onClick={() => act({ type: 'run', playerId: me })}>Correr</button>
          </>}
          {myTurn && view.phase === 'play' && <>
            {view.canRaiseTo && <button type="button" className="primary" onClick={() => act({ type: 'raise', playerId: me })}>{SHOUT[view.canRaiseTo]}</button>}
            {view.tricks.length > 0 && <button type="button" aria-pressed={faceDown} onClick={() => setFaceDown(!faceDown)}>{faceDown ? 'Jogar aberta' : 'Jogar virada'}</button>}
          </>}
        </div>
        <div className="my-hand">
          {!over && view.hand.map((c, i) => (
            <PlayingCard key={`${view.handNumber}-${c ?? `x${i}`}`} {...(c === null || faceDown ? {} : { rank: RANKS[rankOf(c)]!, suit: suitOf(c) })}
              className={isTrump(c) && !faceDown ? 'trump' : ''} disabled={!myTurn || view.phase !== 'play'}
              onClick={() => act({ type: 'play', playerId: me, index: i, hidden: faceDown })} />
          ))}
        </div>
      </div>
    </main>
  );
}
