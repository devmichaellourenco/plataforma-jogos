import { seedFrom, shuffle } from '../../common/rng';
import { DECK, evaluate, handName } from './cards';
import type { Action, ApplyResult, GameState, HandResult, PlayerId, PlayerView, Seat } from './types';

/** Fichas da mesa de cada um no começo do torneio. */
export const START_STACK = 1500;
/** As cegas sobem a cada tantas mãos. */
export const HANDS_PER_LEVEL = 5;
/** Cega grande de cada nível. Depois do último, dobra a cada nível: assim toda partida acaba. */
export const BIG_BLINDS = [20, 30, 50, 100, 150, 200, 300, 500, 800, 1200] as const;

export function bigBlindAt(level: number): number {
  const last = BIG_BLINDS.length - 1;
  return level <= last ? BIG_BLINDS[level]! : BIG_BLINDS[last]! * 2 ** (level - last);
}

const levelOf = (handNumber: number) => Math.floor((handNumber - 1) / HANDS_PER_LEVEL);
const seatOf = (s: GameState, id: PlayerId): number => s.players.findIndex((p) => p.id === id);
/** Ainda no torneio. */
const playing = (p: Seat) => p.place === null;
/** Ainda disputa esta mão. */
const inHand = (p: Seat) => playing(p) && !p.folded && p.hand.length > 0;

/** Próximo lugar depois de `from` de quem ainda está no torneio. */
function nextPlaying(players: Seat[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const j = (from + i) % players.length;
    if (playing(players[j]!)) return j;
  }
  return from;
}

const say = (s: GameState, playerId: PlayerId, text: string): GameState => ({ ...s, speech: { id: (s.speech?.id ?? 0) + 1, playerId, text } });

/** Põe fichas no pote, até o que a pessoa tem. */
function pay(p: Seat, amount: number): Seat {
  const v = Math.min(amount, p.stack);
  return { ...p, stack: p.stack - v, bet: p.bet + v, put: p.put + v };
}

export function createGame(players: { id: PlayerId; name: string }[], seed: string): GameState {
  if (players.length < 2 || players.length > 6) throw new Error('Poker é para 2 a 6 jogadores.');
  const rng = seedFrom(seed);
  const start: GameState = {
    players: players.map((p) => ({ id: p.id, name: p.name, stack: START_STACK, hand: [], folded: false, bet: 0, put: 0, acted: false, place: null })),
    handNumber: 0,
    // O botão anda antes da primeira mão: quem começa sai do mesmo sorteio do baralho.
    button: rng % players.length,
    smallBlind: 0, bigBlind: 0, board: [], deck: [], phase: 'bet', turn: -1, currentBet: 0, minRaise: 0,
    lastHand: null, speech: null, step: 0, rng,
  };
  return deal(start);
}

function deal(s: GameState): GameState {
  const handNumber = s.handNumber + 1;
  const bigBlind = bigBlindAt(levelOf(handNumber));
  const smallBlind = bigBlind / 2;
  const [deck, rng] = shuffle(DECK, s.rng);
  let next = 0;
  let players = s.players.map((p): Seat => ({
    ...p, bet: 0, put: 0, acted: false, folded: !playing(p),
    hand: playing(p) ? [deck[next++]!, deck[next++]!] : [],
  }));
  const button = nextPlaying(players, s.button);
  // Mano a mano, o botão põe a cega pequena e fala primeiro antes do flop.
  const small = players.filter(playing).length === 2 ? button : nextPlaying(players, button);
  const big = nextPlaying(players, small);
  players = players.map((p, i) => (i === small ? pay(p, smallBlind) : i === big ? pay(p, bigBlind) : p));
  return advance({
    ...s, players, handNumber, button, smallBlind, bigBlind, board: [], deck: deck.slice(next), rng,
    phase: 'bet', currentBet: bigBlind, minRaise: bigBlind, turn: -1,
  }, big);
}

/** Precisa falar nesta rodada: está na mão, tem fichas e ainda não respondeu à maior aposta. */
const owes = (p: Seat, currentBet: number) => inHand(p) && p.stack > 0 && (!p.acted || p.bet < currentBet);

