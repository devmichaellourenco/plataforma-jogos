/**
 * Motor do Sertão Fértil: a roça de uma conta e tudo o que se faz nela.
 * Puro: o relógio chega em `now` (milissegundos) e o sorteio vem do `rng` guardado na própria roça.
 * Cada função devolve uma roça nova; a recebida não muda.
 */
import { nextRandom, seedFrom } from '../../common/rng';
import {
  ALBUM_PRIZES, ANIMALS, DECOR, DECOR_SPOTS, FESTAS, WEEK_POINTS, ROCADO, SOILS, CROP, CROPS, DAILY, LUCK, NEIGHBOR_GIFTS, EXCHANGE, GEMS, GOALS, HOUSES, ITEMS, MEDALS, MILL, PRODUCTS, gemsFor, ripenGems, IMPROVEMENTS, MAX_PLOTS, NEIGHBORS, PERKS, PLOT_PRICES, PROBLEM_KINDS, PROBLEM_LOSS, START_COINS, START_PLOTS, levelOf, xpForLevel,
  type AnimalProduct, type CropId, type DecorId, type Festa, type FestaId, type GoalId, type ImprovementId, type ItemId, type ProblemKind, type ProductId,
} from './crops';

export interface Problem {
  kind: ProblemKind;
  /** Quando aparece no canteiro. */
  at: number;
  fixed: boolean;
}

export interface Planting {
  crop: CropId;
  plantedAt: number;
  readyAt: number;
  /** Sorteados ao plantar; só aparecem na hora deles. */
  problems: Problem[];
  /** Contas que já beliscaram este canteiro. */
  pinchedBy: string[];
  /** Unidades que os vizinhos já levaram. */
  pinched: number;
  /** Unidades a mais na colheita, das melhorias que a roça tinha ao plantar (curral). Plantios antigos não têm. */
  extra?: number;
  /** Pé que rebrota: colheitas que ainda dá, contando a que está crescendo. */
  harvestsLeft?: number;
}

export interface FarmState {
  v: 1;
  coins: number;
  xp: number;
  /** Um item por canteiro: vazio (null) ou plantado. */
  plots: (Planting | null)[];
  /** Colheita guardada, esperando venda. */
  barn: Partial<Record<CropId, number>>;
  rng: number;
  /** Dia (horário de Brasília) das contas de ajuda e beliscada abaixo. */
  day: number;
  helpsToday: number;
  pinchesToday: number;
  /** Câmbio: tostões que viraram fichas e fichas que viraram tostões hoje (roças antigas não têm). */
  coinsOutToday?: number;
  chipsInToday?: number;
  /** Trocas feitas desde sempre: dá a chave única de cada lançamento no extrato. */
  exchanges?: number;
  /** Casa atual (índice em HOUSES); roças antigas não têm e ficam na de taipa. */
  house?: number;
  /** Melhorias da terra já compradas. */
  improvements?: ImprovementId[];
  /** Dia (Brasília) em que o pomar foi colhido por último. */
  orchardDay?: number;
  /** Pedidos do atravessador e o dia deles. */
  orders?: Order[];
  ordersDay?: number;
  /** Presente do dia: último dia pego e dias seguidos. */
  giftDay?: number;
  streak?: number;
  /** Itens guardados (adubo, ajudante) e quantos foram comprados hoje com tostões. */
  items?: Partial<Record<ItemId, number>>;
  boughtToday?: Partial<Record<ItemId, number>>;
  /** Até quando o ajudante cuida da roça. */
  helperUntil?: number;
  /** Joias e o extrato delas (cada lançamento com chave única). */
  gems?: number;
  gemsLog?: GemEntry[];
  /** Compras de joias (simuladas) hoje. */
  gemBuysToday?: number;
  /** Produtos guardados (ovos, leite, farinha), esperando venda. */
  products?: Partial<Record<ProductId, number>>;
  /** Desde quando cada bicho está juntando (sem data: já está cheio). */
  animalsAt?: Partial<Record<AnimalProduct, number>>;
  /** Fila da casa de farinha: a hora em que cada fornada fica pronta, em ordem. */
  mill?: number[];
  /** Contas das metas e medalhas já pegas em cada uma (0 a 3). */
  stats?: Partial<Record<GoalId, number>>;
  medals?: Partial<Record<GoalId, number>>;
  /** Vizinhos que já ganharam presente desta roça hoje. */
  giftsSent?: string[];
  /** Presentes de vizinhos esperando para abrir. */
  inbox?: NeighborGift[];
  /** Nível da terra de cada canteiro (índice em SOILS); faltando, terra comum. */
  soil?: number[];
  /** Sequência de colheitas: quantas seguidas e a hora da última. */
  combo?: { n: number; at: number };
  /** Álbum: figurinhas raras achadas de cada colheita e prêmios já pegos. */
  album?: Partial<Record<CropId, number>>;
  albumPrizes?: number;
  /** O que saiu na última colheita (para a tela comemorar). */
  lastHarvest?: HarvestLuck[];
  /** Pontos da semana no ranking da vizinhança (`id` é a semana; em outra semana, valem zero). */
  week?: { id: number; points: number };
  /** Enfeites: os que a roça tem e o que está em cada lugar da cena (null = lugar vazio). */
  decor?: { owned: DecorId[]; placed: (DecorId | null)[] };
  /** Festa em andamento: qual, de que ano (o ano em que começou) e quantas entregas já fez. */
  festa?: { id: FestaId; year: number; step: number };
}

/** Como foi a colheita de um canteiro. */
export interface HarvestLuck {
  plot: number;
  crop: CropId;
  amount: number;
  bounty: boolean;
  rare: boolean;
  combo: number;
  xp: number;
}

/** Presente de um vizinho: um pouco da colheita dele. */
export interface NeighborGift {
  from: string;
  fromName: string;
  crop: CropId;
  amount: number;
  at: number;
}

export interface Order {
  items: { crop: CropId; amount: number }[];
  coins: number;
  xp: number;
  done: boolean;
}

/** Lançamento das joias: entra (positivo) ou sai (negativo), com chave única. */
export interface GemEntry {
  key: string;
  amount: number;
  reason: string;
  at: number;
}

/** Forma de pagar: tostões (o normal) ou joias. */
export type Pay = 'coins' | 'gems';

export type FarmAction =
  | { type: 'plant'; plot: number; crop: CropId }
  | { type: 'tend'; plot: number; problem: ProblemKind }
  | { type: 'harvest'; plot: number }
  | { type: 'harvestAll' }
  | { type: 'uproot'; plot: number }
  | { type: 'sell'; crop: CropId; amount: number }
  | { type: 'sellAll' }
  | { type: 'buyPlot'; pay?: Pay }
  | { type: 'upgradeSoil'; plot: number; pay?: Pay }
  | { type: 'buyRocado'; pay?: Pay }
  | { type: 'buyHouse'; pay?: Pay }
  | { type: 'buyImprovement'; id: ImprovementId; pay?: Pay }
  | { type: 'ripen'; plot: number }
  | { type: 'orchard' }
  | { type: 'deliver'; order: number }
  | { type: 'gift' }
  | { type: 'buyItem'; item: ItemId; pay: 'coins' | 'gems' }
  | { type: 'useItem'; item: ItemId; plot?: number }
  | { type: 'collect'; product: ProductId }
  | { type: 'sellProduct'; product: ProductId; amount: number }
  | { type: 'mill' }
  | { type: 'millNow' }
  | { type: 'claim'; goal: GoalId }
  | { type: 'openGifts' }
  | { type: 'claimAlbum' }
  | { type: 'buyDecor'; decor: DecorId; pay?: Pay }
  | { type: 'placeDecor'; decor: DecorId; spot: number | null }
  | { type: 'festaDeliver' };

/** Pedido recusado, com o motivo para mostrar na tela. */
export class FarmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FarmError';
  }
}

