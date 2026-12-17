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

/** Jogos, do mais fraco para o mais forte. */
export const HAND_NAMES = ['Carta alta', 'Par', 'Dois pares', 'Trinca', 'Sequência', 'Flush', 'Full house', 'Quadra', 'Straight flush'] as const;

const KICKER = 13 ** 5;

/** Valor mais alto de uma sequência dentro da máscara de valores; -1 sem sequência. O ás também vale 1 (A-2-3-4-5). */
function straightHigh(mask: number): number {
  for (let high = 12; high >= 4; high--) if (((mask >> (high - 4)) & 31) === 31) return high;
  return (mask & 0x100f) === 0x100f ? 3 : -1;
}

/** Os `count` valores mais altos da máscara, fora os de `skip`. */
function highest(mask: number, count: number, skip: number[] = []): number[] {
  const out: number[] = [];
  for (let r = 12; r >= 0 && out.length < count; r--) if ((mask >> r) & 1 && !skip.includes(r)) out.push(r);
  return out;
}

const score = (category: number, kickers: number[]): number => {
  let v = category;
  for (let i = 0; i < 5; i++) v = v * 13 + (kickers[i] ?? 0);
  return v;
};

/**
 * Força do melhor jogo de 5 cartas entre as recebidas (5 a 7). Número maior ganha; igual empata.
 * A categoria fica em `Math.floor(valor / 13^5)`.
 */
export function evaluate(cards: readonly Card[]): number {
  const counts = new Array<number>(13).fill(0);
  const suitMask = [0, 0, 0, 0];
  const suitCount = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const r = rankOf(c);
    const s = suitOf(c);
    counts[r]!++;
    suitMask[s]! |= 1 << r;
    suitCount[s]!++;
    mask |= 1 << r;
  }
  const flush = suitCount.findIndex((n) => n >= 5);
  if (flush >= 0) {
    const high = straightHigh(suitMask[flush]!);
    if (high >= 0) return score(8, [high]);
  }
  const withCount = (n: number) => {
    const out: number[] = [];
    for (let r = 12; r >= 0; r--) if (counts[r] === n) out.push(r);
    return out;
  };
  const quads = withCount(4);
  const trips = withCount(3);
  const pairs = withCount(2);
  if (quads.length) return score(7, [quads[0]!, ...highest(mask, 1, [quads[0]!])]);
  if (trips.length && (trips.length > 1 || pairs.length)) return score(6, [trips[0]!, Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  if (flush >= 0) return score(5, highest(suitMask[flush]!, 5));
  const straight = straightHigh(mask);
  if (straight >= 0) return score(4, [straight]);
  if (trips.length) return score(3, [trips[0]!, ...highest(mask, 2, [trips[0]!])]);
  if (pairs.length > 1) return score(2, [pairs[0]!, pairs[1]!, ...highest(mask, 1, [pairs[0]!, pairs[1]!])]);
  if (pairs.length) return score(1, [pairs[0]!, ...highest(mask, 3, [pairs[0]!])]);
  return score(0, highest(mask, 5));
}

/** Nome do jogo pelo valor de `evaluate`. */
export const handName = (value: number): string => HAND_NAMES[Math.floor(value / KICKER)]!;