/** Passa a vez para o próximo que precisa falar depois de `from`; sem ninguém, fecha a rodada. */
function advance(s: GameState, from: number): GameState {
  const live = s.players.filter(inHand);
  if (live.length === 1) return finishHand(s);
  const withChips = live.filter((p) => p.stack > 0);
  const top = Math.max(...live.map((p) => p.bet));
  // Só um ainda tem fichas e já cobriu a aposta: não há com quem apostar.
  const nobody = withChips.length === 0 || (withChips.length === 1 && withChips[0]!.bet >= top);
  if (!nobody) {
    for (let i = 1; i <= s.players.length; i++) {
      const j = (from + i) % s.players.length;
      if (owes(s.players[j]!, s.currentBet)) return { ...s, turn: j };
    }
  }
  return endStreet(s);
}

/** Fecha a rodada de apostas: abre as próximas cartas da mesa ou vai à abertura das mãos. */
function endStreet(s: GameState): GameState {
  const players = s.players.map((p) => ({ ...p, bet: 0, acted: false }));
  if (s.board.length === 5) return finishHand({ ...s, players });
  const n = s.board.length === 0 ? 3 : 1;
  const next: GameState = { ...s, players, board: [...s.board, ...s.deck.slice(0, n)], deck: s.deck.slice(n), currentBet: 0, minRaise: s.bigBlind, turn: -1 };
  // Todos (ou todos menos um) estão all-in: as cartas saem até o fim, sem apostas.
  if (players.filter((p) => inHand(p) && p.stack > 0).length < 2) return endStreet(next);
  return advance(next, next.button);
}

/** Paga os potes, tira quem ficou sem fichas e dá a mão seguinte (ou encerra o torneio). */
function finishHand(s: GameState): GameState {
  const n = s.players.length;
  const live = s.players.map(inHand);
  const showdown = live.filter(Boolean).length > 1;
  const scores = s.players.map((p, i) => (live[i] ? (showdown ? evaluate([...p.hand, ...s.board]) : 1) : -1));
  const won = new Array<number>(n).fill(0);
  const put = s.players.map((p) => p.put);
  // Fichas que sobram sem dono (quem as pôs desistiu) vão para o pote seguinte.
  let carry = 0;
  // Ímpar de divisão: vai para o primeiro vencedor depois do botão.
  const order = Array.from({ length: n }, (_, i) => (s.button + 1 + i) % n);
  while (put.some((x) => x > 0)) {
    const layer = Math.min(...put.filter((x) => x > 0));
    const contributors = order.filter((i) => put[i]! > 0);
    const pot = layer * contributors.length + carry;
    carry = 0;
    for (const i of contributors) put[i]! -= layer;
    const eligible = contributors.filter((i) => live[i]);
    if (!eligible.length) {
      carry = pot;
      continue;
    }
    const best = Math.max(...eligible.map((i) => scores[i]!));
    const winners = eligible.filter((i) => scores[i] === best);
    const share = Math.floor(pot / winners.length);
    winners.forEach((i, k) => (won[i]! += share + (k < pot - share * winners.length ? 1 : 0)));
  }
  if (carry) won[order.find((i) => live[i])!]! += carry;

  let players = s.players.map((p, i) => ({ ...p, stack: p.stack + won[i]! }));
  // Quem zerou sai do torneio. Saindo na mesma mão, fica à frente quem começou a mão com mais fichas.
  const busted = players.filter((p) => playing(p) && p.stack === 0);
  const left = players.filter((p) => playing(p) && p.stack > 0).length;
  players = players.map((p) => (busted.includes(p) ? { ...p, place: left + 1 + busted.filter((o) => o.put > p.put).length } : p));

  const best = Math.max(...scores);
  const lastHand: HandResult = {
    id: (s.lastHand?.id ?? 0) + 1,
    handNumber: s.handNumber,
    board: s.board,
    winners: players.flatMap((p, i) => (won[i]! > 0 ? [{ playerId: p.id, amount: won[i]! }] : [])),
    shown: showdown ? s.players.flatMap((p, i) => (live[i] ? [{ playerId: p.id, cards: p.hand, rank: handName(scores[i]!) }] : [])) : [],
    rank: showdown ? handName(best) : '',
    busted: busted.map((p) => p.id),
  };
  const done: GameState = { ...s, players, lastHand };
  if (left === 1) {
    return { ...done, phase: 'gameover', turn: -1, players: players.map((p) => (playing(p) ? { ...p, place: 1 } : p)) };
  }
  return deal(done);
}

