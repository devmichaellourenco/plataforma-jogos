import { seedFrom, shuffle } from '../../common/rng';
import { DECK, strength } from './cards';
import type { Action, GameState, PlayerId, PlayerView, Team, Variant } from './types';

export const TARGET = 12;
/** Quanto vale a mão em cada pedido, no paulista. */
export const STEPS = [1, 3, 6, 9, 12] as const;

/** O que muda entre os dois trucos. */
export const RULES: Record<Variant, {
  /** Valor da mão sem pedido e depois de cada pedido (truco, seis, nove, doze). */
  steps: readonly number[];
  /** Pontos da mão de onze (de dez, no mineiro). */
  eleven: number;
  /** Quanto vale a mão de onze aceita. */
  elevenValue: number;
  /** 11 a 11 vira mão de ferro (às cegas). */
  ironHand: boolean;
  /** Tem carta virada definindo a manilha. */
  vira: boolean;
}> = {
  paulista: { steps: STEPS, eleven: 11, elevenValue: 3, ironHand: true, vira: true },
  mineiro: { steps: [2, 4, 8, 10, 12], eleven: 10, elevenValue: 4, ironHand: false, vira: false },
};
const SHOUTS = ['', 'Truco!', 'Seis!', 'Nove!', 'Doze!'];

/** O grito de cada pedido pelo valor que a mão passa a valer. */
export function shoutFor(variant: Variant, to: number): string {
  return SHOUTS[RULES[variant].steps.indexOf(to)] ?? 'Truco!';
}

const teamOf = (seat: number): Team => (seat % 2) as Team;
const other = (team: Team): Team => (team === 0 ? 1 : 0);
const nextStep = (s: GameState, value: number): number => {
  const steps = RULES[s.variant].steps;
  return steps[steps.indexOf(value) + 1]!;
};
const seatOf = (s: GameState, id: PlayerId): number => s.players.findIndex((p) => p.id === id);
/** Quem responde por um time: o primeiro lugar dele depois de `from`. */
const spokesman = (s: GameState, team: Team, from: number): number => {
  for (let i = 1; i <= s.players.length; i++) {
    const seat = (from + i) % s.players.length;
    if (teamOf(seat) === team) return seat;
  }
  return from;
};

export function createGame(players: { id: PlayerId; name: string }[], seed: string, variant: Variant = 'paulista'): GameState {
  if (players.length !== 2 && players.length !== 4) throw new Error('Truco é para 2 ou 4 jogadores.');
  const start: GameState = {
    variant,
    players: players.map((p) => ({ id: p.id, name: p.name, hand: [] })),
    score: [0, 0], handNumber: 0, dealer: 0, turn: 0, phase: 'play', vira: null, table: [], tricks: [], value: RULES[variant].steps[0]!,
    raisedBy: null, raise: null, locked: false, blind: false, lastTrick: null, lastHand: null, speech: null,
    winner: null, step: 0, rng: seedFrom(seed),
  };
  // Quem dá as cartas na primeira mão sai do mesmo sorteio do baralho.
  start.dealer = start.rng % players.length;
  return deal(start);
}

function deal(s: GameState): GameState {
  const [deck, rng] = shuffle(DECK, s.rng);
  const n = s.players.length;
  const dealer = (s.dealer + 1) % n;
  const lead = (dealer + 1) % n;
  const rules = RULES[s.variant];
  const [a, b] = s.score.map((x) => x === rules.eleven) as [boolean, boolean];
  const next: GameState = {
    ...s, rng, dealer, handNumber: s.handNumber + 1, turn: lead, phase: 'play',
    players: s.players.map((p, i) => ({ ...p, hand: deck.slice(i * 3, i * 3 + 3).sort((x, y) => x - y) })),
    vira: rules.vira ? deck[n * 3]! : null, table: [], tricks: [], value: rules.steps[0]!, raisedBy: null, raise: null,
    locked: a || b, blind: a && b && rules.ironHand,
  };
  // Só um lado na mão de onze: ele vê as cartas e decide se joga valendo mais ou corre e entrega o valor da mão.
  return a !== b ? { ...next, phase: 'eleven', turn: spokesman(next, a ? 0 : 1, dealer) } : next;
}

