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

/** Manilhas fixas do mineiro, da mais forte para a mais fraca: zap, copas, espadilha e pica-fumo. */
export const FIXED_TRUMPS: readonly Card[] = [card('4', 'paus'), card('7', 'copas'), card('A', 'espadas'), card('7', 'ouros')];
export const FIXED_TRUMP_NAMES = ['Zap', 'Copas', 'Espadilha', 'Pica-fumo'] as const;

/**
 * Força na vaza: carta jogada virada perde de todas; manilha ganha de todas.
 * Com vira (paulista), a manilha é a seguinte à vira, com paus > copas > espadas > ouros.
 * Sem vira (mineiro), as manilhas são as quatro fixas.
 */
export function strength(c: Card | null, vira: Card | null): number {
  if (c === null) return -1;
  if (vira === null) {
    const fixed = FIXED_TRUMPS.indexOf(c);
    return fixed >= 0 ? 103 - fixed : rankOf(c);
  }
  return rankOf(c) === trumpRank(vira) ? 100 + suitOf(c) : rankOf(c);
}