export function applyAction(s: GameState, action: Action): ApplyResult {
  if (s.phase === 'gameover') return { ok: false, error: 'A partida acabou.' };
  const seat = seatOf(s, action.playerId);
  if (seat < 0) return { ok: false, error: 'Você não está nesta mesa.' };
  if (seat !== s.turn) return { ok: false, error: 'Não é a sua vez.' };
  const me = s.players[seat]!;
  const toCall = Math.min(s.currentBet - me.bet, me.stack);
  const type = action.type === 'timeout' ? (toCall > 0 ? 'fold' : 'call') : action.type;
  const set = (patch: (p: Seat) => Seat, extra: Partial<GameState> = {}): GameState => ({
    ...s, ...extra, step: s.step + 1, players: s.players.map((p, i) => (i === seat ? { ...patch(p), acted: true } : p)),
  });

  let next: GameState;
  if (type === 'fold') {
    next = say(set((p) => ({ ...p, folded: true })), me.id, 'Passo');
  } else if (type === 'call') {
    const text = toCall === 0 ? 'Mesa' : toCall === me.stack ? 'All-in!' : 'Pago';
    next = say(set((p) => pay(p, toCall)), me.id, text);
  } else if (type === 'raise') {
    const to = (action as { to: unknown }).to;
    if (typeof to !== 'number' || !Number.isInteger(to)) return { ok: false, error: 'Valor inválido.' };
    const max = me.bet + me.stack;
    if (max <= s.currentBet) return { ok: false, error: 'Você só pode pagar ou desistir.' };
    // Abaixo do mínimo sobe para o mínimo; acima do que tem vira all-in.
    const target = Math.min(max, Math.max(to, s.currentBet + s.minRaise));
    const raise = target - s.currentBet;
    // Aumento inteiro reabre a vez de todos; all-in curto só obriga a pagar a diferença.
    const full = raise >= s.minRaise;
    const text = target === max ? 'All-in!' : s.currentBet === 0 ? 'Aposto' : 'Aumento';
    next = set((p) => pay(p, target - p.bet), { currentBet: target, minRaise: full ? raise : s.minRaise });
    if (full) next = { ...next, players: next.players.map((p, i) => (i === seat ? p : { ...p, acted: false })) };
    next = say(next, me.id, text);
  } else {
    return { ok: false, error: 'Jogada desconhecida.' };
  }
  return { ok: true, state: advance(next, seat) };
}

/** Quem vai somar o pote: o que já foi posto nas rodadas anteriores e nesta. */
const potOf = (s: GameState) => s.players.reduce((t, p) => t + p.put, 0);

export function viewFor(s: GameState, playerId: PlayerId): PlayerView {
  const seat = seatOf(s, playerId);
  const me = s.players[seat];
  const myTurn = seat >= 0 && seat === s.turn && s.phase === 'bet';
  const max = me ? me.bet + me.stack : 0;
  const canRaise = myTurn && max > s.currentBet;
  const champion = s.players.find((p) => p.place === 1);
  return {
    me: playerId,
    hand: me?.hand ?? [],
    players: s.players.map((p) => ({
      id: p.id, name: p.name, stack: p.stack, bet: p.bet, folded: p.folded, inHand: inHand(p), allIn: inHand(p) && p.stack === 0, place: p.place,
    })),
    handNumber: s.handNumber,
    button: s.players[s.button]!.id,
    smallBlind: s.smallBlind,
    bigBlind: s.bigBlind,
    nextLevelIn: HANDS_PER_LEVEL - ((s.handNumber - 1) % HANDS_PER_LEVEL),
    board: s.board,
    pot: potOf(s),
    turn: s.phase === 'bet' && s.turn >= 0 ? s.players[s.turn]!.id : null,
    phase: s.phase,
    toCall: me && myTurn ? Math.min(s.currentBet - me.bet, me.stack) : 0,
    minRaiseTo: canRaise ? Math.min(max, s.currentBet + s.minRaise) : null,
    maxRaiseTo: canRaise ? max : null,
    myRank: me && inHand(me) && s.board.length >= 3 ? handName(evaluate([...me.hand, ...s.board])) : '',
    lastHand: s.lastHand,
    speech: s.speech,
    winner: s.phase === 'gameover' && champion ? champion.id : null,
    step: s.step,
  };
}