const DAY = 24 * 60 * 60_000;
/** Brasília: UTC−3. O dia da roça vira à meia-noite daqui. */
export const dayOf = (now: number) => Math.floor((now - 3 * 60 * 60_000) / DAY);

/** Semana do ranking: vira na segunda-feira (o dia 0 da conta caiu numa quinta). */
export const weekOf = (now: number) => Math.floor((dayOf(now) + 3) / 7);

/** Pontos desta roça na semana de `now`. */
export const weekPoints = (farm: FarmState, now: number) => (farm.week?.id === weekOf(now) ? farm.week.points : 0);

const addWeekPoints = (farm: FarmState, points: number, now: number): FarmState => ({ ...farm, week: { id: weekOf(now), points: weekPoints(farm, now) + points } });

/** Ano, mês e dia de Brasília de um dia da conta (calendário civil, sem ler relógio). */
function civil(day: number): { y: number; m: number; d: number } {
  const z = day + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d: doy - Math.floor((153 * mp + 2) / 5) + 1 };
}

/** Dia da conta de uma data de Brasília. */
function dayFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m > 2 ? m - 3 : m + 9) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/** A festa que está valendo em `now`: qual, o ano em que começou e a hora em que acaba. */
export function festaAt(now: number): { festa: Festa; year: number; endsAt: number } | null {
  const day = dayOf(now);
  const { y } = civil(day);
  for (const festa of FESTAS) {
    const wraps = festa.to[0] < festa.from[0];
    // Festa que vira o ano (dezembro a janeiro): em janeiro ela é a que começou no ano anterior.
    for (const year of wraps ? [y, y - 1] : [y]) {
      const start = dayFromCivil(year, festa.from[0], festa.from[1]);
      const end = dayFromCivil(wraps ? year + 1 : year, festa.to[0], festa.to[1]);
      if (day >= start && day <= end) return { festa, year, endsAt: (end + 1) * DAY + 3 * 60 * 60_000 };
    }
  }
  return null;
}

/** Entregas que esta roça já fez na festa de agora. */
const festaStep = (farm: FarmState, on: { festa: Festa; year: number }) => (farm.festa?.id === on.festa.id && farm.festa.year === on.year ? farm.festa.step : 0);

const decorOf = (farm: FarmState) => ({ owned: farm.decor?.owned ?? [], placed: Array.from({ length: DECOR_SPOTS }, (_, i) => farm.decor?.placed[i] ?? null) });

export function createFarm(seed: string | number): FarmState {
  return { v: 1, coins: START_COINS, xp: 0, plots: Array.from({ length: START_PLOTS }, () => null), barn: {}, rng: seedFrom(seed), day: 0, helpsToday: 0, pinchesToday: 0 };
}

/** Zera as contas do dia quando o dia virou e sorteia os pedidos do dia. */
function today(state: FarmState, now: number): FarmState {
  const day = dayOf(now);
  let farm = state.day === day ? state : { ...state, day, helpsToday: 0, pinchesToday: 0, coinsOutToday: 0, chipsInToday: 0, boughtToday: {}, gemBuysToday: 0, giftsSent: [] };
  if (farm.ordersDay !== day) {
    const [orders, rng] = rollOrders(farm.rng, levelOf(farm.xp));
    farm = { ...farm, orders, ordersDay: day, rng };
  }
  return farm;
}

/** Pedidos do atravessador: de 1 a 2 colheitas que o nível já planta, pagando mais que o celeiro. */
function rollOrders(rng: number, level: number): [Order[], number] {
  const open = CROPS.filter((c) => c.level <= level);
  const orders: Order[] = [];
  let r: number;
  for (let i = 0; i < DAILY.orders; i++) {
    [r, rng] = nextRandom(rng);
    const kinds = r < 0.5 || open.length < 2 ? 1 : 2;
    const pool = open.slice();
    const items: Order['items'] = [];
    for (let k = 0; k < kinds; k++) {
      [r, rng] = nextRandom(rng);
      const crop = pool.splice(Math.floor(r * pool.length), 1)[0]!;
      [r, rng] = nextRandom(rng);
      items.push({ crop: crop.id, amount: Math.max(2, Math.round(crop.yield * (0.6 + r * 1.2))) });
    }
    const value = items.reduce((s, x) => s + x.amount * CROP[x.crop].price, 0);
    const xp = items.reduce((s, x) => s + (x.amount * CROP[x.crop].xp) / CROP[x.crop].yield, 0);
    orders.push({ items, coins: Math.round(value * DAILY.orderCoins), xp: Math.round(xp * DAILY.orderXp) + 2, done: false });
  }
  return [orders, rng];
}

/** Lança joias no extrato da roça. Chave repetida não lança de novo (devolve a roça igual). */
export function addGems(farm: FarmState, key: string, amount: number, reason: string, now: number): FarmState {
  if (!Number.isInteger(amount) || amount === 0) throw new FarmError('Quantidade inválida.');
  const log = farm.gemsLog ?? [];
  if (log.some((e) => e.key === key)) return farm;
  const gems = (farm.gems ?? 0) + amount;
  if (gems < 0) throw new FarmError('Faltam joias.');
  return { ...farm, gems, gemsLog: [...log, { key, amount, reason, at: now }] };
}

/** Compras simuladas de joias que ainda dá para fazer hoje. */
export const gemBuysLeft = (state: FarmState, now: number) => Math.max(0, GEMS.mockPerDay - (today(state, now).gemBuysToday ?? 0));

/**
 * Credita um pacote de joias pago (`paymentId` é a chave do pagamento: o mesmo aviso duas vezes credita uma vez só).
 * `limited`: compra simulada, com limite por dia.
 */
export function creditGemPack(state: FarmState, pack: { name: string; gems: number }, paymentId: string, limited: boolean, now: number): FarmState {
  const farm = today(state, now);
  if (limited && gemBuysLeft(farm, now) === 0) throw new FarmError(`Compras de teste: até ${GEMS.mockPerDay} por dia. Volte amanhã.`);
  const paid = addGems(farm, `pagamento:${paymentId}`, pack.gems, `Pacote ${pack.name}`, now);
  return paid === farm ? farm : { ...paid, gemBuysToday: (farm.gemBuysToday ?? 0) + 1 };
}

/** Paga `coins` tostões, ou o mesmo em joias. `what` vai no extrato e na mensagem de falta. */
function charge(farm: FarmState, coins: number, pay: Pay | undefined, what: string, now: number): FarmState {
  if (pay === 'gems') {
    const gems = gemsFor(coins);
    if ((farm.gems ?? 0) < gems) throw new FarmError(`Faltam joias: ${what} custa ${gems}.`);
    return addGems(farm, `compra:${(farm.gemsLog ?? []).length + 1}`, -gems, what, now);
  }
  if (farm.coins < coins) throw new FarmError(`Faltam tostões: ${what} custa ${coins}.`);
  return { ...farm, coins: farm.coins - coins };
}

/** Soma `n` na conta de uma meta. */
const count = (farm: FarmState, goal: GoalId, n = 1): FarmState => ({ ...farm, stats: { ...farm.stats, [goal]: (farm.stats?.[goal] ?? 0) + n } });

/** Quantos um bicho já juntou e desde quando (sem data, está cheio). */
export function animalReady(farm: FarmState, product: AnimalProduct, now: number): number {
  const a = ANIMALS[product];
  if (a.needs && !owns(farm.improvements, a.needs)) return 0;
  const at = farm.animalsAt?.[product];
  if (at === undefined) return a.cap;
  return Math.min(a.cap, Math.max(0, Math.floor((now - at) / a.everyMs)));
}

/** Fornadas da fila que já ficaram prontas. */
export const millDone = (farm: FarmState, now: number) => (farm.mill ?? []).filter((t) => t <= now).length;

/** Preço de um item em tostões, no nível da roça. */
export const itemCoins = (item: ItemId, xp: number) => ITEMS[item].coins(levelOf(xp));

