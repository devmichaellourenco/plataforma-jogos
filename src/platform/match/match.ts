import { botToAct, formatFor, playersText, runBots, type GameAction, type GameBot, type GameModule, type PlayerId, type SeatSetup } from '../core/game';
import { findRoom, prizeFor, type Coins } from '../wallet';

/**
 * Partida neste aparelho, contra robôs da casa: sem entrada e sem prêmio.
 * Vale para qualquer jogo: as regras chegam pelo `GameModule`.
 */

export const HUMAN_ID = 'voce';

/** Turma da casa. Cada nome tem um personagem com o mesmo nome em `games/common`. */
export const BOT_NAMES = ['Tonho', 'Neide', 'Betão', 'Cidinha', 'Juarez', 'Lurdes', 'Dedé', 'Yara'];

/** O que está em jogo numa mesa de fichas. */
export interface Stake {
  roomId: string;
  title: string;
  entryFee: Coins;
  /** O que cada vencedor recebe: a entrada de todos, dividida pela dupla quando é em duplas. */
  prize: Coins;
}

/** `winners`: quantos vencem juntos (dupla: 2). */
export function stakeFor(roomId: string, players: number, winners = 1): Stake | null {
  const room = findRoom(roomId);
  return room ? { roomId: room.id, title: room.title, entryFee: room.entryFee, prize: Math.floor(prizeFor(room.entryFee, players) / winners) } : null;
}

export interface MatchSetup {
  humanName: string;
  botCount: number;
  seed: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyBot = GameBot<any, any>;

export interface Match<S = unknown> {
  gameId: string;
  seed: string;
  seats: SeatSetup[];
  bots: Record<PlayerId, AnyBot>;
  state: S;
  /** Estado antes da última mudança: diz quanto tempo a tela precisa para encenar o resultado. */
  previous: S | null;
}

/** Sem ritmo próprio, todos os robôs jogam de uma vez; com ritmo, a tela chama `stepBot`. */
function settle<S, A extends GameAction, V>(game: GameModule<S, A, V>, state: S, bots: Record<PlayerId, AnyBot>): S {
  return game.botPaceMs ? state : runBots(game, state, bots);
}

export function startFriendlyMatch<S, A extends GameAction, V>(game: GameModule<S, A, V>, setup: MatchSetup): Match<S> {
  const players = setup.botCount + 1;
  if (!Number.isInteger(setup.botCount) || !formatFor(game, players)) {
    throw new Error(`${game.title} é para ${playersText(game)} jogadores.`);
  }
  // A semente escolhe quem está no bar hoje.
  const first = Array.from(setup.seed).reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const seats: SeatSetup[] = [
    { id: HUMAN_ID, name: setup.humanName.trim() || 'Você' },
    ...Array.from({ length: setup.botCount }, (_, i) => ({ id: `bot${i + 1}`, name: BOT_NAMES[(first + i) % BOT_NAMES.length]! })),
  ];
  const bots = Object.fromEntries(seats.slice(1).map((p) => [p.id, game.bot as AnyBot]));
  return { gameId: game.id, seed: setup.seed, seats, bots, state: settle(game, game.create(seats, setup.seed), bots), previous: null };
}

/** Aplica a ação do humano. */
export function playHuman<S, A extends GameAction, V>(game: GameModule<S, A, V>, match: Match<S>, action: A): { match: Match<S>; error?: string } {
  const result = game.apply(match.state, { ...action, playerId: HUMAN_ID });
  if (!result.ok) return { match, error: result.error };
  return { match: { ...match, previous: match.state, state: settle(game, result.state, match.bots) } };
}

/** Robô que precisa agir agora; null na vez do humano (inclusive quando a dupla dele responde) ou no fim. */
export function nextBot<S, A extends GameAction, V>(game: GameModule<S, A, V>, match: Match<S>): PlayerId | null {
  return botToAct(game.turn(match.state), (id) => !!match.bots[id]) ?? null;
}

/** Uma jogada de um robô, para jogos com ritmo (`botPaceMs`). */
export function stepBot<S, A extends GameAction, V>(game: GameModule<S, A, V>, match: Match<S>): Match<S> {
  const id = nextBot(game, match);
  if (!id) return match;
  const action = { ...match.bots[id]!.act(game.view(match.state, id), id), playerId: id };
  const result = game.apply(match.state, action);
  if (!result.ok) throw new Error(`Robô fez ação inválida: ${result.error}`);
  return { ...match, previous: match.state, state: result.state };
}
