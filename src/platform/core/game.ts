/**
 * Contrato entre a plataforma e um jogo.
 *
 * A plataforma (partida contra bots, mesa online, carteira, contas, telas comuns)
 * só conhece esta interface. Cada jogo vive em `src/games/<jogo>/` e entrega um
 * `GameModule`. Trocar de jogo é trocar o módulo; o resto não muda.
 *
 * Exigências para o jogo:
 * - Puro e determinístico: o mesmo estado e a mesma ação dão sempre o mesmo resultado.
 *   Aleatoriedade só por um RNG guardado no próprio estado (a partir da `seed`).
 * - Estado, ações e visões em JSON puro: trafegam pela rede e vão para o banco.
 * - O jogo não lê relógio. Diz quanto tempo cada vez tem (`turn().limitMs`) e qual ação
 *   o sistema faz por quem não agiu (`timeout`); quem conta o tempo é a plataforma.
 * - Ninguém vê o estado completo: jogador e bot recebem só a `view` dele.
 */

export type PlayerId = string;

export interface SeatSetup {
  id: PlayerId;
  name: string;
}

/** Toda ação diz quem a fez. A plataforma sobrescreve `playerId` com quem está sentado (o cliente não escolhe). */
export interface GameAction {
  playerId: PlayerId;
}

export type ApplyResult<S> = { ok: true; state: S } | { ok: false; error: string };

/** Quem precisa agir agora e com quanto tempo. */
export interface TurnInfo {
  playerIds: PlayerId[];
  /** Tempo de cada um para agir; null: sem relógio nesta vez. */
  limitMs: number | null;
  /** Muda sempre que o relógio deve recomeçar (nova vez, nova fase). */
  key: string;
}

export interface Outcome {
  over: boolean;
  /** Vencedor, quando acabou; null em empate ou enquanto a partida corre. */
  winner: PlayerId | null;
  /**
   * Colocação final de cada jogador (1 = primeiro; empatados dividem a colocação), quando acabou.
   * Sem ela, a plataforma usa só o vencedor: 1 para ele, 2 para os outros (ranking, E21).
   */
  places?: Record<PlayerId, number>;
}

/** Jogador automático: decide só pela visão de quem joga, nunca pelo estado completo. */
export interface GameBot<V, A extends GameAction> {
  readonly id: string;
  readonly label: string;
  act(view: V, playerId: PlayerId): A;
}

export interface GameModule<S, A extends GameAction, V> {
  /** Identificador curto e estável (vai para o banco e para o endereço): `truco-paulista`. */
  readonly id: string;
  readonly title: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /** Mesas de fichas têm sempre este número de jogadores; sem ele, cada um escolhe o tamanho. */
  readonly rankedPlayers?: number;

  create(players: SeatSetup[], seed: string): S;
  /** Único ponto de mudança. Ação inválida devolve erro e não muda nada. */
  apply(state: S, action: A): ApplyResult<S>;
  /** Quem precisa agir agora; null quando a partida acabou. */
  turn(state: S): TurnInfo | null;
  view(state: S, playerId: PlayerId): V;
  outcome(state: S): Outcome;
  /** O que o sistema faz por quem esgotou o tempo ou caiu. */
  timeout(playerId: PlayerId): A;
  /**
   * Pausa antes do próximo relógio, para a tela encenar um resultado (revelação, jogada).
   * Recebe o estado antes e depois da mudança; 0 quando não há o que mostrar.
   */
  pauseAfter(before: S | null, after: S): number;
  /**
   * Jogos em que um joga depois do outro: tempo entre as jogadas dos robôs, para dar para ver cada carta.
   * Sem ele, todos os robôs agem de uma vez (jogos de escolha simultânea).
   */
  readonly botPaceMs?: number;
  /** Bot da casa: treino contra bots e quem abandona uma mesa entre pessoas. */
  readonly bot: GameBot<V, A>;
}

/** Atalho para quem só precisa de "algum jogo". */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any>;

/** Ações que bots precisam fazer agora, até um humano precisar agir ou a partida acabar. */
export function runBots<S, A extends GameAction, V>(
  game: GameModule<S, A, V>,
  state: S,
  bots: Record<PlayerId, GameBot<V, A>>,
  /** Recebe cada jogada aceita dos bots (registro da partida). */
  onAction?: (action: A) => void,
): S {
  let s = state;
  for (let guard = 0; guard < 10_000; guard++) {
    const turn = game.turn(s);
    const playerId = turn?.playerIds.find((id) => bots[id]);
    if (!playerId) return s;
    const action = bots[playerId]!.act(game.view(s, playerId), playerId);
    const result = game.apply(s, { ...action, playerId });
    if (!result.ok) throw new Error(`Bot fez ação inválida: ${result.error}`);
    onAction?.({ ...action, playerId });
    s = result.state;
  }
  throw new Error('Bots não terminaram de agir.');
}