/** Problemas que o ajudante resolve: os que aparecem até o fim do turno dele. */
const helped = (p: Planting, until: number | undefined): Planting =>
  until && p.problems.some((x) => !x.fixed && x.at <= until) ? { ...p, problems: p.problems.map((x) => (x.at <= until ? { ...x, fixed: true } : x)) } : p;

function planting(farm: FarmState, plot: number): Planting {
  if (!Number.isInteger(plot) || plot < 0 || plot >= farm.plots.length) throw new FarmError('Canteiro não existe.');
  const p = farm.plots[plot];
  if (!p) throw new FarmError('O canteiro está vazio.');
  return p;
}

const withPlot = (farm: FarmState, plot: number, value: Planting | null): FarmState => ({ ...farm, plots: farm.plots.map((p, i) => (i === plot ? value : p)) });

export const isReady = (p: Planting, now: number) => now >= p.readyAt;

/** Problemas à vista e sem cuidado. Depois de madura, contam os que ficaram até a hora da colheita. */
export const openProblems = (p: Planting, now: number) => p.problems.filter((x) => !x.fixed && x.at <= now);

/** O que o canteiro dá antes das beliscadas: a colheita cheia, menos os problemas que ficaram sem cuidado até amadurecer. */
function grownAmount(p: Planting): number {
  const lost = openProblems(p, p.readyAt).length * PROBLEM_LOSS;
  return Math.max(1, Math.round((CROP[p.crop].yield + (p.extra ?? 0)) * (1 - lost)));
}

// Ajudas das casas e melhorias. Funções puras: a tela usa as mesmas para mostrar os números.

const owns = (improvements: readonly ImprovementId[] | undefined, id: ImprovementId) => (improvements ?? []).includes(id);

/** Tempo de crescimento com o cata-vento. */
export const growTime = (improvements: readonly ImprovementId[] | undefined, crop: CropId) =>
  Math.round(CROP[crop].growMs * (owns(improvements, 'catavento') ? 1 - PERKS.cataventoGrowth : 1));

/** Unidades a mais por canteiro, com o curral. */
export const extraYield = (improvements: readonly ImprovementId[] | undefined, crop: CropId) =>
  owns(improvements, 'curral') ? Math.ceil(CROP[crop].yield * PERKS.curralYield) : 0;

/** Preço de venda de uma unidade, com a casa de farinha. */
export const salePrice = (improvements: readonly ImprovementId[] | undefined, crop: CropId) =>
  crop === 'mandioca' && owns(improvements, 'farinha') ? Math.round(CROP[crop].price * (1 + PERKS.farinhaMandioca)) : CROP[crop].price;

/** Lucro por hora de um canteiro com esta semente (venda menos semente, sem problemas), com as melhorias. */
export const profitPerHour = (improvements: readonly ImprovementId[] | undefined, crop: CropId) =>
  Math.round((((CROP[crop].yield + extraYield(improvements, crop)) * salePrice(improvements, crop) - CROP[crop].seed) / growTime(improvements, crop)) * 3_600_000);

/** A semente que mais rende por hora entre as que o nível já planta. */
export const bestSeed = (improvements: readonly ImprovementId[] | undefined, level: number): CropId =>
  CROPS.filter((c) => c.level <= level).reduce((best, c) => (profitPerHour(improvements, c.id) > profitPerHour(improvements, best.id) ? c : best)).id;

/** XP de um cuidado, com o jardim. */
export const tendXp = (improvements: readonly ImprovementId[] | undefined) => 1 + (owns(improvements, 'jardim') ? PERKS.jardimTendXp : 0);

/** XP da colheita, com o bônus da casa. */
export const harvestXp = (house: number | undefined, crop: CropId) => Math.round(CROP[crop].xp * (1 + (HOUSES[house ?? 0]?.xpBonus ?? 0)));

/** Ajudas que rendem por dia, com a casa. */
export const helpLimit = (house: number | undefined) => NEIGHBORS.helpsPerDay + (HOUSES[house ?? 0]?.extraHelps ?? 0);

/** Tudo o que os vizinhos podem levar deste canteiro: o dono fica com pelo menos 70%. */
export const pinchCap = (p: Planting) => Math.floor(grownAmount(p) * NEIGHBORS.pinchShare);

/** Quanto o canteiro dá agora (pronto para colher): o que cresceu menos o que os vizinhos levaram. */
export const harvestAmount = (p: Planting) => grownAmount(p) - p.pinched;

/** Sorteia os problemas de uma planta: nenhum (metade das vezes), um ou dois, sempre diferentes, entre 15% e 85% do crescimento. */
function rollProblems(rng: number, plantedAt: number, growMs: number, improvements?: readonly ImprovementId[]): [Problem[], number] {
  let r: number;
  [r, rng] = nextRandom(rng);
  const count = r < 0.5 ? 0 : r < 0.85 ? 1 : 2;
  const kinds = PROBLEM_KINDS.slice();
  const problems: Problem[] = [];
  for (let i = 0; i < count; i++) {
    [r, rng] = nextRandom(rng);
    const kind = kinds.splice(Math.floor(r * kinds.length), 1)[0]!;
    [r, rng] = nextRandom(rng);
    problems.push({ kind, at: plantedAt + Math.round(growMs * (0.15 + 0.7 * r)), fixed: false });
  }
  problems.sort((a, b) => a.at - b.at);
  // Açude acaba com a terra seca; a cisterna tira metade das vezes (um sorteio a mais só para quem tem).
  const kept: Problem[] = [];
  for (const x of problems) {
    if (x.kind === 'seca' && owns(improvements, 'acude')) continue;
    if (x.kind === 'seca' && owns(improvements, 'cisterna')) {
      [r, rng] = nextRandom(rng);
      if (r < PERKS.cisternaSkipDry) continue;
    }
    kept.push(x);
  }
  return [kept, rng];
}

/** Próxima casa à venda, ou null se já é a sede da fazenda. */
export function nextHouse(farm: FarmState): { name: string; price: number; level: number } | null {
  return HOUSES[(farm.house ?? 0) + 1] ?? null;
}

/** Próximo canteiro à venda, ou null se a roça já está no tamanho máximo. */
export function nextPlot(farm: FarmState): { price: number; level: number } | null {
  return PLOT_PRICES[farm.plots.length - START_PLOTS] ?? null;
}

function sellCrop(farm: FarmState, crop: CropId, amount: number): FarmState {
  const have = farm.barn[crop] ?? 0;
  if (!Number.isInteger(amount) || amount < 1) throw new FarmError('Quantidade inválida.');
  if (amount > have) throw new FarmError('Não tem tanto no celeiro.');
  const barn = { ...farm.barn };
  if (have === amount) delete barn[crop];
  else barn[crop] = have - amount;
  const coins = amount * salePrice(farm.improvements, crop);
  return count({ ...farm, barn, coins: farm.coins + coins }, 'vendas', coins);
}

function sellProduct(farm: FarmState, product: ProductId, amount: number): FarmState {
  const have = farm.products?.[product] ?? 0;
  if (!Number.isInteger(amount) || amount < 1) throw new FarmError('Quantidade inválida.');
  if (amount > have) throw new FarmError('Não tem tanto guardado.');
  const products = { ...farm.products };
  if (have === amount) delete products[product];
  else products[product] = have - amount;
  const coins = amount * PRODUCTS[product].price;
  return count({ ...farm, products, coins: farm.coins + coins }, 'vendas', coins);
}

/** Guarda produtos recolhidos, com a experiência e a conta da meta. */
function store(farm: FarmState, product: ProductId, amount: number): FarmState {
  return count({ ...farm, xp: farm.xp + amount * PRODUCTS[product].xp, products: { ...farm.products, [product]: (farm.products?.[product] ?? 0) + amount } }, 'producao', amount);
}