function endHand(s: GameState, team: Team | null, points: number, how: 'vazas' | 'correu'): GameState {
  const score: [number, number] = [...s.score];
  if (team !== null) score[team] = Math.min(TARGET, score[team] + points);
  const done = { ...s, score, lastHand: { id: (s.lastHand?.id ?? 0) + 1, team, points: team === null ? 0 : points, how } };
  if (team !== null && score[team] >= TARGET) return { ...done, phase: 'gameover', winner: team, table: [], raise: null };
  return deal(done);
}

/** Quem leva a mão pelas vazas até aqui; undefined enquanto está aberta, null se ninguém leva. */
export function handWinner(tricks: (Team | null)[]): Team | null | undefined {
  const [a, b, c] = tricks;
  if (tricks.length < 2) return undefined;
  if (a === null && b !== null) return b;
  if (a !== null && (b === null || a === b)) return a;
  if (tricks.length < 3) return undefined;
  return c !== null ? c : a;
}

const say = (s: GameState, playerId: PlayerId, text: string): GameState => ({ ...s, speech: { id: (s.speech?.id ?? 0) + 1, playerId, text } });

/**
 * O lugar pode agir agora? Na vez de jogar, só quem está na vez. Pedido de aumento e mão de onze
 * são respondidos pela dupla: qualquer um dos dois fala por ela.
 */
export function canAct(s: GameState, seat: number): boolean {
  if (s.phase === 'gameover' || seat < 0) return false;
  if (s.phase === 'raise' || s.phase === 'eleven') return teamOf(seat) === teamOf(s.turn);
  return seat === s.turn;
}

/** Quem pode responder pela dupla agora: quem está na vez e, em duplas, o parceiro. */
export function answerers(s: GameState): number[] {
  if (s.phase !== 'raise' && s.phase !== 'eleven') return [s.turn];
  return s.players.map((_, i) => (s.turn + i) % s.players.length).filter((seat) => teamOf(seat) === teamOf(s.turn));
}

/** Valor que o time do lugar pode pedir agora; null quando não pode. */
export function raiseFor(s: GameState, seat: number): number | null {
  const team = teamOf(seat);
  if (!canAct(s, seat) || s.locked) return null;
  if (s.phase === 'raise') return s.raise!.to < TARGET ? nextStep(s, s.raise!.to) : null;
  return s.phase === 'play' && s.raisedBy !== team && s.value < TARGET ? nextStep(s, s.value) : null;
}

type Result = { ok: true; state: GameState } | { ok: false; error: string };
const no = (error: string): Result => ({ ok: false, error });

