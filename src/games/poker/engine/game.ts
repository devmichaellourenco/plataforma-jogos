import { seedFrom, shuffle } from '../../common/rng';
import { DECK, evaluate, handName } from './cards';
import type { Action, GameState, HandResult, PlayerId, PlayerView, Seat, Shown } from './types';

/** Fichas de torneio de cada um no começo. */
export const STARTING_STACK = 1500;
/** As cegas sobem a cada tantas mãos. */
export const HANDS_PER_LEVEL = 5;
/** Cega grande de cada nível; depois do último, dobra a cada nível (o torneio sempre acaba). */
export const BIG_BLINDS = [20, 40, 60, 100, 150, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000] as const;

export function bigBlindAt(handNumber: number): number {
  const level = Math.floor((handNumber - 1) / HANDS_PER_LEVEL);
  const last = BIG_BLINDS.length - 1;
  return level <= last ? BIG_BLINDS[level]! : BIG_BLINDS[last]! * 2 ** (level - last);
}

const alive = (s: GameState) => s.players.filter((p) => p.place === null);
const inHand = (s: GameState) => s.players.filter((p) => p.place === null && !p.folded);

/** Próximo lugar depois de `from`, dando a volta, que satisfaz `ok`. */
function nextSeat(s: GameState, from: number, ok: (p: Seat) => boolean): number {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const j = (from + i) % n;
    if (ok(s.players[j]!)) return j;
  }
  return -1;
}

function pay(p: Seat, amount: number) {
  const v = Math.min(amount, p.stack);
  p.stack -= v;
  p.bet += v;
  p.put += v;
}

function say(s: GameState, playerId: PlayerId, text: string) {
  s.speech = { id: (s.speech?.id ?? 0) + 1, playerId, text };
}

export function createGame(players: { id: PlayerId; name: string }[], seed: string): GameState {
  if (players.length < 2 || players.length > 6) throw new Error('Poker é para 2 a 6 jogadores.');
  const rng = seedFrom(seed);
  const s: GameState = {
    players: players.map((p) => ({ id: p.id, name: p.name, stack: STARTING_STACK, hand: [], bet: 0, put: 0, folded: false, acted: false, place: null })),
    handNumber: 0,
    // O botão anda antes da primeira mão: quem começa sai da semente.
    button: rng % players.length,
    smallBlind: 0,
    bigBlind: 0,
    deck: [],
    board: [],
    current: 0,
    minRaise: 0,
    turn: null,
    phase: 'betting',
    lastHand: null,
    speech: null,
    winner: null,
    step: 0,
    rng,
  };
  startHand(s);
  return s;
}

/** Embaralha, dá duas cartas a quem está no torneio e põe as cegas. */
function startHand(s: GameState) {
  s.handNumber++;
  s.bigBlind = bigBlindAt(s.handNumber);
  s.smallBlind = s.bigBlind / 2;
  const [deck, rng] = shuffle(DECK, s.rng);
  s.rng = rng;
  s.board = [];
  for (const p of s.players) {
    const playing = p.place === null;
    p.hand = playing ? deck.splice(0, 2) : [];
    p.bet = 0;
    p.put = 0;
    p.folded = !playing;
    p.acted = false;
  }
  s.deck = deck;
  const live = (p: Seat) => p.place === null;
  s.button = nextSeat(s, s.button, live);
  // Mano a mano, o botão põe a cega pequena e fala primeiro antes do flop.
  const small = alive(s).length === 2 ? s.button : nextSeat(s, s.button, live);
  const big = nextSeat(s, small, live);
  pay(s.players[small]!, s.smallBlind);
  pay(s.players[big]!, s.bigBlind);
  s.current = s.bigBlind;
  s.minRaise = s.bigBlind;
  s.turn = null;
  advance(s, big);
}

const needsToAct = (s: GameState) => (p: Seat) => p.place === null && !p.folded && p.stack > 0 && (!p.acted || p.bet < s.current);