/** Nível da terra de um canteiro. */
export const soilOf = (farm: FarmState, plot: number) => Math.max(0, Math.min(SOILS.length - 1, farm.soil?.[plot] ?? 0));

/** Experiência a mais por estar na n-ésima colheita seguida. */
export const comboXp = (n: number) => Math.min(LUCK.comboMaxXp, Math.floor(n / LUCK.comboStep));

function harvestPlot(farm: FarmState, plot: number, now: number): FarmState {
  const p = planting(farm, plot);
  if (!isReady(p, now)) throw new FarmError('Ainda não está no ponto.');
  let rng = farm.rng;
  let r: number;
  [r, rng] = nextRandom(rng);
  const bounty = r < LUCK.bountyChance;
  [r, rng] = nextRandom(rng);
  const rare = r < LUCK.rareChance;
  const base = harvestAmount(p);
  const amount = base * (bounty ? 2 : 1) + (rare ? LUCK.rareExtra : 0);
  const combo = farm.combo && now - farm.combo.at <= LUCK.comboMs ? farm.combo.n + 1 : 1;
  const xp = harvestXp(farm.house, p.crop) + comboXp(combo) + (rare ? LUCK.rareXp : 0);
  let next = withPlot(farm, plot, null);
  const regrow = CROP[p.crop].regrow;
  if (regrow && (p.harvestsLeft ?? 1) > 1) {
    // O pé fica: rebrota já crescido (meio do caminho) e dá de novo depois de `regrow.ms`.
    const ms = Math.round(regrow.ms * (1 - SOILS[soilOf(farm, plot)]!.speed));
    let problems: Problem[];
    [problems, rng] = rollProblems(rng, now, ms, farm.improvements);
    next = withPlot(farm, plot, helped({ ...p, plantedAt: now - ms, readyAt: now + ms, problems, pinchedBy: [], pinched: 0, harvestsLeft: p.harvestsLeft! - 1 }, farm.helperUntil && farm.helperUntil > now ? farm.helperUntil : undefined));
  }
  const album = rare ? { ...farm.album, [p.crop]: (farm.album?.[p.crop] ?? 0) + 1 } : farm.album;
  return count({
    ...addWeekPoints(next, WEEK_POINTS.harvest, now), rng, xp: farm.xp + xp, barn: { ...farm.barn, [p.crop]: (farm.barn[p.crop] ?? 0) + amount },
    combo: { n: combo, at: now }, ...(album && { album }),
    lastHarvest: [...(farm.lastHarvest ?? []), { plot, crop: p.crop, amount, bounty, rare, combo, xp }],
  }, 'colheita');
}

/** Figurinhas diferentes no álbum. */
export const albumCount = (farm: FarmState) => Object.values(farm.album ?? {}).filter((n) => (n ?? 0) > 0).length;

