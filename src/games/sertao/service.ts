/**
 * Casos de uso do Sertão Fértil no servidor: abrir a roça da conta, mexer nela e visitar os vizinhos.
 * Cada pedido lê, muda e grava dentro de uma transação. A moeda (tostões) é só deste jogo:
 * não toca nas fichas da conta.
 */
import {
  FARM_NOTICE, FarmError, GEMS, addGems, applyFarm, creditGemPack, gemBuysLeft, gemPack, exchange, exchangeQuote, createFarm, farmView, helpNeighbor, isCrop, isImprovement, isItem, isGoal, isProduct, isProblem, isReady, levelOf, neighborView, openProblems, parseFarm, readyNotice,
  pinchNeighbor, pinchRefusal, type FarmAction, type FarmState, type FarmView, type NeighborFarmView,
} from './engine';

export interface FarmRow {
  accountId: string;
  nickname: string;
  avatar: string;
  data: string;
}

export interface FarmStore {
  getFarm(accountId: string): string | null;
  /** Quando a roça foi mexida pela última vez (null se não existe). */
  farmUpdatedAt(accountId: string): number | null;
  putFarm(accountId: string, data: string, level: number, at: number): void;
  /** Roças mexidas por último, sem a de `exceptId`. */
  recentFarms(exceptId: string, limit: number): FarmRow[];
  transaction<T>(fn: () => T): T;
}

/** Fichas da conta (o extrato da plataforma), para o câmbio do armazém. */
export interface ChipsPort {
  balance(accountId: string): number;
  /** Lançamento com chave única; false se a chave já existe. */
  credit(accountId: string, key: string, kind: 'exchange', amount: number, reference: string): boolean;
}

/**
 * Quem cobra as joias. Hoje só existe o simulado (`mockPayments`), que não cobra nada.
 * Um provedor de verdade entra aqui no lugar dele, sem mudar o resto (depois da decisão do Michael).
 */
export interface GemPayments {
  /** 'mock': compra de teste, sem cobrança e com limite por dia; 'off': loja fechada. */
  mode: 'mock' | 'off';
  /** Cobra um pacote e devolve o identificador do pagamento (chave única no extrato das joias). */
  charge(accountId: string, pack: { id: string; gems: number; price: string }): { paymentId: string };
}

/** Pagamento simulado: não pede cartão nem CPF e não cobra nada. */
export function mockPayments(newId: () => string, mode: 'mock' | 'off' = 'mock'): GemPayments {
  return { mode, charge: () => ({ paymentId: `teste-${newId()}` }) };
}

export interface FarmDeps {
  store: FarmStore;
  chips: ChipsPort;
  now: () => number;
  /** Semente do sorteio de uma roça nova. */
  randomSeed: () => string;
  /** Loja de joias (sem ela, fechada). */
  payments?: GemPayments;
  /** Apelido e avatar de uma conta (null se não existe). */
  profile: (accountId: string) => { nickname: string; avatar: string } | null;
}

export interface Neighbor {
  accountId: string;
  nickname: string;
  avatar: string;
  level: number;
  /** Canteiros com problema que dá para cuidar agora. */
  chores: number;
  /** Canteiros maduros que dá para beliscar agora. */
  ripe: number;
}

export interface Visit {
  accountId: string;
  nickname: string;
  avatar: string;
  farm: NeighborFarmView;
  me: FarmView;
}

const NEIGHBOR_LIMIT = 12;

/** Pagamento em joias só quando pedido; qualquer outro valor é tostão. */
const payOf = (body: Record<string, unknown>): { pay?: 'gems' } => (body.pay === 'gems' ? { pay: 'gems' } : {});

const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : -1);

