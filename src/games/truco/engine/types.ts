/** Truco Paulista. Estado e ações em JSON puro: trafegam pela rede e vão para o banco. */
export type PlayerId = string;
/** 0 ou 1. Lugares pares são do time 0, ímpares do time 1 (mano a mano: cada um é um time). */
export type Team = 0 | 1;
/** Carta = força × 4 + naipe. Força na ordem 4 5 6 7 Q J K A 2 3; naipe na ordem ouros, espadas, copas, paus. */
export type Card = number;

export interface Play {
  playerId: PlayerId;
  /** null: carta jogada virada. Nem o dono nem os outros a veem de novo. */
  card: Card | null;
}

export interface Trick {
  /** Número crescente na partida: a tela usa para saber que há uma vaza nova para mostrar. */
  id: number;
  plays: Play[];
  /** Quem ganhou a vaza; null quando empatou. */
  winner: PlayerId | null;
}

export interface HandResult {
  id: number;
  /** null: ninguém pontuou. */
  team: Team | null;
  points: number;
  how: 'vazas' | 'correu';
}

/** Pedido de aumento esperando resposta. */
export interface Raise {
  team: Team;
  by: PlayerId;
  to: number;
  /** De quem é a vez de jogar quando o pedido se resolver. */
  back: PlayerId;
}

export type Phase = 'play' | 'raise' | 'eleven' | 'gameover';

export interface GameState {
  players: { id: PlayerId; name: string; hand: Card[] }[];
  score: [number, number];
  handNumber: number;
  dealer: number;
  /** Lugar de quem age agora. */
  turn: number;
  phase: Phase;
  vira: Card;
  table: Play[];
  /** Times que venceram cada vaza da mão; null quando empatou. */
  tricks: (Team | null)[];
  value: number;
  /** Time do último pedido aceito: não pode pedir de novo em seguida. */
  raisedBy: Team | null;
  raise: Raise | null;
  /** Alguém tem 11 pontos: ninguém pede truco nesta mão. */
  locked: boolean;
  /** Mão de ferro (11 a 11): todo mundo joga sem ver as próprias cartas. */
  blind: boolean;
  lastTrick: Trick | null;
  lastHand: HandResult | null;
  /** Última fala, para o balão na mesa. */
  speech: { id: number; playerId: PlayerId; text: string } | null;
  winner: Team | null;
  /** Cresce a cada ação: chave do relógio. */
  step: number;
  rng: number;
}

/** As cartas são indicadas pela posição na mão: na mão de ferro nem o dono sabe qual é. */
export type Action =
  | { type: 'play'; playerId: PlayerId; index: number; hidden?: boolean }
  | { type: 'raise'; playerId: PlayerId }
  | { type: 'accept'; playerId: PlayerId }
  | { type: 'run'; playerId: PlayerId }
  | { type: 'timeout'; playerId: PlayerId };

/** O que um jogador pode ver. É só isto que sai do servidor. */
export interface PlayerView {
  me: PlayerId;
  myTeam: Team;
  /** Minhas cartas; null na mão de ferro. */
  hand: (Card | null)[];
  players: { id: PlayerId; name: string; team: Team; cards: number }[];
  score: [number, number];
  handNumber: number;
  dealer: PlayerId;
  turn: PlayerId | null;
  phase: Phase;
  vira: Card;
  table: Play[];
  tricks: (Team | null)[];
  value: number;
  raise: Raise | null;
  /** Quanto passa a valer se eu pedir agora; null quando não posso. */
  canRaiseTo: number | null;
  /** Minha dupla precisa responder (pedido ou mão de onze) e eu posso falar por ela. */
  answering: boolean;
  /** Mão de onze em duplas: as cartas do parceiro, para decidir juntos; null fora dela. */
  partnerHand: Card[] | null;
  blind: boolean;
  lastTrick: Trick | null;
  lastHand: HandResult | null;
  speech: GameState['speech'];
  winner: Team | null;
  step: number;
}