/** O dono mexe na própria roça. */
export function applyFarm(state: FarmState, action: FarmAction, now: number): FarmState {
  const farm = today(state, now);
  switch (action.type) {
    case 'plant': {
      const crop = CROP[action.crop];
      if (!crop) throw new FarmError('Semente desconhecida.');
      if (!Number.isInteger(action.plot) || action.plot < 0 || action.plot >= farm.plots.length) throw new FarmError('Canteiro não existe.');
      if (farm.plots[action.plot]) throw new FarmError('O canteiro já está plantado.');
      if (levelOf(farm.xp) < crop.level) throw new FarmError(`${crop.name} só a partir do nível ${crop.level}.`);
      if (farm.coins < crop.seed) throw new FarmError('Faltam tostões para a semente.');
      const soil = SOILS[soilOf(farm, action.plot)]!;
      const growMs = Math.round(growTime(farm.improvements, crop.id) * (1 - soil.speed));
      const [problems, rng] = rollProblems(farm.rng, now, growMs, farm.improvements);
      const extra = extraYield(farm.improvements, crop.id) + soil.extra;
      const harvestsLeft = crop.regrow?.harvests;
      const p = helped({ crop: crop.id, plantedAt: now, readyAt: now + growMs, problems, pinchedBy: [], pinched: 0, ...(extra && { extra }), ...(harvestsLeft && { harvestsLeft }) }, farm.helperUntil && farm.helperUntil > now ? farm.helperUntil : undefined);
      return { ...withPlot(farm, action.plot, p), coins: farm.coins - crop.seed, rng };
    }
    case 'tend': {
      const p = tendable(farm, action.plot, action.problem, now);
      return count({ ...withPlot(farm, action.plot, fix(p, action.problem)), xp: farm.xp + tendXp(farm.improvements) }, 'cuidado');
    }
    case 'harvest':
      return harvestPlot({ ...farm, lastHarvest: [] }, action.plot, now);
    case 'harvestAll': {
      let next: FarmState = { ...farm, lastHarvest: [] };
      farm.plots.forEach((p, i) => { if (p && isReady(p, now)) next = harvestPlot(next, i, now); });
      if (!next.lastHarvest?.length) throw new FarmError('Nada maduro para colher.');
      return next;
    }
    case 'buyDecor': {
      const item = DECOR[action.decor];
      if (!item) throw new FarmError('Enfeite desconhecido.');
      if (item.price === null) throw new FarmError(`${item.name} não se compra: é prêmio de festa.`);
      const decor = decorOf(farm);
      if (decor.owned.includes(action.decor)) throw new FarmError(`Você já tem ${item.name}.`);
      if (levelOf(farm.xp) < item.level) throw new FarmError(`${item.name} só a partir do nível ${item.level}.`);
      return { ...charge(farm, item.price, action.pay, item.name, now), decor: { ...decor, owned: [...decor.owned, action.decor] } };
    }
    case 'placeDecor': {
      const decor = decorOf(farm);
      if (!decor.owned.includes(action.decor)) throw new FarmError('Você ainda não tem este enfeite.');
      const { spot } = action;
      if (spot !== null && (!Number.isInteger(spot) || spot < 0 || spot >= DECOR_SPOTS)) throw new FarmError('Este lugar não existe.');
      // Sai de onde estava; se o lugar novo tinha outro enfeite, esse volta para o guardado.
      const placed = decor.placed.map((d) => (d === action.decor ? null : d));
      if (spot !== null) placed[spot] = action.decor;
      return { ...farm, decor: { ...decor, placed } };
    }
    case 'festaDeliver': {
      const on = festaAt(now);
      if (!on) throw new FarmError('Não há festa agora.');
      const step = festaStep(farm, on);
      const ask = on.festa.steps[step];
      if (!ask) throw new FarmError('Você já fez todas as entregas desta festa.');
      const have = farm.barn[ask.crop] ?? 0;
      if (have < ask.amount) throw new FarmError(`Faltam ${ask.amount - have} de ${CROP[ask.crop].name} no celeiro.`);
      let next: FarmState = { ...farm, barn: { ...farm.barn, [ask.crop]: have - ask.amount }, coins: farm.coins + ask.coins, xp: farm.xp + ask.xp, festa: { id: on.festa.id, year: on.year, step: step + 1 } };
      if (step + 1 === on.festa.steps.length) {
        const decor = decorOf(next);
        if (!decor.owned.includes(on.festa.prize)) next = { ...next, decor: { ...decor, owned: [...decor.owned, on.festa.prize] } };
      }
      return next;
    }
    case 'claimAlbum': {
      const got = farm.albumPrizes ?? 0;
      const prize = ALBUM_PRIZES[got];
      if (!prize) throw new FarmError('Você já pegou todos os prêmios do álbum.');
      if (albumCount(farm) < prize.at) throw new FarmError(`Junte ${prize.at} figurinhas diferentes para pegar este prêmio.`);
      return { ...farm, albumPrizes: got + 1, coins: farm.coins + prize.coins, items: { ...farm.items, adubo: (farm.items?.adubo ?? 0) + prize.adubo } };
    }
    case 'uproot':
      planting(farm, action.plot);
      return withPlot(farm, action.plot, null);
    case 'sell':
      if (!CROP[action.crop]) throw new FarmError('Colheita desconhecida.');
      return sellCrop(farm, action.crop, action.amount);
    case 'sellAll': {
      let next = farm;
      for (const [crop, amount] of Object.entries(farm.barn) as [CropId, number][]) if (amount > 0) next = sellCrop(next, crop, amount);
      for (const [product, amount] of Object.entries(farm.products ?? {}) as [ProductId, number][]) if (amount > 0) next = sellProduct(next, product, amount);
      if (next === farm) throw new FarmError('O celeiro está vazio.');
      return next;
    }
    case 'buyRocado': {
      if (farm.plots.length > MAX_PLOTS) throw new FarmError('Você já tem o roçado.');
      if (farm.plots.length < MAX_PLOTS) throw new FarmError(`Encha a horta primeiro: o roçado abre com os ${MAX_PLOTS} canteiros da casa.`);
      if (levelOf(farm.xp) < ROCADO.level) throw new FarmError(`O roçado só a partir do nível ${ROCADO.level}.`);
      const paid = charge(farm, ROCADO.price, action.pay, 'o roçado', now);
      return { ...paid, plots: [...paid.plots, ...Array.from({ length: ROCADO.plots }, () => null)] };
    }
    case 'upgradeSoil': {
      if (!Number.isInteger(action.plot) || action.plot < 0 || action.plot >= farm.plots.length) throw new FarmError('Canteiro não existe.');
      const tier = soilOf(farm, action.plot);
      const next = SOILS[tier + 1];
      if (!next) throw new FarmError('Esta terra já é a melhor.');
      if (levelOf(farm.xp) < next.level) throw new FarmError(`${next.name} só a partir do nível ${next.level}.`);
      const paid = charge(farm, next.price, action.pay, next.name.toLowerCase(), now);
      const soil = Array.from({ length: farm.plots.length }, (_, i) => soilOf(farm, i));
      soil[action.plot] = tier + 1;
      return { ...paid, soil };
    }
    case 'buyPlot': {
      const offer = nextPlot(farm);
      if (!offer || farm.plots.length >= MAX_PLOTS) throw new FarmError('A horta já está no tamanho máximo.');
      if (levelOf(farm.xp) < offer.level) throw new FarmError(`O próximo canteiro só a partir do nível ${offer.level}.`);
      const paid = charge(farm, offer.price, action.pay, 'o canteiro', now);
      return { ...paid, plots: [...paid.plots, null] };
    }
    case 'buyHouse': {
      const offer = nextHouse(farm);
      if (!offer) throw new FarmError('Você já tem a sede da fazenda.');
      if (levelOf(farm.xp) < offer.level) throw new FarmError(`${offer.name} só a partir do nível ${offer.level}.`);
      return { ...charge(farm, offer.price, action.pay, offer.name.toLowerCase(), now), house: (farm.house ?? 0) + 1 };
    }
    case 'orchard': {
      if (!owns(farm.improvements, 'pomar')) throw new FarmError('Você ainda não tem pomar.');
      if (farm.orchardDay === farm.day) throw new FarmError('O pomar já foi colhido hoje. Volte amanhã.');
      const c = PERKS.pomarCrop;
      return { ...farm, orchardDay: farm.day, barn: { ...farm.barn, [c]: (farm.barn[c] ?? 0) + PERKS.pomarAmount } };
    }
    case 'ripen': {
      const p = planting(farm, action.plot);
      if (isReady(p, now)) throw new FarmError('A planta já está madura.');
      const gems = ripenGems(p.readyAt - now);
      if ((farm.gems ?? 0) < gems) throw new FarmError(`Faltam joias: deixar pronto agora custa ${gems}.`);
      const paid = addGems(farm, `compra:${(farm.gemsLog ?? []).length + 1}`, -gems, `${CROP[p.crop].name} pronto na hora`, now);
      return withPlot(paid, action.plot, { ...p, readyAt: now });
    }
    case 'deliver': {
      const order = farm.orders?.[action.order];
      if (!order) throw new FarmError('Pedido não existe.');
      if (order.done) throw new FarmError('Esse pedido já foi entregue.');
      const barn = { ...farm.barn };
      for (const x of order.items) {
        const have = barn[x.crop] ?? 0;
        if (have < x.amount) throw new FarmError(`Faltam ${x.amount - have} de ${CROP[x.crop].name.toLowerCase()} no celeiro.`);
        if (have === x.amount) delete barn[x.crop];
        else barn[x.crop] = have - x.amount;
      }
      const orders = farm.orders!.map((o, i) => (i === action.order ? { ...o, done: true } : o));
      return count({ ...farm, barn, orders, coins: farm.coins + order.coins, xp: farm.xp + order.xp }, 'pedidos');
    }
    case 'gift': {
      if (farm.giftDay === farm.day) throw new FarmError('O presente de hoje já foi pego. Volte amanhã.');
      const streak = farm.giftDay === farm.day - 1 ? (farm.streak ?? 0) + 1 : 1;
      const coins = DAILY.giftCoins * levelOf(farm.xp) * Math.min(streak, DAILY.giftMaxStreak);
      let next: FarmState = { ...farm, giftDay: farm.day, streak, coins: farm.coins + coins };
      if (streak % DAILY.giftBonusEvery === 0) next = { ...next, items: { ...next.items, adubo: (next.items?.adubo ?? 0) + DAILY.giftBonusAdubo } };
      return next;
    }
    case 'buyItem': {
      const item = ITEMS[action.item];
      if (!item) throw new FarmError('Item desconhecido.');
      let next: FarmState;
      if (action.pay === 'gems') {
        if ((farm.gems ?? 0) < item.gems) throw new FarmError('Faltam joias.');
        next = addGems(farm, `item:${(farm.gemsLog ?? []).length + 1}`, -item.gems, item.name, now);
      } else if (action.pay === 'coins') {
        const price = itemCoins(action.item, farm.xp);
        const bought = farm.boughtToday?.[action.item] ?? 0;
        if (bought >= item.perDay) throw new FarmError(`Com tostões, só ${item.perDay} por dia. Volte amanhã.`);
        if (farm.coins < price) throw new FarmError(`Faltam tostões: custa ${price}.`);
        next = { ...farm, coins: farm.coins - price, boughtToday: { ...farm.boughtToday, [action.item]: bought + 1 } };
      } else throw new FarmError('Forma de pagar desconhecida.');
      return { ...next, items: { ...next.items, [action.item]: (next.items?.[action.item] ?? 0) + 1 } };
    }
    case 'useItem': {
      const have = farm.items?.[action.item] ?? 0;
      if (!ITEMS[action.item]) throw new FarmError('Item desconhecido.');
      if (have < 1) throw new FarmError(`Você não tem ${ITEMS[action.item].name.toLowerCase()}.`);
      const items = { ...farm.items, [action.item]: have - 1 };
      if (action.item === 'adubo') {
        const p = planting(farm, action.plot ?? -1);
        if (isReady(p, now)) throw new FarmError('A planta já está madura.');
        return { ...withPlot(farm, action.plot!, { ...p, readyAt: now + Math.ceil((p.readyAt - now) / 2) }), items };
      }
      // Ajudante: 24 horas a partir de agora (ou do fim do turno atual), cuidando do que aparecer.
      const until = Math.max(now, farm.helperUntil ?? 0) + 24 * 3_600_000;
      return { ...farm, items, helperUntil: until, plots: farm.plots.map((p) => p && helped(p, until)) };
    }
    case 'buyImprovement': {
      const item = IMPROVEMENTS.find((x) => x.id === action.id);
      if (!item) throw new FarmError('Melhoria desconhecida.');
      const owned = farm.improvements ?? [];
      if (owned.includes(item.id)) throw new FarmError(`Você já tem ${item.name.toLowerCase()}.`);
      if (levelOf(farm.xp) < item.level) throw new FarmError(`${item.name} só a partir do nível ${item.level}.`);
      const paid: FarmState = { ...charge(farm, item.price, action.pay, item.name.toLowerCase(), now), improvements: [...owned, item.id] };
      // Os bichos que chegam com a melhoria começam a juntar agora.
      const starts = (Object.keys(ANIMALS) as AnimalProduct[]).filter((k) => ANIMALS[k].needs === item.id);
      return starts.length ? { ...paid, animalsAt: { ...paid.animalsAt, ...Object.fromEntries(starts.map((k) => [k, now])) } } : paid;
    }
    case 'collect': {
      if (action.product === 'farinha') {
        const done = millDone(farm, now);
        if (!done) throw new FarmError('Nenhuma fornada pronta ainda.');
        return store({ ...farm, mill: (farm.mill ?? []).slice(done) }, 'farinha', done);
      }
      const a = ANIMALS[action.product];
      if (!a) throw new FarmError('Produto desconhecido.');
      if (a.needs && !owns(farm.improvements, a.needs)) throw new FarmError(`${a.who}: só com ${IMPROVEMENTS.find((x) => x.id === a.needs)!.name.toLowerCase()}.`);
      const ready = animalReady(farm, action.product, now);
      if (!ready) throw new FarmError(`${a.who} ainda não deram nada. Volte daqui a pouco.`);
      const at = farm.animalsAt?.[action.product];
      // Cheio: começa a contar de agora. Senão guarda o pedaço de tempo que já passou para o próximo.
      const since = at === undefined || ready >= a.cap ? now : at + ready * a.everyMs;
      return store({ ...farm, animalsAt: { ...farm.animalsAt, [action.product]: since } }, action.product, ready);
    }
    case 'sellProduct':
      if (!PRODUCTS[action.product]) throw new FarmError('Produto desconhecido.');
      return sellProduct(farm, action.product, action.amount);
    case 'mill': {
      if (!owns(farm.improvements, 'farinha')) throw new FarmError('Precisa da casa de farinha.');
      const queue = farm.mill ?? [];
      if (queue.length >= MILL.slots) throw new FarmError(`A fila tem ${MILL.slots} fornadas. Recolha a farinha pronta primeiro.`);
      const have = farm.barn.mandioca ?? 0;
      if (have < MILL.mandioca) throw new FarmError(`Cada fornada leva ${MILL.mandioca} mandiocas do celeiro.`);
      const barn = { ...farm.barn };
      if (have === MILL.mandioca) delete barn.mandioca;
      else barn.mandioca = have - MILL.mandioca;
      return { ...farm, barn, mill: [...queue, Math.max(now, queue[queue.length - 1] ?? 0) + MILL.makeMs] };
    }
    case 'millNow': {
      const queue = farm.mill ?? [];
      const last = queue[queue.length - 1];
      if (last === undefined || last <= now) throw new FarmError('Não há fornada esperando.');
      const gems = ripenGems(last - now);
      if ((farm.gems ?? 0) < gems) throw new FarmError(`Faltam joias: adiantar a fila custa ${gems}.`);
      const paid = addGems(farm, `compra:${(farm.gemsLog ?? []).length + 1}`, -gems, 'Farinha pronta na hora', now);
      return { ...paid, mill: queue.map((t) => Math.min(t, now)) };
    }
    case 'openGifts': {
      const inbox = farm.inbox ?? [];
      if (inbox.length === 0) throw new FarmError('Nenhum presente esperando.');
      const barn = { ...farm.barn };
      for (const g of inbox) barn[g.crop] = (barn[g.crop] ?? 0) + g.amount;
      return { ...farm, barn, inbox: [] };
    }
    case 'claim': {
      const goal = GOALS.find((g) => g.id === action.goal);
      if (!goal) throw new FarmError('Meta desconhecida.');
      const tier = farm.medals?.[goal.id] ?? 0;
      const target = goal.steps[tier];
      if (target === undefined) throw new FarmError('Você já tem todas as medalhas desta meta.');
      if ((farm.stats?.[goal.id] ?? 0) < target) throw new FarmError(`Ainda falta: ${target} ${goal.about}.`);
      const medal = MEDALS[tier]!;
      return {
        ...farm, coins: farm.coins + medal.coins, medals: { ...farm.medals, [goal.id]: tier + 1 },
        items: { ...farm.items, adubo: (farm.items?.adubo ?? 0) + medal.adubo },
      };
    }
    default:
      throw new FarmError('Ação desconhecida.');
  }
}