/** Confere o formato de uma ação vinda do navegador. As regras ficam no motor. */
export function parseAction(body: Record<string, unknown>): FarmAction {
  const plot = int(body.plot);
  switch (body.type) {
    case 'plant':
      if (!isCrop(body.crop)) break;
      return { type: 'plant', plot, crop: body.crop };
    case 'tend':
      if (!isProblem(body.problem)) break;
      return { type: 'tend', plot, problem: body.problem };
    case 'harvest':
    case 'uproot':
      return { type: body.type, plot };
    case 'sell':
      if (!isCrop(body.crop)) break;
      return { type: 'sell', crop: body.crop, amount: int(body.amount) };
    case 'deliver':
      return { type: 'deliver', order: int(body.order) };
    case 'buyItem':
      if (!isItem(body.item) || (body.pay !== 'coins' && body.pay !== 'gems')) break;
      return { type: 'buyItem', item: body.item, pay: body.pay };
    case 'useItem':
      if (!isItem(body.item)) break;
      return body.item === 'adubo' ? { type: 'useItem', item: 'adubo', plot } : { type: 'useItem', item: body.item };
    case 'buyImprovement':
      if (!isImprovement(body.id)) break;
      return { type: 'buyImprovement', id: body.id, ...payOf(body) };
    case 'buyPlot':
    case 'buyHouse':
      return { type: body.type, ...payOf(body) };
    case 'ripen':
      return { type: 'ripen', plot };
    case 'collect':
      if (!isProduct(body.product)) break;
      return { type: 'collect', product: body.product };
    case 'sellProduct':
      if (!isProduct(body.product)) break;
      return { type: 'sellProduct', product: body.product, amount: int(body.amount) };
    case 'claim':
      if (!isGoal(body.goal)) break;
      return { type: 'claim', goal: body.goal };
    case 'mill':
    case 'millNow':
    case 'harvestAll':
    case 'sellAll':
    case 'orchard':
    case 'gift':
      return { type: body.type };
  }
  throw new FarmError('Ação desconhecida.');
}

export class FarmService {
  constructor(private deps: FarmDeps) {}

  /** A roça da conta; quem chega pela primeira vez ganha uma nova. */
  private load(accountId: string): FarmState {
    const data = this.deps.store.getFarm(accountId);
    return (data && parseFarm(data)) || createFarm(this.deps.randomSeed());
  }

  private save(accountId: string, farm: FarmState, now: number): void {
    this.deps.store.putFarm(accountId, JSON.stringify(farm), levelOf(farm.xp), now);
  }

  private neighbor(accountId: string, neighborId: string): FarmState {
    if (neighborId === accountId) throw new FarmError('Essa é a sua roça.');
    const data = this.deps.store.getFarm(neighborId);
    const farm = data && parseFarm(data);
    if (!farm) throw new FarmError('Vizinho não encontrado.');
    return farm;
  }

  /**
   * Avisos de "roça pronta" para as contas que pediram. `lastAt`: o último aviso da roça de cada conta.
   * Só avisa quem saiu da roça há um tempo, no máximo um aviso a cada `FARM_NOTICE.gapMs`, e só
   * pelo que ficou pronto depois do último aviso e da última vez que a pessoa mexeu na roça.
   */
  dueNotices(accountIds: string[], lastAt: (accountId: string) => number | null): { accountId: string; body: string }[] {
    const now = this.deps.now();
    const due: { accountId: string; body: string }[] = [];
    for (const accountId of accountIds) {
      const last = lastAt(accountId);
      if (last !== null && now - last < FARM_NOTICE.gapMs) continue;
      const touched = this.deps.store.farmUpdatedAt(accountId);
      const data = this.deps.store.getFarm(accountId);
      const farm = data && parseFarm(data);
      if (!farm || touched === null || now - touched < FARM_NOTICE.awayMs) continue;
      const body = readyNotice(farm, Math.max(last ?? 0, touched), now);
      if (body) due.push({ accountId, body });
    }
    return due;
  }

