/**
 * Mensagens entre o navegador e o servidor da mesa online, para qualquer jogo.
 * Tudo é JSON: o servidor é a única fonte da verdade, o navegador só mostra e pede.
 * `A` é a ação do jogo e `V` a visão de um jogador; o protocolo não olha dentro delas.
 */

/** Códigos de mesa: 5 letras, sem as que se confundem (I, L, O, 0, 1). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;

export const MAX_NAME_LENGTH = 20;

/**
 * Reações rápidas da mesa com amigos: frases prontas, sem texto livre (nada a moderar).
 * Trafega só o índice. Ficam fora das mesas competitivas: frase pronta também serve de sinal (INTEGRITY).
 */
export const REACTIONS = ['Boa!', 'Eita!', 'Ufa!', 'Que azar...', 'Essa doeu', 'Bora!'] as const;
/** Intervalo mínimo entre duas reações da mesma pessoa. */
export const REACTION_GAP_MS = 1500;

/** O que a mesa mostra de quem joga com conta. Nunca o e-mail. */
export interface SeatProfile {
  avatar: string;
  rating: number;
  badges: string[];
}

export interface SeatInfo {
  id: string;
  name: string;
  /** Perfil público, quando o assento é de uma conta. */
  profile?: SeatProfile;
  connected: boolean;
  /** Abandonou a mesa: um bot joga no lugar. */
  replacedByBot: boolean;
  /** Robô da casa desde o começo, numa cadeira que ficou vazia. */
  bot?: boolean;
}

/** Mesa com amigos (código, sem fichas, E12) ou mesa paga com pareamento aleatório. */
export type TableMode = 'friends' | 'ranked';

export interface RoomInfo {
  code: string;
  /** Jogo da mesa (`GameModule.id`). */
  gameId: string;
  hostId: string;
  seats: SeatInfo[];
  started: boolean;
  maxSeats: number;
  mode: TableMode;
  /** Sala da mesa paga (`ROOMS`); null na mesa com amigos. */
  roomId: string | null;
}

export type ClientMessage<A = unknown> =
  /** Abre mesa com amigos de um jogo para `players` jogadores (sem eles, o primeiro jogo do servidor e o menor tamanho). */
  | { t: 'create'; name: string; players?: number; game?: string }
  | { t: 'join'; code: string; name: string }
  | { t: 'resume'; code: string; token: string }
  | { t: 'start' }
  | { t: 'act'; action: A }
  /** Partida terminada: volta todo mundo à sala de espera, com o mesmo código. */
  | { t: 'rematch' }
  /** Reação rápida: índice em `REACTIONS`. */
  | { t: 'react'; reaction: number }
  /** Entra na fila da mesa paga: jogo, sala e quantos jogadores. Precisa de conta. */
  | { t: 'queue'; roomId: string; players: number; game?: string }
  /** Sai da fila. */
  | { t: 'unqueue' }
  /** Aceita mesa menor que a pedida, do menor tamanho do jogo até o escolhido. */
  | { t: 'flex' }
  | { t: 'leave' };

export type ServerMessage<V = unknown> =
  /** Você está nesta mesa: guarde o token para voltar se cair. */
  | { t: 'seated'; code: string; playerId: string; token: string }
  | { t: 'room'; room: RoomInfo }
  /** Partida em andamento: sua visão e quanto falta para o tempo acabar (null: ninguém está com o relógio). */
  | { t: 'game'; view: V; msLeft: number | null; over: boolean }
  /** Alguém da mesa reagiu. */
  | { t: 'reaction'; playerId: string; reaction: number }
  /** Você está na fila da mesa paga; `waiting` conta você também. */
  | { t: 'queued'; game: string; roomId: string; players: number; waiting: number; min: number }
  | { t: 'error'; message: string }
  /** Você saiu da mesa (ou ela acabou): volte ao salão. */
  | { t: 'left' };

export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH) || 'Jogador';
}