function tendable(farm: FarmState, plot: number, kind: ProblemKind, now: number): Planting {
  const p = planting(farm, plot);
  if (isReady(p, now)) throw new FarmError('A planta já está madura.');
  if (!openProblems(p, now).some((x) => x.kind === kind)) throw new FarmError('Esse canteiro não precisa disso agora.');
  return p;
}

const fix = (p: Planting, kind: ProblemKind): Planting => ({ ...p, problems: p.problems.map((x) => (x.kind === kind ? { ...x, fixed: true } : x)) });

/**
 * Um vizinho cuida de um problema na roça do dono. O dono ganha o canteiro cuidado;
 * o vizinho ganha experiência e tostões, até o limite do dia.
 */
export function helpNeighbor(owner: FarmState, helper: FarmState, plot: number, kind: ProblemKind, now: number): { owner: FarmState; helper: FarmState; rewarded: boolean } {
  const p = tendable(owner, plot, kind, now);
  const h = today(helper, now);
  const rewarded = h.helpsToday < helpLimit(h.house);
  return {
    owner: withPlot(owner, plot, fix(p, kind)),
    helper: addWeekPoints(count(rewarded ? { ...h, helpsToday: h.helpsToday + 1, xp: h.xp + NEIGHBORS.helpXp, coins: h.coins + NEIGHBORS.helpCoins } : h, 'vizinho'), WEEK_POINTS.help, now),
    rewarded,
  };
}

/** Por que este vizinho não pode beliscar este canteiro agora; null se pode. */
export function pinchRefusal(p: Planting, visitorId: string, visitor: FarmState, now: number): string | null {
  if (!isReady(p, now)) return 'Ainda não está no ponto.';
  if (p.pinchedBy.includes(visitorId)) return 'Você já beliscou este canteiro.';
  if (p.pinched >= pinchCap(p)) return 'Já beliscaram demais este canteiro.';
  if (today(visitor, now).pinchesToday >= NEIGHBORS.pinchesPerDay) return 'Chega de beliscar por hoje.';
  return null;
}

/** Um vizinho belisca uma unidade de um canteiro maduro e leva para o celeiro dele. */
export function pinchNeighbor(owner: FarmState, visitor: FarmState, plot: number, visitorId: string, now: number): { owner: FarmState; visitor: FarmState; crop: CropId } {
  const p = planting(owner, plot);
  const refusal = pinchRefusal(p, visitorId, visitor, now);
  if (refusal) throw new FarmError(refusal);
  const v = today(visitor, now);
  return {
    owner: withPlot(owner, plot, { ...p, pinched: p.pinched + 1, pinchedBy: [...p.pinchedBy, visitorId] }),
    visitor: { ...v, pinchesToday: v.pinchesToday + 1, barn: { ...v.barn, [p.crop]: (v.barn[p.crop] ?? 0) + 1 } },
    crop: p.crop,
  };
}

/** Por que não dá para mandar este presente agora; null se dá. */
export function giftRefusal(sender: FarmState, receiver: FarmState, receiverId: string, crop: CropId, now: number): string | null {
  const s = today(sender, now);
  if (!CROP[crop]) return 'Colheita desconhecida.';
  if ((s.giftsSent ?? []).includes(receiverId)) return 'Você já mandou presente para este vizinho hoje.';
  if ((s.giftsSent ?? []).length >= NEIGHBOR_GIFTS.perDay) return `Até ${NEIGHBOR_GIFTS.perDay} presentes por dia. Volte amanhã.`;
  if ((s.barn[crop] ?? 0) < NEIGHBOR_GIFTS.amount) return `Precisa de ${NEIGHBOR_GIFTS.amount} de ${CROP[crop].name.toLowerCase()} no celeiro.`;
  if ((receiver.inbox ?? []).length >= NEIGHBOR_GIFTS.inbox) return 'A caixa de presentes deste vizinho está cheia.';
  return null;
}