export function applyAction(state: GameState, action: Action): Result {
  if (state.phase === 'gameover') return no('A partida acabou.');
  const seat = seatOf(state, action.playerId);
  if (!canAct(state, seat)) return no('Não é a sua vez.');
  const s: GameState = { ...state, step: state.step + 1 };
  const me = action.playerId;
  const team = teamOf(seat);

  switch (action.type) {
    case 'timeout': {
      // Tempo esgotado: corre do pedido, joga a mão de onze ou solta a carta mais fraca.
      if (state.phase === 'raise') return applyAction(state, { type: 'run', playerId: me });
      if (state.phase === 'eleven') return applyAction(state, { type: 'accept', playerId: me });
      const { hand } = state.players[seat]!;
      const weakest = hand.reduce((best, c, i) => (strength(c, state.vira) < strength(hand[best]!, state.vira) ? i : best), 0);
      return applyAction(state, { type: 'play', playerId: me, index: weakest });
    }
    case 'raise': {
      const to = raiseFor(state, seat);
      if (to === null) return no('Você não pode pedir aumento agora.');
      // Responder com aumento é aceitar o pedido anterior e subir.
      const base = s.raise ? { ...s, value: s.raise.to, raisedBy: s.raise.team } : s;
      const back = s.raise?.back ?? me;
      return { ok: true, state: say({ ...base, phase: 'raise', raise: { team, by: me, to, back }, turn: spokesman(s, other(team), seat) }, me, shoutFor(s.variant, to)) };
    }
    case 'accept': {
      if (s.phase === 'eleven') return { ok: true, state: say({ ...s, phase: 'play', value: RULES[s.variant].elevenValue, turn: (s.dealer + 1) % s.players.length }, me, 'Vamos jogar!') };
      if (s.phase !== 'raise' || !s.raise) return no('Não há pedido para aceitar.');
      return { ok: true, state: say({ ...s, phase: 'play', value: s.raise.to, raisedBy: s.raise.team, turn: seatOf(s, s.raise.back), raise: null }, me, 'Desce!') };
    }
    case 'run': {
      if (s.phase === 'eleven') return { ok: true, state: endHand(say(s, me, 'Corri!'), other(team), s.value, 'correu') };
      if (s.phase !== 'raise' || !s.raise) return no('Não há pedido para correr.');
      return { ok: true, state: endHand(say(s, me, 'Corri!'), s.raise.team, s.value, 'correu') };
    }
    case 'play': {
      if (s.phase !== 'play') return no('Responda ao pedido primeiro.');
      const played = Number.isInteger(action.index) ? s.players[seat]!.hand[action.index] : undefined;
      if (played === undefined) return no('Essa carta não está na sua mão.');
      if (action.hidden && s.tricks.length === 0) return no('Na primeira vaza a carta vai aberta.');
      const players = s.players.map((p, i) => (i === seat ? { ...p, hand: p.hand.filter((_, k) => k !== action.index) } : p));
      const table = [...s.table, { playerId: me, card: action.hidden ? null : played }];
      if (table.length < players.length) return { ok: true, state: { ...s, players, table, turn: (seat + 1) % players.length } };
      return { ok: true, state: closeTrick({ ...s, players, table }) };
    }
    default:
      return no('Jogada inválida.');
  }
}

function closeTrick(s: GameState): GameState {
  const power = s.table.map((p) => strength(p.card, s.vira));
  const best = Math.max(...power);
  const top = s.table.filter((_, i) => power[i] === best).map((p) => seatOf(s, p.playerId));
  const tied = top.some((seat) => teamOf(seat) !== teamOf(top[0]!));
  // Empate: quem empatou por último torna a começar.
  const lead = tied ? top[top.length - 1]! : top[0]!;
  const tricks = [...s.tricks, tied ? null : teamOf(lead)];
  const next: GameState = {
    ...s, tricks, table: [], turn: lead,
    lastTrick: { id: (s.lastTrick?.id ?? 0) + 1, plays: s.table, winner: tied ? null : s.players[lead]!.id },
  };
  const winner = handWinner(tricks);
  return winner === undefined ? next : endHand(next, winner, s.value, 'vazas');
}

export function viewFor(s: GameState, playerId: PlayerId): PlayerView {
  const seat = seatOf(s, playerId);
  if (seat < 0) throw new Error('Jogador desconhecido.');
  return {
    variant: s.variant,
    me: playerId,
    myTeam: teamOf(seat),
    hand: s.players[seat]!.hand.map((c) => (s.blind ? null : c)),
    players: s.players.map((p, i) => ({ id: p.id, name: p.name, team: teamOf(i), cards: p.hand.length })),
    score: s.score, handNumber: s.handNumber, dealer: s.players[s.dealer]!.id,
    turn: s.phase === 'gameover' ? null : s.players[s.turn]!.id,
    phase: s.phase, vira: s.vira, table: s.table, tricks: s.tricks, value: s.value, raise: s.raise,
    canRaiseTo: raiseFor(s, seat),
    answering: s.phase !== 'play' && s.phase !== 'gameover' && canAct(s, seat),
    // Mão de onze em duplas: a dupla com 11 vê as cartas do parceiro para decidir.
    partnerHand: s.phase === 'eleven' && s.players.length === 4 && teamOf(seat) === teamOf(s.turn) ? s.players[(seat + 2) % 4]!.hand : null,
    blind: s.blind, lastTrick: s.lastTrick, lastHand: s.lastHand,
    speech: s.speech, winner: s.winner, step: s.step,
  };
}
