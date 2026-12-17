import type { Card } from './types';

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export const SUITS = ['ouros', 'espadas', 'copas', 'paus'] as const;
export const DECK: readonly Card[] = Array.from({ length: 52 }, (_, i) => i);

export const rankOf = (card: Card): number => card >> 2;
export const suitOf = (card: Card): number => card & 3;

/** Monta uma carta pelo nome, ex.: `card('A', 'copas')`. */
export function card(rank: (typeof RANKS)[number], suit: (typeof SUITS)[number]): Card {
  return RANKS.indexOf(rank) * 4 + SUITS.indexOf(suit);
}

export const HAND_NAMES = ['Carta alta', 'Par', 'Dois pares', 'Trinca', 'Sequência', 'Flush', 'Full house', 'Quadra', 'Straight flush'] as const;

const BASE = 13 ** 5;

/** Maior carta de uma sequência dentro da máscara de valores; -1 sem sequência. A-2-3-4-5 vale como 5 alto. */
function straightHigh(mask: number): number {
  for (let h = 12; h >= 4; h--) if (((mask >> (h - 4)) & 31) === 31) return h;
  return (mask & 0x100f) === 0x100f ? 3 : -1;
}

/**
 * Força do melhor jogo de 5 cartas entre as dadas (5 a 7). Número maior ganha; igual empata.
 * Categoria × 13⁵ + desempates.
 */
export function evaluate(cards: readonly Card[]): number {
  const count = new Array<number>(13).fill(0);
  const suitMask = [0, 0, 0, 0];
  const suitCount = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const r = rankOf(c);
    const s = suitOf(c);
    count[r]!++;
    suitMask[s]! |= 1 << r;
    suitCount[s]!++;
    mask |= 1 << r;
  }
  const score = (category: number, kickers: number[]) => {
    let v = category;
    for (let i = 0; i < 5; i++) v = v * 13 + (kickers[i] ?? 0);
    return v;
  };
  const top = (m: number, n: number, skip: number[] = []) => {
    const out: number[] = [];
    for (let r = 12; r >= 0 && out.length < n; r--) if ((m >> r) & 1 && !skip.includes(r)) out.push(r);
    return out;
  };
  const flushSuit = suitCount.findIndex((n) => n >= 5);
  if (flushSuit >= 0) {
    const h = straightHigh(suitMask[flushSuit]!);
    if (h >= 0) return score(8, [h]);
  }
  const withCount = (n: number) => {
    const out: number[] = [];
    for (let r = 12; r >= 0; r--) if (count[r] === n) out.push(r);
    return out;
  };
  const quads = withCount(4);
  const trips = withCount(3);
  const pairs = withCount(2);
  if (quads.length) return score(7, [quads[0]!, ...top(mask, 1, [quads[0]!])]);
  if (trips.length && (trips.length > 1 || pairs.length)) return score(6, [trips[0]!, Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  if (flushSuit >= 0) return score(5, top(suitMask[flushSuit]!, 5));
  const st = straightHigh(mask);
  if (st >= 0) return score(4, [st]);
  if (trips.length) return score(3, [trips[0]!, ...top(mask, 2, [trips[0]!])]);
  if (pairs.length > 1) return score(2, [pairs[0]!, pairs[1]!, ...top(mask, 1, [pairs[0]!, pairs[1]!])]);
  if (pairs.length) return score(1, [pairs[0]!, ...top(mask, 3, [pairs[0]!])]);
  return score(0, top(mask, 5));
}

export const handName = (value: number): string => HAND_NAMES[Math.floor(value / BASE)]!;