/** Depois de uma ação: passa a vez, abre a próxima carta ou fecha a mão. */
function advance(s: GameState, from: number) {
  const live = inHand(s);
  if (live.length === 1) return finishHand(s);
  const withChips = live.filter((p) => p.stack > 0);
  // Só um ainda tem fichas e já cobriu todo mundo: não há mais o que apostar.
  const settled = withChips.length === 0 || (withChips.length === 1 && withChips[0]!.bet >= Math.max(...live.map((p) => p.bet)));
  if (!settled) {
    const next = nextSeat(s, from, needsToAct(s));
    if (next >= 0) {
      s.turn = next;
      return;
    }
  }
  // Rodada fechada: abre a próxima carta (ou todas, se ninguém mais pode apostar).
  for (const p of s.players) {
    p.bet = 0;
    p.acted = false;
  }
  s.current = 0;
  s.minRaise = s.bigBlind;
  if (s.board.length === 5) return finishHand(s);
  s.board.push(...s.deck.splice(0, s.board.length ? 1 : 3));
  if (inHand(s).filter((p) => p.stack > 0).length < 2) return advance(s, s.button);
  const first = nextSeat(s, s.button, needsToAct(s));
  s.turn = first;
}

/** Divide o pote (com potes paralelos de quem foi all-in), marca quem saiu e dá a próxima mão. */
function finishHand(s: GameState) {
  const live = inHand(s);
  const showdown = live.length > 1;
  const strength = new Map<PlayerId, number>(live.map((p) => [p.id, showdown ? evaluate([...p.hand, ...s.board]) : 1]));
  const won = new Map<PlayerId, number>();
  const put = new Map(s.players.map((p) => [p.id, p.put]));
  // Ordem para as fichas que não dividem por igual: a partir de quem está depois do botão.
  const order = s.players.map((_, i) => s.players[(s.button + 1 + i) % s.players.length]!);
  let leftover = 0;
  while ([...put.values()].some((v) => v > 0)) {
    const layer = Math.min(...[...put.values()].filter((v) => v > 0));
    const contributors = order.filter((p) => put.get(p.id)! > 0);
    let pot = layer * contributors.length + leftover;
    leftover = 0;
    for (const p of contributors) put.set(p.id, put.get(p.id)! - layer);
    const eligible = contributors.filter((p) => !p.folded);
    if (!eligible.length) {
      leftover = pot;
      continue;
    }
    const best = Math.max(...eligible.map((p) => strength.get(p.id)!));
    const winners = eligible.filter((p) => strength.get(p.id) === best);
    const share = Math.floor(pot / winners.length);
    winners.forEach((p, i) => won.set(p.id, (won.get(p.id) ?? 0) + share + (i < pot - share * winners.length ? 1 : 0)));
    pot = 0;
  }
  if (leftover) won.set(live[0]!.id, (won.get(live[0]!.id) ?? 0) + leftover);
  for (const p of s.players) p.stack += won.get(p.id) ?? 0;

  const shown: Shown[] = showdown ? live.map((p) => ({ playerId: p.id, cards: p.hand, hand: handName(strength.get(p.id)!) })) : [];
  const best = showdown ? Math.max(...strength.values()) : null;

  // Quem zerou sai. Saindo juntos, fica melhor colocado quem começou a mão com mais fichas.
  const busted = s.players.filter((p) => p.place === null && p.stack === 0);
  const remaining = alive(s).length - busted.length;
  for (const p of busted) p.place = remaining + 1 + busted.filter((q) => q.put > p.put).length;

  const result: HandResult = {
    id: s.handNumber,
    board: s.board,
    shown,
    wins: s.players.filter((p) => won.has(p.id)).map((p) => ({ playerId: p.id, amount: won.get(p.id)! })),
    winningHand: best === null ? null : handName(best),
    busted: busted.map((p) => p.id),
  };
  s.lastHand = result;
  s.turn = null;

  const left = alive(s);
  if (left.length === 1) {
    left[0]!.place = 1;
    s.winner = s.players.indexOf(left[0]!);
    s.phase = 'gameover';
    return;
  }
  startHand(s);
}

