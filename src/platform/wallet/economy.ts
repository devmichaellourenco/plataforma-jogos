import type { Coins } from './types';

/** Números da economia, num lugar só. O servidor usa esta tabela: o navegador nunca diz o preço. */

/** Fichas de boas-vindas de cada conta nova. */
export const STARTER_BALANCE: Coins = 10_000;

/** Uma sala tem entrada fixa. O jogador escolhe a sala, nunca o valor. */
export interface Room {
  id: string;
  title: string;
  entryFee: Coins;
}

export const ROOMS: readonly Room[] = [
  { id: 'balcao', title: 'Balcão', entryFee: 100 },
  { id: 'mesa-do-canto', title: 'Mesa do canto', entryFee: 1000 },
  { id: 'salao-do-fundo', title: 'Salão do fundo', entryFee: 5000 },
];

export const DEFAULT_ROOM_ID = 'balcao';

export function findRoom(roomId: string): Room | undefined {
  return ROOMS.find((r) => r.id === roomId);
}

/** Prêmio do vencedor: a entrada de todos. A casa não fica com nada. */
export function prizeFor(entryFee: Coins, players: number): Coins {
  return entryFee * players;
}