  mine(accountId: string): FarmView {
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const exists = this.deps.store.getFarm(accountId) !== null;
      const farm = this.load(accountId);
      if (!exists) this.save(accountId, farm, now);
      return farmView(farm, now);
    });
  }

  act(accountId: string, action: FarmAction): FarmView {
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const farm = applyFarm(this.load(accountId), action, now);
      this.save(accountId, farm, now);
      return farmView(farm, now);
    });
  }

  /**
   * Câmbio do armazém: tostões viram fichas ou fichas viram tostões. Roça e extrato mudam na mesma
   * transação; cada troca é um lançamento com chave única (`sertao:cambio:<n>`).
   */
  exchange(accountId: string, direction: unknown, amount: unknown): { farm: FarmView; chips: number } {
    if (direction !== 'toChips' && direction !== 'toCoins') throw new FarmError('Ação desconhecida.');
    const qty = int(amount);
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const { chips } = this.deps;
      const r = exchange(this.load(accountId), direction, qty, chips.balance(accountId), now);
      const { get } = exchangeQuote(direction, qty);
      const what = direction === 'toChips' ? `${qty} tostões por ${get} fichas` : `${qty} fichas por ${get} tostões`;
      if (!chips.credit(accountId, `sertao:cambio:${r.seq}`, 'exchange', r.chipsDelta, `Sertão Fértil: ${what}`)) throw new FarmError('Troca repetida.');
      this.save(accountId, r.farm, now);
      return { farm: farmView(r.farm, now), chips: chips.balance(accountId) };
    });
  }

  /**
   * Joias que chegam de fora da roça (no futuro, a compra; hoje nenhuma rota chama).
   * A chave é única: o mesmo pagamento avisado duas vezes lança uma vez só. Gotas só entram por aqui
   * e pelo presente do dia; não saem para tostões, fichas nem outra conta.
   */
  grantGems(accountId: string, key: string, amount: number, reason: string): FarmView {
    if (!Number.isInteger(amount) || amount < 1) throw new FarmError('Quantidade inválida.');
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const farm = addGems(this.load(accountId), `fora:${key}`, amount, reason, now);
      this.save(accountId, farm, now);
      return farmView(farm, now);
    });
  }

  /** Como está a loja de joias para esta conta. */
  gemStore(accountId: string): { mode: 'mock' | 'off'; packs: typeof GEMS.packs; left: number } {
    const mode = this.deps.payments?.mode ?? 'off';
    return { mode, packs: GEMS.packs, left: mode === 'mock' ? gemBuysLeft(this.load(accountId), this.deps.now()) : 0 };
  }

  /** Compra um pacote de joias pelo provedor de pagamento (hoje, o simulado). */
  buyGems(accountId: string, packId: unknown): FarmView {
    const payments = this.deps.payments;
    if (!payments || payments.mode === 'off') throw new FarmError('A loja de joias está fechada.');
    const pack = gemPack(packId);
    if (!pack) throw new FarmError('Pacote desconhecido.');
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const farm = this.load(accountId);
      if (gemBuysLeft(farm, now) === 0) throw new FarmError(`Compras de teste: até ${GEMS.mockPerDay} por dia. Volte amanhã.`);
      const { paymentId } = payments.charge(accountId, pack);
      const paid = creditGemPack(farm, pack, paymentId, payments.mode === 'mock', now);
      this.save(accountId, paid, now);
      return farmView(paid, now);
    });
  }

  neighbors(accountId: string): Neighbor[] {
    const now = this.deps.now();
    const me = this.load(accountId);
    return this.deps.store.recentFarms(accountId, NEIGHBOR_LIMIT).flatMap(({ accountId: id, nickname, avatar, data }) => {
      const farm = parseFarm(data);
      if (!farm) return [];
      const planted = farm.plots.filter((p) => p !== null);
      return [{
        accountId: id, nickname, avatar, level: levelOf(farm.xp),
        chores: planted.filter((p) => !isReady(p, now) && openProblems(p, now).length > 0).length,
        ripe: planted.filter((p) => pinchRefusal(p, accountId, me, now) === null).length,
      }];
    });
  }

  private visitResult(accountId: string, neighborId: string, owner: FarmState, me: FarmState, now: number): Visit {
    const profile = this.deps.profile(neighborId);
    return { accountId: neighborId, nickname: profile?.nickname ?? 'Vizinho', avatar: profile?.avatar ?? '', farm: neighborView(owner, accountId, me, now), me: farmView(me, now) };
  }

  visit(accountId: string, neighborId: string): Visit {
    const now = this.deps.now();
    return this.visitResult(accountId, neighborId, this.neighbor(accountId, neighborId), this.load(accountId), now);
  }

  help(accountId: string, neighborId: string, plot: number, problem: unknown): Visit & { rewarded: boolean } {
    if (!isProblem(problem)) throw new FarmError('Ação desconhecida.');
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const r = helpNeighbor(this.neighbor(accountId, neighborId), this.load(accountId), plot, problem, now);
      this.save(neighborId, r.owner, now);
      this.save(accountId, r.helper, now);
      return { ...this.visitResult(accountId, neighborId, r.owner, r.helper, now), rewarded: r.rewarded };
    });
  }

  pinch(accountId: string, neighborId: string, plot: number): Visit {
    return this.deps.store.transaction(() => {
      const now = this.deps.now();
      const r = pinchNeighbor(this.neighbor(accountId, neighborId), this.load(accountId), plot, accountId, now);
      this.save(neighborId, r.owner, now);
      this.save(accountId, r.visitor, now);
      return this.visitResult(accountId, neighborId, r.owner, r.visitor, now);
    });
  }
}