export function applyAction(state: GameState, action: Action): { ok: true; state: GameState } | { ok: false; error: string } {
  if (state.phase === 'gameover') return { ok: false, error: 'A partida já acabou.' };
  const k = state.turn;
  if (k === null || state.players[k]!.id !== action.playerId) return { ok: false, error: 'Não é a sua vez.' };
  const s: GameState = structuredClone(state);
  const p = s.players[k]!;
  const toCall = Math.min(s.current - p.bet, p.stack);
  let type = action.type;
  if (type === 'timeout') type = toCall > 0 ? 'fold' : 'call';

  if (type === 'fold') {
    p.folded = true;
    say(s, p.id, 'Desisto');
  } else if (type === 'call') {
    say(s, p.id, toCall === 0 ? 'Mesa' : toCall === p.stack ? 'All-in!' : 'Pago');
    pay(p, toCall);
  } else if (type === 'raise') {
    const max = p.bet + p.stack;
    const asked = Math.floor(Number((action as { to: unknown }).to));
    if (!Number.isFinite(asked)) return { ok: false, error: 'Valor de aposta inválido.' };
    if (max <= s.current) return { ok: false, error: 'Você não tem fichas para aumentar.' };
    const to = Math.min(max, Math.max(asked, s.current + s.minRaise));
    const raise = to - s.current;
    say(s, p.id, to === max ? 'All-in!' : s.current > 0 ? 'Aumento' : 'Aposto');
    pay(p, to - p.bet);
    // Aumento cheio reabre a rodada para todos; all-in menor que o aumento mínimo só cobra a diferença.
    if (raise >= s.minRaise) {
      s.minRaise = raise;
      for (const q of s.players) q.acted = false;
    }
    s.current = to;
  } else {
    return { ok: false, error: 'Ação desconhecida.' };
  }
  p.acted = true;
  s.step++;
  advance(s, k);
  return { ok: true, state: s };
}

/** Quem age agora, ou ninguém. */
export function turnOf(s: GameState): PlayerId | null {
  return s.turn === null || s.phase === 'gameover' ? null : s.players[s.turn]!.id;
}

export function viewFor(s: GameState, playerId: PlayerId): PlayerView {
  const me = s.players.find((p) => p.id === playerId);
  const mine = me && s.turn !== null && s.players[s.turn] === me;
  const hand = me?.hand ?? [];
  const playing = !!me && me.place === null && !me.folded;
  const nextLevel = s.handNumber - ((s.handNumber - 1) % HANDS_PER_LEVEL) + HANDS_PER_LEVEL;
  return {
    me: playerId,
    hand,
    myHandName: playing && s.board.length >= 3 ? handName(evaluate([...hand, ...s.board])) : null,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, stack: p.stack, bet: p.bet, folded: p.folded, place: p.place,
      inHand: p.place === null && !p.folded, allIn: p.place === null && !p.folded && p.stack === 0,
    })),
    board: s.board,
    pot: s.players.reduce((n, p) => n + p.put, 0),
    handNumber: s.handNumber,
    button: s.players[s.button]!.id,
    smallBlind: s.smallBlind,
    bigBlind: s.bigBlind,
    nextBlinds: { big: bigBlindAt(nextLevel), atHand: nextLevel },
    turn: turnOf(s),
    phase: s.phase,
    toCall: mine ? Math.min(s.current - me.bet, me.stack) : 0,
    raise: mine && me.bet + me.stack > s.current ? { min: Math.min(me.bet + me.stack, s.current + s.minRaise), max: me.bet + me.stack } : null,
    current: s.current,
    lastHand: s.lastHand,
    speech: s.speech,
    winner: s.winner === null ? null : s.players[s.winner]!.id,
    step: s.step,
  };
}