/** Quem manda já deu presente hoje para `receiverId`? */
export function giftSentTo(sender: FarmState, receiverId: string, now: number): boolean {
  return (today(sender, now).giftsSent ?? []).includes(receiverId);
}

/** Manda um presente: sai do celeiro de quem manda e espera fechado na roça de quem recebe. */
export function sendNeighborGift(sender: FarmState, receiver: FarmState, from: { id: string; name: string }, receiverId: string, crop: CropId, now: number): { sender: FarmState; receiver: FarmState } {
  const refusal = giftRefusal(sender, receiver, receiverId, crop, now);
  if (refusal) throw new FarmError(refusal);
  const s = today(sender, now);
  const amount = NEIGHBOR_GIFTS.amount;
  return {
    sender: { ...s, barn: { ...s.barn, [crop]: (s.barn[crop] ?? 0) - amount }, giftsSent: [...(s.giftsSent ?? []), receiverId] },
    receiver: { ...receiver, inbox: [...(receiver.inbox ?? []), { from: from.id, fromName: from.name, crop, amount, at: now }] },
  };
}

/** Sentido da troca: tostões viram fichas, ou fichas viram tostões. */
export type ExchangeDirection = 'toChips' | 'toCoins';

/** Quanto sai e quanto chega. `amount` é o que sai (tostões ou fichas). */
export function exchangeQuote(direction: ExchangeDirection, amount: number): { pay: number; get: number } {
  if (!Number.isInteger(amount) || amount < 1) throw new FarmError('Quantidade inválida.');
  if (direction === 'toCoins') return { pay: amount, get: amount * EXCHANGE.coinsFromChip };
  if (amount % EXCHANGE.coinsPerChip) throw new FarmError(`Troque tostões de ${EXCHANGE.coinsPerChip} em ${EXCHANGE.coinsPerChip}.`);
  return { pay: amount, get: amount / EXCHANGE.coinsPerChip };
}

/** O que ainda dá para trocar hoje, em cada sentido (no que sai). */
export function exchangeLeft(state: FarmState, now: number): { coins: number; chips: number } {
  const farm = today(state, now);
  return { coins: Math.max(0, EXCHANGE.coinsPerDay - (farm.coinsOutToday ?? 0)), chips: Math.max(0, EXCHANGE.chipsPerDay - (farm.chipsInToday ?? 0)) };
}

/**
 * Câmbio no armazém. `chips` é o saldo de fichas da conta agora (quem guarda é o extrato).
 * Devolve a roça nova, quanto as fichas mudam (positivo entra) e o número da troca, para a chave do extrato.
 */
export function exchange(state: FarmState, direction: ExchangeDirection, amount: number, chips: number, now: number): { farm: FarmState; chipsDelta: number; seq: number } {
  if (!(direction === 'toChips' ? EXCHANGE.coinsToChipsOpen : EXCHANGE.chipsToCoinsOpen)) {
    throw new FarmError(direction === 'toChips' ? 'A troca de tostões por fichas está fechada por enquanto.' : 'A troca de fichas por tostões está fechada por enquanto.');
  }
  const farm = today(state, now);
  const quote = exchangeQuote(direction, amount);
  const left = exchangeLeft(farm, now);
  const seq = (farm.exchanges ?? 0) + 1;
  if (direction === 'toChips') {
    if (farm.coins < amount) throw new FarmError('Faltam tostões.');
    if (amount > left.coins) throw new FarmError(`Hoje ainda dá para trocar ${left.coins} tostões.`);
    return { farm: { ...farm, coins: farm.coins - amount, coinsOutToday: (farm.coinsOutToday ?? 0) + amount, exchanges: seq }, chipsDelta: quote.get, seq };
  }
  if (chips < amount) throw new FarmError('Faltam fichas.');
  if (amount > left.chips) throw new FarmError(`Hoje ainda dá para trocar ${left.chips} fichas.`);
  return { farm: { ...farm, coins: farm.coins + quote.get, chipsInToday: (farm.chipsInToday ?? 0) + amount, exchanges: seq }, chipsDelta: -amount, seq };
}

// Visão: o que a tela recebe. Problema que ainda não apareceu não vai para o navegador.

export interface PlotView {
  crop: CropId | null;
  /** 0 semente, 1 broto, 2 crescendo, 3 madura. */
  stage: 0 | 1 | 2 | 3;
  plantedAt: number;
  readyAt: number;
  problems: ProblemKind[];
  /** Quanto dá se colher agora (só madura). */
  amount: number | null;
  /** Para o vizinho: pode beliscar? */
  canPinch?: boolean;
  /** Nível da terra (índice em SOILS). */
  soil: number;
  /** Pé que rebrota: colheitas que ainda dá. */
  harvestsLeft?: number;
}

export interface FarmView {
  now: number;
  coins: number;
  xp: number;
  level: number;
  /** Experiência do começo e do fim do nível atual. */
  levelFrom: number;
  levelTo: number;
  plots: PlotView[];
  barn: Partial<Record<CropId, number>>;
  nextPlot: { price: number; level: number } | null;
  /** Casa atual (índice em HOUSES) e melhorias compradas. */
  house: number;
  improvements: ImprovementId[];
  /** Tem pomar e ainda não colheu hoje. */
  orchardReady: boolean;
  orders: Order[];
  /** Presente do dia: dá para pegar? E quantos dias seguidos vai contar. */
  giftReady: boolean;
  streak: number;
  items: Partial<Record<ItemId, number>>;
  /** Preço em tostões e quantos ainda dá para comprar hoje com tostões. */
  shop: Record<ItemId, { coins: number; left: number; gems: number }>;
  helperUntil: number;
  gems: number;
  helpsLeft: number;
  pinchesLeft: number;
  /** Câmbio: quanto ainda sai hoje, em tostões e em fichas. */
  exchangeLeft: { coins: number; chips: number };
  products: Partial<Record<ProductId, number>>;
  /** Bichos: quantos juntaram, quando sai o próximo (null se cheio ou sem o bicho) e se a fazenda tem o bicho. */
  animals: { product: AnimalProduct; ready: number; cap: number; nextAt: number | null; open: boolean }[];
  /** Casa de farinha: tem? E a hora em que cada fornada fica pronta. */
  mill: { open: boolean; queue: number[] };
  goals: GoalView[];
  /** Presentes de vizinhos esperando para abrir e quantos ainda dá para mandar hoje. */
  inbox: { fromName: string; crop: CropId; amount: number }[];
  giftsLeft: number;
  /** Álbum de raras: figurinhas de cada colheita e prêmios já pegos. */
  album: Partial<Record<CropId, number>>;
  albumPrizes: number;
  /** O que saiu na última colheita. */
  lastHarvest: HarvestLuck[];
  /** Pontos da semana no ranking da vizinhança. */
  weekPoints: number;
  /** Enfeites que a roça tem e o que está em cada lugar da cena. */
  decor: { owned: DecorId[]; placed: (DecorId | null)[] };
  /** Festa de agora (null fora de festa): entregas já feitas e a hora em que acaba. */
  festa: { id: FestaId; step: number; endsAt: number } | null;
}

export interface GoalView {
  id: GoalId;
  count: number;
  /** Medalhas já pegas (0 a 3) e o número da próxima (null se já tem o ouro). */
  medals: number;
  target: number | null;
  claimable: boolean;
}

