/** Poker Texas Hold'em sem limite, em torneio: todos começam com as mesmas fichas e quem fica com tudo vence. */
export type PlayerId = string;
/** Carta = valor × 4 + naipe. Valor na ordem 2 3 4 5 6 7 8 9 10 J Q K A; naipe na ordem ouros, espadas, copas, paus. */
export type Card = number;

export interface Seat {
  id: PlayerId;
  name: string;
  /** Fichas de torneio na frente dele (não são as fichas da conta). */
  stack: number;
  hand: Card[];
  /** Quanto já pôs nesta rodada de apostas. */
  bet: number;
  /** Quanto já pôs nesta mão, somando todas as rodadas. */
  put: number;
  folded: boolean;
  /** Já falou nesta rodada de apostas (um aumento cheio faz todos falarem de novo). */
  acted: boolean;
  /** Colocação de quem já saiu do torneio; null enquanto joga. */
  place: number | null;
}

export interface Shown {
  playerId: PlayerId;
  cards: Card[];
  /** Nome do jogo dele: "Dois pares". */
  hand: string;
}

/** Como terminou a última mão: a tela mostra antes de seguir. */
export interface HandResult {
  /** Número da mão que terminou. */
  id: number;
  board: Card[];
  /** Cartas abertas na hora de mostrar; vazio quando todos desistiram menos um. */
  shown: Shown[];
  /** Quem levou fichas e quanto. */
  wins: { playerId: PlayerId; amount: number }[];
  /** Jogo vencedor, quando houve disputa: "Trinca". */
  winningHand: string | null;
  /** Quem saiu do torneio nesta mão. */
  busted: PlayerId[];
}

export type Phase = 'betting' | 'gameover';

export interface GameState {
  players: Seat[];
  handNumber: number;
  /** Lugar do botão (quem dá as cartas). */
  button: number;
  smallBlind: number;
  bigBlind: number;
  deck: Card[];
  board: Card[];
  /** Maior aposta da rodada: quanto cada um precisa ter posto para continuar. */
  current: number;
  /** Menor aumento aceito, além de `current`. */
  minRaise: number;
  /** Lugar de quem age agora; null entre mãos ou no fim. */
  turn: number | null;
  phase: Phase;
  lastHand: HandResult | null;
  speech: { id: number; playerId: PlayerId; text: string } | null;
  /** Lugar do vencedor do torneio. */
  winner: number | null;
  /** Cresce a cada ação: chave do relógio. */
  step: number;
  rng: number;
}

export type Action =
  /** Pagar o que falta; sem nada a pagar, é "mesa" (passar sem apostar). */
  | { type: 'call'; playerId: PlayerId }
  /** Apostar ou aumentar até `to` (total posto nesta rodada). Acima do que tem, vai tudo (all-in). */
  | { type: 'raise'; playerId: PlayerId; to: number }
  | { type: 'fold'; playerId: PlayerId }
  | { type: 'timeout'; playerId: PlayerId };

export interface SeatView {
  id: PlayerId;
  name: string;
  stack: number;
  bet: number;
  folded: boolean;
  /** Está na mão com cartas (as cartas dos outros só aparecem em `lastHand.shown`). */
  inHand: boolean;
  allIn: boolean;
  place: number | null;
}

/** O que um jogador pode ver. É só isto que sai do servidor. */
export interface PlayerView {
  me: PlayerId;
  hand: Card[];
  /** Nome do meu melhor jogo com a mesa aberta até agora; null antes do flop ou fora da mão. */
  myHandName: string | null;
  players: SeatView[];
  board: Card[];
  /** Todas as fichas postas nesta mão. */
  pot: number;
  handNumber: number;
  button: PlayerId;
  smallBlind: number;
  bigBlind: number;
  /** Cegas da próxima subida e em que mão sobem. */
  nextBlinds: { big: number; atHand: number };
  turn: PlayerId | null;
  phase: Phase;
  /** Na minha vez: quanto falta para pagar (0: posso dar mesa). */
  toCall: number;
  /** Na minha vez: menor e maior valor para `raise.to`; null quando não posso aumentar. */
  raise: { min: number; max: number } | null;
  current: number;
  lastHand: HandResult | null;
  speech: GameState['speech'];
  winner: PlayerId | null;
  step: number;
}
