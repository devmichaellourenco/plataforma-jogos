import { useEffect, useState } from 'react';
import type { HandResult, PlayerView, Trick } from '../engine';
import { HAND_MS, TRICK_MS } from '../module';

/**
 * O motor resolve a vaza e já dá a mão seguinte na mesma jogada. Para dar tempo de ver, a tela
 * mostra quadros em fila: a vaza fechada, o resultado da mão e só então a visão nova.
 */
export interface Frame {
  view: PlayerView;
  /** Vaza em destaque. */
  trick?: Trick;
  /** Resultado da mão em destaque. */
  result?: HandResult;
  /** Quanto tempo fica na tela; 0 é o quadro corrente. */
  ms: number;
}

/** Quadros entre duas visões. `playedIndex`: posição da carta que acabei de jogar, para ela sair da mão. */
export function framesBetween(before: PlayerView, next: PlayerView, playedIndex: number | null): Frame[] {
  const frames: Frame[] = [];
  const trick = next.lastTrick && next.lastTrick.id === (before.lastTrick?.id ?? 0) + 1 ? next.lastTrick : null;
  const result = next.lastHand && next.lastHand.id === (before.lastHand?.id ?? 0) + 1 ? next.lastHand : null;
  let old: PlayerView = { ...before, turn: null, raise: null, phase: 'play', canRaiseTo: null, answering: false, partnerHand: null, speech: next.speech };
  if (trick) {
    const onTable = new Set(before.table.map((p) => p.playerId));
    const mine = trick.plays.find((p) => p.playerId === next.me);
    const gone = onTable.has(next.me) || !mine ? -1 : mine.card !== null && !before.blind ? before.hand.indexOf(mine.card) : playedIndex ?? 0;
    const team = trick.winner === null ? null : next.players.find((p) => p.id === trick.winner)!.team;
    old = {
      ...old,
      hand: before.hand.filter((_, i) => i !== gone),
      players: before.players.map((p) => (onTable.has(p.id) ? p : { ...p, cards: p.cards - 1 })),
      table: trick.plays,
      tricks: [...before.tricks, team],
    };
    frames.push({ view: old, trick, ms: TRICK_MS });
  }
  if (result) frames.push({ view: { ...old, score: next.score }, ...(trick ? { trick } : {}), result, ms: HAND_MS });
  return [...frames, { view: next, ms: 0 }];
}

/** Quadro que a mesa mostra agora e se ainda há encenação em andamento. */
export function useFrames(view: PlayerView, playedIndex: number | null): { frame: Frame; busy: boolean } {
  const [queue, setQueue] = useState<Frame[]>([{ view, ms: 0 }]);
  const [seen, setSeen] = useState(view);
  if (seen !== view) {
    setSeen(view);
    setQueue((q) => [...q, ...framesBetween(seen, view, playedIndex)]);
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