function animalsView(farm: FarmState, now: number): FarmView['animals'] {
  return (Object.keys(ANIMALS) as AnimalProduct[]).map((product) => {
    const a = ANIMALS[product];
    const open = !a.needs || owns(farm.improvements, a.needs);
    const ready = animalReady(farm, product, now);
    const at = farm.animalsAt?.[product];
    const nextAt = !open || ready >= a.cap || at === undefined ? null : at + (ready + 1) * a.everyMs;
    return { product, ready, cap: a.cap, nextAt, open };
  });
}

function goalsView(farm: FarmState): GoalView[] {
  return GOALS.map((g) => {
    const medals = farm.medals?.[g.id] ?? 0;
    const target = g.steps[medals] ?? null;
    const c = farm.stats?.[g.id] ?? 0;
    return { id: g.id, count: c, medals, target, claimable: target !== null && c >= target };
  });
}

/** Fase da planta pelo relógio: a tela usa a mesma conta para o desenho andar entre uma resposta e outra. */
export function stageAt(plantedAt: number, readyAt: number, now: number): PlotView['stage'] {
  const progress = (now - plantedAt) / (readyAt - plantedAt);
  return progress >= 1 ? 3 : progress >= 0.5 ? 2 : progress >= 0.15 ? 1 : 0;
}

const stageOf = (p: Planting, now: number) => stageAt(p.plantedAt, p.readyAt, now);

function plotView(p: Planting | null, now: number, soil: number, visitor?: { id: string; farm: FarmState }): PlotView {
  if (!p) return { crop: null, stage: 0, plantedAt: 0, readyAt: 0, problems: [], amount: null, soil };
  const ready = isReady(p, now);
  return {
    soil, ...(p.harvestsLeft !== undefined && { harvestsLeft: p.harvestsLeft }),
    crop: p.crop, stage: stageOf(p, now), plantedAt: p.plantedAt, readyAt: p.readyAt,
    problems: ready ? [] : openProblems(p, now).map((x) => x.kind),
    amount: ready ? harvestAmount(p) : null,
    ...(visitor && { canPinch: pinchRefusal(p, visitor.id, visitor.farm, now) === null }),
  };
}

function festaView(farm: FarmState, now: number): FarmView['festa'] {
  const on = festaAt(now);
  return on ? { id: on.festa.id, step: festaStep(farm, on), endsAt: on.endsAt } : null;
}

export function farmView(state: FarmState, now: number): FarmView {
  const farm = today(state, now);
  const level = levelOf(farm.xp);
  return {
    now, coins: farm.coins, xp: farm.xp, level, levelFrom: xpForLevel(level), levelTo: xpForLevel(level + 1),
    plots: farm.plots.map((p, i) => plotView(p, now, soilOf(farm, i))), barn: farm.barn, nextPlot: nextPlot(farm),
    house: farm.house ?? 0, improvements: farm.improvements ?? [],
    helpsLeft: Math.max(0, helpLimit(farm.house) - farm.helpsToday), orchardReady: owns(farm.improvements, 'pomar') && farm.orchardDay !== farm.day,
    orders: farm.orders ?? [], giftReady: farm.giftDay !== farm.day,
    streak: farm.giftDay === farm.day ? farm.streak ?? 1 : farm.giftDay === farm.day - 1 ? (farm.streak ?? 0) + 1 : 1,
    items: farm.items ?? {}, helperUntil: farm.helperUntil ?? 0, gems: farm.gems ?? 0,
    shop: Object.fromEntries((Object.keys(ITEMS) as ItemId[]).map((id) => [id, { coins: itemCoins(id, farm.xp), left: Math.max(0, ITEMS[id].perDay - (farm.boughtToday?.[id] ?? 0)), gems: ITEMS[id].gems }])) as FarmView['shop'], pinchesLeft: Math.max(0, NEIGHBORS.pinchesPerDay - farm.pinchesToday),
    exchangeLeft: exchangeLeft(farm, now),
    products: farm.products ?? {}, animals: animalsView(farm, now),
    mill: { open: owns(farm.improvements, 'farinha'), queue: farm.mill ?? [] }, goals: goalsView(farm),
    inbox: (farm.inbox ?? []).map(({ fromName, crop, amount }) => ({ fromName, crop, amount })),
    giftsLeft: Math.max(0, NEIGHBOR_GIFTS.perDay - (farm.giftsSent ?? []).length),
    album: farm.album ?? {}, albumPrizes: farm.albumPrizes ?? 0, lastHarvest: farm.lastHarvest ?? [],
    weekPoints: weekPoints(farm, now), decor: decorOf(farm), festa: festaView(farm, now),
  };
}

/** A roça de um vizinho vista por quem visita: canteiros e nível, sem tostões nem celeiro. */
export interface NeighborFarmView {
  now: number;
  level: number;
  plots: PlotView[];
  house: number;
  improvements: ImprovementId[];
  /** Medalhas de cada meta (0 a 3), para o vizinho ver na visita. */
  medals: Partial<Record<GoalId, number>>;
  /** Enfeites postos na cena. */
  decor: (DecorId | null)[];
  /** Festa de agora, para a cena do vizinho também se enfeitar. */
  festa: FestaId | null;
}

export function neighborView(owner: FarmState, visitorId: string, visitor: FarmState, now: number): NeighborFarmView {
  return { now, level: levelOf(owner.xp), house: owner.house ?? 0, improvements: owner.improvements ?? [], medals: owner.medals ?? {}, decor: decorOf(owner).placed, festa: festaAt(now)?.festa.id ?? null, plots: owner.plots.map((p, i) => plotView(p, now, soilOf(owner, i), { id: visitorId, farm: visitor })) };
}

/** Confere uma roça lida do banco (JSON): se o formato não bate, é null. */
export function parseFarm(json: string): FarmState | null {
  try {
    const farm = JSON.parse(json) as FarmState & { drops?: number; dropsLog?: GemEntry[] };
    if (!farm || farm.v !== 1 || !Array.isArray(farm.plots)) return null;
    // As "gotas de chuva" viraram joias (17/12/2026): o saldo e o extrato antigos passam para cá.
    if (farm.drops !== undefined || farm.dropsLog !== undefined) {
      const { drops, dropsLog, ...rest } = farm;
      return { ...rest, gems: (rest.gems ?? 0) + (drops ?? 0), gemsLog: [...(rest.gemsLog ?? []), ...(dropsLog ?? [])] };
    }
    return farm;
  } catch {
    return null;
  }
}

/** Aviso no celular: no máximo um a cada `gapMs`, e só para quem saiu da roça faz `awayMs`. */
export const FARM_NOTICE = { gapMs: 3 * 60 * 60_000, awayMs: 10 * 60_000, checkMs: 5 * 60_000 } as const;

/**
 * O que ficou pronto na roça entre `since` e `now`: canteiros maduros, galinheiro ou curral cheios
 * e fornadas de farinha. Devolve o texto do aviso, ou null se nada novo ficou pronto.
 */
export function readyNotice(farm: FarmState, since: number, now: number): string | null {
  const fresh = (t: number) => t > since && t <= now;
  const parts: string[] = [];
  const ripe = farm.plots.filter((p) => p && fresh(p.readyAt)).length;
  if (ripe) parts.push(ripe === 1 ? '1 canteiro para colher' : `${ripe} canteiros para colher`);
  for (const product of Object.keys(ANIMALS) as AnimalProduct[]) {
    const a = ANIMALS[product];
    const at = farm.animalsAt?.[product];
    if (at === undefined || (a.needs && !owns(farm.improvements, a.needs))) continue;
    if (fresh(at + a.cap * a.everyMs)) parts.push(product === 'ovo' ? 'o galinheiro cheio de ovos' : 'o curral cheio de leite');
  }
  const flour = (farm.mill ?? []).filter(fresh).length;
  if (flour) parts.push(flour === 1 ? '1 saco de farinha' : `${flour} sacos de farinha`);
  if (!parts.length) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
  return `Sua roça espera: ${list}.`;
}
