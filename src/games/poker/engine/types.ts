/**
 * Poker Texas Hold'em, sem limite, em torneio: todos começam com o mesmo monte de fichas da mesa
 * e as cegas sobem com o tempo. Vence quem fica com todas. As fichas da mesa só existem dentro
 * da partida; não são as fichas da conta.
 * Estado e ações em JSON puro: trafegam pela rede e vão para o banco.
 */
export type PlayerId = string;
/** Carta = valor × 4 + naipe. Valor 0 a 12 na ordem 2 3 4 5 6 7 8 9 10 J Q K A; naipe na ordem ouros, espadas, copas, paus. */
export type Card = number;

export interface Seat {
  id: PlayerId;
  name: string;
  /** Fichas da mesa que ainda tem na frente. */
  stack: number;
  /** As duas cartas da mão; vazio para quem já saiu do torneio. */
  hand: Card[];
  folded: boolean;
  /** Quanto pôs nesta rodada de apostas. */
  bet: number;
  /** Quanto pôs no pote nesta mão, somando as rodadas. */
  put: number;
  /** Já falou desde o último aumento. */
  acted: boolean;
  /** Colocação final de quem saiu do torneio (e do campeão); null enquanto joga. */
  place: number | null;
}

/** Cartas abertas e o jogo de cada um, quando a mão vai à mesa. */
export interface Shown {
  playerId: PlayerId;
  cards: Card[];
  /** Nome do jogo: "Dois pares". */
  rank: string;
}

/** Como terminou a mão, para a tela mostrar e o relógio esperar. */
export interface HandResult {
  /** Número crescente na partida. */
  id: number;
  handNumber: number;
  board: Card[];
  /** Quem levou e quanto (pote principal e potes laterais somados). */
  winners: { playerId: PlayerId; amount: number }[];
  /** Mãos abertas; vazio quando todos os outros desistiram. */
  shown: Shown[];
  /** Nome do jogo vencedor; vazio quando ninguém precisou mostrar. */
  rank: string;
  /** Quem ficou sem fichas nesta mão. */
  busted: PlayerId[];
}

export type Phase = 'bet' | 'gameover';

export interface GameState {
  players: Seat[];
  handNumber: number;
  /** Lugar do botão (quem dá as cartas). */
  button: number;
  smallBlind: number;
  bigBlind: number;
  board: Card[];
  /** O resto do baralho, na ordem em que sai. Nunca vai para ninguém. */
  deck: Card[];
  phase: Phase;
  /** Lugar de quem age; -1 quando acabou. */
  turn: number;
  /** Maior aposta desta rodada. */
  currentBet: number;
  /** Menor aumento permitido agora. */
  minRaise: number;
  lastHand: HandResult | null;
  /** Última fala, para o balão na mesa. */
  speech: { id: number; playerId: PlayerId; text: string } | null;
  /** Cresce a cada ação: chave do relógio. */
  step: number;
  rng: number;
}

export type Action =
  /** Passo fora. */
  | { type: 'fold'; playerId: PlayerId }
  /** Mesa (sem aposta para pagar) ou pagar a aposta. */
  | { type: 'call'; playerId: PlayerId }
  /** Apostar ou aumentar até `to`, contando o que já pôs nesta rodada. Acima do que tem vira all-in. */
  | { type: 'raise'; playerId: PlayerId; to: number }
  /** Tempo esgotado: mesa se der, senão passo fora. */
  | { type: 'timeout'; playerId: PlayerId };

/** Um lugar visto por um jogador: as cartas dos outros nunca aparecem, só na abertura da mão. */
export interface SeatView {
  id: PlayerId;
  name: string;
  stack: number;
  bet: number;
  folded: boolean;
  /** Tem cartas nesta mão. */
  inHand: boolean;
  allIn: boolean;
  place: number | null;
}

/** O que um jogador pode ver. É só isto que sai do servidor. */
export interface PlayerView {
  me: PlayerId;
  /** Minhas duas cartas. */
  hand: Card[];
  players: SeatView[];
  handNumber: number;
  button: PlayerId;
  smallBlind: number;
  bigBlind: number;
  /** Mãos até as cegas subirem. */
  nextLevelIn: number;
  board: Card[];
  /** Tudo o que está no meio da mesa, somando as apostas desta rodada. */
  pot: number;
  turn: PlayerId | null;
  phase: Phase;
  /** Quanto falta para eu pagar; 0 quando posso dar mesa. */
  toCall: number;
  /** Menor e maior valor para apostar ou aumentar (até quanto, na rodada); null quando não posso. */
  minRaiseTo: number | null;
  maxRaiseTo: number | null;
  /** Nome do meu jogo com as cartas da mesa; vazio antes do flop. */
  myRank: string;
  lastHand: HandResult | null;
  speech: GameState['speech'];
  /** Campeão, quando acabou. */
  winner: PlayerId | null;
  step: number;
}

export type ApplyResult = { ok: true; state: GameState } | { ok: false; error: string };
