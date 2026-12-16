import type { Card } from './types';

export const RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'] as const;
export const SUITS = ['ouros', 'espadas', 'copas', 'paus'] as const;
export const DECK: readonly Card[] = Array.from({ length: 40 }, (_, i) => i);

export const rankOf = (card: Card): number => card >> 2;
export const suitOf = (card: Card): number => card & 3;

/** Monta uma carta pelo nome, ex.: `card('7', 'copas')`. */
export function card(rank: (typeof RANKS)[number], suit: (typeof SUITS)[number]): Card {
  return RANKS.indexOf(rank) * 4 + SUITS.indexOf(suit);
}

/** A manilha é a força seguinte à da carta virada (depois do 3 vem o 4). */
export const trumpRank = (vira: Card): number => (rankOf(vira) + 1) % RANKS.length;

/** Força na vaza: virada perde de todas; manilha ganha de todas, com paus > copas > espadas > ouros. */
export function strength(c: Card | null, vira: Card): number {
  if (c === null) return -1;
  return rankOf(c) === trumpRank(vira) ? 100 + suitOf(c) : rankOf(c);
}
