import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANIMALS, GOALS, MEDALS, MILL, PRODUCTS, CROP, CROPS, EXCHANGE, DAILY, FarmError, GEMS, creditGemPack, readyNotice, gemsFor, parseFarm, ripenGems, HOUSES, IMPROVEMENTS, ITEMS, addGems, exchange, exchangeLeft, exchangeQuote, MAX_PLOTS, NEIGHBORS, START_COINS, START_PLOTS, applyFarm, createFarm, farmView, harvestAmount,
  helpNeighbor, levelOf, neighborView, pinchCap, pinchNeighbor, xpForLevel, type FarmState, type Planting,
  NEIGHBOR_GIFTS, giftRefusal, giftSentTo, sendNeighborGift, ALBUM_PRIZES, LUCK, RARES, albumCount, comboXp, SOILS, soilOf, ROCADO,
  DECOR, DECOR_SPOTS, FESTAS, WEEK_POINTS, festaAt, weekOf, weekPoints,
} from '../../../src/games/sertao/engine';

const T0 = Date.parse('2026-12-17T12:00:00Z');
const MIN = 60_000;

/** Procura uma semente que faz o coentro nascer com o número de problemas pedido. */
function farmWith(problems: number): { farm: FarmState; p: Planting } {
  for (let seed = 0; seed < 500; seed++) {
    const farm = applyFarm(createFarm(seed), { type: 'plant', plot: 0, crop: 'coentro' }, T0);
    if (farm.plots[0]!.problems.length === problems) return { farm, p: farm.plots[0]! };
  }
  throw new Error('nenhuma semente serve');
}

describe('Sertão Fértil: a roça', () => {
  it('começa com tostões, seis canteiros vazios e nível 1', () => {
    const view = farmView(createFarm('a'), T0);
    expect(view.coins).toBe(START_COINS);
    expect(view.plots).toHaveLength(START_PLOTS);
    expect(view.plots.every((p) => p.crop === null)).toBe(true);
    expect(view.level).toBe(1);
  });

  it('níveis seguem 25 × n × (n − 1)', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(49)).toBe(1);
    expect(levelOf(50)).toBe(2);
    expect(levelOf(150)).toBe(3);
    expect(xpForLevel(10)).toBe(2250);
  });

  it('plantar cobra a semente e a planta fica madura no tempo dela', () => {
    const farm = applyFarm(createFarm('a'), { type: 'plant', plot: 2, crop: 'feijao' }, T0);
    expect(farm.coins).toBe(START_COINS - CROP.feijao.seed);
    expect(farm.plots[2]!.readyAt).toBe(T0 + 10 * MIN);
    expect(farmView(farm, T0).plots[2]!.stage).toBe(0);
    expect(farmView(farm, T0 + 3 * MIN).plots[2]!.stage).toBe(1);
    expect(farmView(farm, T0 + 6 * MIN).plots[2]!.stage).toBe(2);
    expect(farmView(farm, T0 + 10 * MIN).plots[2]!.stage).toBe(3);
    expect(() => applyFarm(farm, { type: 'harvest', plot: 2 }, T0 + 9 * MIN)).toThrow('Ainda não está no ponto.');
  });

  it('recusa canteiro ocupado, semente acima do nível e falta de tostões', () => {
    const farm = applyFarm(createFarm('a'), { type: 'plant', plot: 0, crop: 'coentro' }, T0);
    expect(() => applyFarm(farm, { type: 'plant', plot: 0, crop: 'coentro' }, T0)).toThrow(FarmError);
    expect(() => applyFarm(farm, { type: 'plant', plot: 1, crop: 'umbu' }, T0)).toThrow('nível 9');
    expect(() => applyFarm({ ...farm, coins: 3 }, { type: 'plant', plot: 1, crop: 'coentro' }, T0)).toThrow('Faltam tostões');
    expect(() => applyFarm(farm, { type: 'plant', plot: 9, crop: 'coentro' }, T0)).toThrow('não existe');
  });

  it('sem problemas, colhe tudo; colher dá experiência e vender dá tostões', () => {
    const { farm, p } = farmWith(0);
    const done = applyFarm(farm, { type: 'harvest', plot: 0 }, p.readyAt);
    expect(done.plots[0]).toBeNull();
    expect(done.barn.coentro).toBe(CROP.coentro.yield);
    expect(done.xp).toBe(CROP.coentro.xp);
    const sold = applyFarm(done, { type: 'sell', crop: 'coentro', amount: 3 }, p.readyAt);
    expect(sold.coins).toBe(done.coins + 3 * CROP.coentro.price);
    expect(sold.barn.coentro).toBe(1);
    expect(() => applyFarm(sold, { type: 'sell', crop: 'coentro', amount: 2 }, p.readyAt)).toThrow('Não tem tanto');
    const all = applyFarm(sold, { type: 'sellAll' }, p.readyAt);
    expect(all.barn).toEqual({});
    expect(() => applyFarm(all, { type: 'sellAll' }, p.readyAt)).toThrow('vazio');
  });

  it('problema só aparece na hora dele, e o sem cuidado tira um quarto da colheita', () => {
    const { farm, p } = farmWith(1);
    const problem = p.problems[0]!;
    expect(problem.at).toBeGreaterThan(p.plantedAt);
    expect(problem.at).toBeLessThan(p.readyAt);
    expect(farmView(farm, problem.at - 1).plots[0]!.problems).toEqual([]);
    expect(farmView(farm, problem.at).plots[0]!.problems).toEqual([problem.kind]);
    expect(() => applyFarm(farm, { type: 'tend', plot: 0, problem: problem.kind }, problem.at - 1)).toThrow('não precisa');
    // Sem cuidar: 4 × 0,75 = 3.
    expect(harvestAmount(farm.plots[0]!)).toBe(3);
    const tended = applyFarm(farm, { type: 'tend', plot: 0, problem: problem.kind }, problem.at);
    expect(tended.xp).toBe(1);
    expect(harvestAmount(tended.plots[0]!)).toBe(4);
    // Depois de madura não adianta mais cuidar.
    expect(() => applyFarm(farm, { type: 'tend', plot: 0, problem: problem.kind }, p.readyAt)).toThrow('madura');
  });

  it('mesma semente, mesmos problemas: a roça é determinística', () => {
    const a = applyFarm(createFarm('x'), { type: 'plant', plot: 0, crop: 'feijao' }, T0);
    const b = applyFarm(createFarm('x'), { type: 'plant', plot: 0, crop: 'feijao' }, T0);
    expect(a).toEqual(b);
  });

  it('nos sorteios, metade sai sem problema e nunca passa de dois diferentes', () => {
    const counts = [0, 0, 0];
    let farm = createFarm('muitos');
    for (let i = 0; i < 400; i++) {
      farm = applyFarm({ ...farm, coins: 1000 }, { type: 'plant', plot: 0, crop: 'coentro' }, T0);
      const problems = farm.plots[0]!.problems;
      counts[problems.length]!++;
      expect(new Set(problems.map((x) => x.kind)).size).toBe(problems.length);
      farm = applyFarm(farm, { type: 'uproot', plot: 0 }, T0);
    }
    expect(counts[0]! / 400).toBeGreaterThan(0.4);
    expect(counts[0]! / 400).toBeLessThan(0.6);
    expect(counts[2]).toBeGreaterThan(0);
  });

  it('colher tudo pega só os maduros', () => {
    let farm = createFarm('c');
    farm = applyFarm(farm, { type: 'plant', plot: 0, crop: 'coentro' }, T0);
    farm = applyFarm(farm, { type: 'plant', plot: 1, crop: 'feijao' }, T0);
    expect(() => applyFarm(farm, { type: 'harvestAll' }, T0)).toThrow('Nada maduro');
    const done = applyFarm(farm, { type: 'harvestAll' }, T0 + CROP.coentro.growMs);
    expect(done.plots[0]).toBeNull();
    expect(done.plots[1]).not.toBeNull();
  });

  it('compra canteiro com nível e tostões, até o máximo', () => {
    const farm = createFarm('d');
    expect(() => applyFarm({ ...farm, coins: 5000 }, { type: 'buyPlot' }, T0)).toThrow('nível 2');
    expect(() => applyFarm({ ...farm, xp: 50 }, { type: 'buyPlot' }, T0)).toThrow('Faltam tostões');
    let big: FarmState = { ...farm, xp: 1_000_000, coins: 1_000_000 };
    while (big.plots.length < MAX_PLOTS) big = applyFarm(big, { type: 'buyPlot' }, T0);
    expect(farmView(big, T0).nextPlot).toBeNull();
    expect(() => applyFarm(big, { type: 'buyPlot' }, T0)).toThrow('máximo');
  });
});

describe('Sertão Fértil: vizinhança', () => {
  it('ajudar o vizinho cuida do canteiro dele e rende ao ajudante, até o limite do dia', () => {
    const { farm: owner, p } = farmWith(1);
    const kind = p.problems[0]!.kind;
    const at = p.problems[0]!.at;
    const helper = createFarm('h');
    const r = helpNeighbor(owner, helper, 0, kind, at);
    expect(r.rewarded).toBe(true);
    expect(r.owner.plots[0]!.problems[0]!.fixed).toBe(true);
    expect(r.helper.xp).toBe(NEIGHBORS.helpXp);
    expect(r.helper.coins).toBe(START_COINS + NEIGHBORS.helpCoins);
    expect(() => helpNeighbor(r.owner, r.helper, 0, kind, at)).toThrow('não precisa');
    const tired = helpNeighbor(owner, { ...helper, day: r.helper.day, helpsToday: NEIGHBORS.helpsPerDay }, 0, kind, at);
    expect(tired.rewarded).toBe(false);
    expect(tired.owner.plots[0]!.problems[0]!.fixed).toBe(true);
    // No dia seguinte, a ajuda volta a render.
    const nextDay = helpNeighbor(owner, { ...helper, day: r.helper.day - 1, helpsToday: NEIGHBORS.helpsPerDay }, 0, kind, at);
    expect(nextDay.rewarded).toBe(true);
  });

  it('beliscar leva uma unidade do maduro, uma vez por vizinho, e deixa o dono com pelo menos 70%', () => {
    const owner = applyFarm({ ...createFarm('o'), xp: 1_000_000, coins: 1000 }, { type: 'plant', plot: 0, crop: 'umbu' }, T0);
    const ready = owner.plots[0]!.readyAt;
    expect(() => pinchNeighbor(owner, createFarm('v'), 0, 'v1', ready - 1)).toThrow('Ainda não');
    const before = harvestAmount(owner.plots[0]!);
    const cap = pinchCap(owner.plots[0]!);
    expect(cap).toBe(Math.floor(before * 0.3));
    expect(cap).toBeGreaterThan(0);
    const visitor = createFarm('v');
    expect(neighborView(owner, 'v1', visitor, ready).plots[0]!.canPinch).toBe(true);
    let r = pinchNeighbor(owner, visitor, 0, 'v1', ready);
    expect(r.visitor.barn.umbu).toBe(1);
    expect(harvestAmount(r.owner.plots[0]!)).toBe(before - 1);
    expect(neighborView(r.owner, 'v1', r.visitor, ready).plots[0]!.canPinch).toBe(false);
    expect(() => pinchNeighbor(r.owner, r.visitor, 0, 'v1', ready)).toThrow('já beliscou');
    for (let i = 2; i <= cap; i++) r = pinchNeighbor(r.owner, createFarm('v'), 0, `v${i}`, ready);
    expect(() => pinchNeighbor(r.owner, createFarm('v'), 0, 'v9', ready)).toThrow('demais');
    expect(harvestAmount(r.owner.plots[0]!)).toBeGreaterThanOrEqual(Math.ceil(before * 0.7));
  });

  it('a visão do vizinho não mostra tostões nem celeiro', () => {
    const view = neighborView(createFarm('o'), 'v', createFarm('v'), T0);
    expect(Object.keys(view).sort()).toEqual(['decor', 'festa', 'house', 'improvements', 'level', 'medals', 'now', 'plots']);
  });

  it('a tabela de sementes vai do nível 1 ao 9, cada uma rendendo mais que a semente', () => {
    expect(CROPS[0]!.level).toBe(1);
    for (const c of CROPS) expect(c.yield * c.price).toBeGreaterThan(c.seed);
  });
});

describe('Sertão Fértil: câmbio', () => {
  // As contas do câmbio valem com os dois sentidos abertos; a chave de fechar tem teste próprio.
  beforeEach(() => { EXCHANGE.coinsToChipsOpen = true; EXCHANGE.chipsToCoinsOpen = true; });
  afterEach(() => { EXCHANGE.coinsToChipsOpen = false; EXCHANGE.chipsToCoinsOpen = false; });

  it('cada sentido fecha com a sua chave, e o fechado recusa sem mexer na roça', () => {
    const farm = createFarm('fechado');
    EXCHANGE.coinsToChipsOpen = false;
    expect(() => exchange(farm, 'toChips', 100, 0, T0)).toThrow('tostões por fichas está fechada');
    expect(exchange(farm, 'toCoins', 2, 10, T0).farm.coins).toBe(START_COINS + 2 * EXCHANGE.coinsFromChip);
    EXCHANGE.chipsToCoinsOpen = false;
    expect(() => exchange(farm, 'toCoins', 2, 10, T0)).toThrow('fichas por tostões está fechada');
    expect(farm.coins).toBe(START_COINS);
  });

  it('cotação: 10 tostões por ficha, 5 tostões por ficha na volta', () => {
    expect(exchangeQuote('toChips', 10)).toEqual({ pay: 10, get: 1 });
    expect(exchangeQuote('toChips', 5000)).toEqual({ pay: 5000, get: 500 });
    expect(exchangeQuote('toCoins', 1)).toEqual({ pay: 1, get: 5 });
    expect(() => exchangeQuote('toChips', 7)).toThrow('10 em 10');
    expect(() => exchangeQuote('toChips', 0)).toThrow('inválida');
  });

  it('a roça antiga, sem os campos do câmbio, troca normalmente', () => {
    const old: Partial<FarmState> = createFarm('velha');
    delete old.coinsOutToday;
    delete old.chipsInToday;
    delete old.exchanges;
    const r = exchange(old as FarmState, 'toChips', 10, 0, T0);
    expect(r.seq).toBe(1);
    expect(r.chipsDelta).toBe(1);
    expect(exchangeLeft(r.farm, T0).coins).toBe(EXCHANGE.coinsPerDay - 10);
  });
});

describe('Sertão Fértil: casas e melhorias', () => {
  it('a casa sobe uma de cada vez, com nível e tostões, até a sede da fazenda', () => {
    const farm = createFarm('casa');
    expect(farmView(farm, T0).house).toBe(0);
    expect(() => applyFarm({ ...farm, coins: 100_000 }, { type: 'buyHouse' }, T0)).toThrow('nível 3');
    expect(() => applyFarm({ ...farm, xp: xpForLevel(3) }, { type: 'buyHouse' }, T0)).toThrow('Faltam tostões');
    let rich: FarmState = { ...farm, xp: 1_000_000, coins: 1_000_000 };
    for (let i = 1; i < HOUSES.length; i++) {
      const before = rich.coins;
      rich = applyFarm(rich, { type: 'buyHouse' }, T0);
      expect(rich.house).toBe(i);
      expect(rich.coins).toBe(before - HOUSES[i]!.price);
    }
    expect(() => applyFarm(rich, { type: 'buyHouse' }, T0)).toThrow('sede');
  });

  it('cada melhoria se compra uma vez, e a visão do vizinho mostra a casa e as melhorias', () => {
    const farm: FarmState = { ...createFarm('m'), xp: xpForLevel(2), coins: 300 };
    expect(() => applyFarm(farm, { type: 'buyImprovement', id: 'jardim' }, T0)).toThrow('nível 3');
    const bought = applyFarm(farm, { type: 'buyImprovement', id: 'cisterna' }, T0);
    expect(bought.coins).toBe(50);
    expect(farmView(bought, T0).improvements).toEqual(['cisterna']);
    expect(() => applyFarm({ ...bought, coins: 1000 }, { type: 'buyImprovement', id: 'cisterna' }, T0)).toThrow('já tem');
    expect(() => applyFarm({ ...farm, coins: 100 }, { type: 'buyImprovement', id: 'cisterna' }, T0)).toThrow('Faltam tostões');
    expect(neighborView(bought, 'v', createFarm('v'), T0).improvements).toEqual(['cisterna']);
  });

  it('casas e melhorias custam cada vez mais e pedem nível crescente', () => {
    for (const list of [HOUSES, IMPROVEMENTS]) {
      for (let i = 1; i < list.length; i++) {
        expect(list[i]!.price).toBeGreaterThan(list[i - 1]!.price);
        expect(list[i]!.level).toBeGreaterThanOrEqual(list[i - 1]!.level);
      }
    }
  });
});

describe('Sertão Fértil: ajudas das casas e melhorias', () => {
  const rich = (improvements: FarmState['improvements'], house = 0): FarmState => ({ ...createFarm('ajuda'), xp: 1_000_000, coins: 1_000_000, improvements, house });
  /** Planta muitas vezes e conta os problemas de cada tipo. */
  function problemCount(farm: FarmState) {
    const n = { mato: 0, praga: 0, seca: 0 };
    let f = farm;
    for (let i = 0; i < 600; i++) {
      f = applyFarm(f, { type: 'plant', plot: 0, crop: 'coentro' }, T0);
      for (const x of f.plots[0]!.problems) n[x.kind]++;
      f = applyFarm(f, { type: 'uproot', plot: 0 }, T0);
    }
    return n;
  }

  it('cisterna corta a terra seca pela metade e o açude acaba com ela', () => {
    const none = problemCount(rich([]));
    const cist = problemCount(rich(['cisterna']));
    const acude = problemCount(rich(['acude']));
    expect(cist.seca / none.seca).toBeGreaterThan(0.35);
    expect(cist.seca / none.seca).toBeLessThan(0.65);
    expect(acude.seca).toBe(0);
    expect(acude.mato).toBeGreaterThan(0);
  });

  it('jardim dá XP a mais ao cuidar', () => {
    for (let seed = 0; seed < 300; seed++) {
      const farm = applyFarm({ ...createFarm(seed), improvements: ['jardim'] }, { type: 'plant', plot: 0, crop: 'coentro' }, T0);
      const x = farm.plots[0]!.problems[0];
      if (!x) continue;
      expect(applyFarm(farm, { type: 'tend', plot: 0, problem: x.kind }, x.at).xp).toBe(2);
      return;
    }
    throw new Error('nenhuma semente serve');
  });

  it('curral aumenta a colheita e cata-vento encurta o crescimento', () => {
    const base = applyFarm(rich([]), { type: 'plant', plot: 0, crop: 'umbu' }, T0).plots[0]!;
    const both = applyFarm(rich(['curral', 'catavento']), { type: 'plant', plot: 0, crop: 'umbu' }, T0).plots[0]!;
    expect(both.extra).toBe(1);
    expect(both.readyAt - T0).toBe(Math.round(CROP.umbu.growMs * 0.9));
    expect(harvestAmount({ ...both, problems: [] })).toBe(harvestAmount({ ...base, problems: [] }) + 1);
  });

  it('casa de farinha vende a mandioca mais caro, e só ela', () => {
    const farm: FarmState = { ...rich(['farinha']), coins: 0, barn: { mandioca: 2, milho: 1 } };
    const sold = applyFarm(farm, { type: 'sellAll' }, T0);
    expect(sold.coins).toBe(2 * 27 + CROP.milho.price);
  });

  it('pomar dá cajus uma vez por dia', () => {
    expect(() => applyFarm(rich([]), { type: 'orchard' }, T0)).toThrow('pomar');
    const farm = rich(['pomar']);
    expect(farmView(farm, T0).orchardReady).toBe(true);
    const got = applyFarm(farm, { type: 'orchard' }, T0);
    expect(got.barn.caju).toBe(2);
    expect(farmView(got, T0).orchardReady).toBe(false);
    expect(() => applyFarm(got, { type: 'orchard' }, T0 + 60_000)).toThrow('amanhã');
    expect(applyFarm(got, { type: 'orchard' }, T0 + 24 * 3_600_000).barn.caju).toBe(4);
  });

  it('a casa dá XP a mais na colheita e mais ajudas que rendem', () => {
    let farm = applyFarm(rich([], 4), { type: 'plant', plot: 0, crop: 'umbu' }, T0);
    farm = { ...farm, plots: [{ ...farm.plots[0]!, problems: [] }, ...farm.plots.slice(1)] };
    const done = applyFarm(farm, { type: 'harvest', plot: 0 }, farm.plots[0]!.readyAt);
    expect(done.xp - farm.xp).toBe(Math.round(CROP.umbu.xp * (1 + HOUSES[4]!.xpBonus)));
    expect(farmView(rich([], 4), T0).helpsLeft).toBe(NEIGHBORS.helpsPerDay + HOUSES[4]!.extraHelps);
  });
});

describe('Sertão Fértil: pedidos, presente, itens e joias', () => {
  const lvl = (n: number) => 25 * n * (n - 1);
  const DAY = 24 * 3_600_000;

  it('três pedidos por dia, com o que o nível planta, pagando mais que o celeiro', () => {
    const view = farmView({ ...createFarm('p'), xp: lvl(5) }, T0);
    expect(view.orders).toHaveLength(DAILY.orders);
    for (const o of view.orders) {
      for (const x of o.items) expect(CROP[x.crop].level).toBeLessThanOrEqual(5);
      const value = o.items.reduce((s, x) => s + x.amount * CROP[x.crop].price, 0);
      expect(o.coins).toBeGreaterThan(value);
    }
    // Mesmo dia, mesmos pedidos; outro dia, pedidos novos.
    expect(farmView({ ...createFarm('p'), xp: lvl(5) }, T0 + 1000).orders).toEqual(view.orders);
  });

  it('entregar um pedido tira do celeiro e paga tostões e XP, uma vez só', () => {
    const farm: FarmState = { ...createFarm('e'), xp: lvl(5) };
    const order = farmView(farm, T0).orders[0]!;
    expect(() => applyFarm(farm, { type: 'deliver', order: 0 }, T0)).toThrow('Faltam');
    const barn = Object.fromEntries(order.items.map((x) => [x.crop, x.amount + 1]));
    const done = applyFarm({ ...farm, barn }, { type: 'deliver', order: 0 }, T0);
    expect(done.coins).toBe(farm.coins + order.coins);
    expect(done.xp).toBe(farm.xp + order.xp);
    for (const x of order.items) expect(done.barn[x.crop]).toBe(1);
    expect(() => applyFarm(done, { type: 'deliver', order: 0 }, T0)).toThrow('já foi entregue');
  });

  it('presente do dia cresce com os dias seguidos e no 7º traz adubos (joias só se compram)', () => {
    let farm: FarmState = { ...createFarm('g'), xp: lvl(3) };
    for (let d = 0; d < 7; d++) {
      const before = farm.coins;
      farm = applyFarm(farm, { type: 'gift' }, T0 + d * DAY);
      expect(farm.coins - before).toBe(DAILY.giftCoins * 3 * (d + 1));
      expect(() => applyFarm(farm, { type: 'gift' }, T0 + d * DAY + 1000)).toThrow('amanhã');
    }
    expect(farm.gems ?? 0).toBe(0);
    expect(farm.items?.adubo).toBe(DAILY.giftBonusAdubo);
    // Pulou um dia: recomeça.
    farm = applyFarm(farm, { type: 'gift' }, T0 + 9 * DAY);
    expect(farm.streak).toBe(1);
  });

  it('adubo com tostões tem limite por dia; com joias, não; e corta o tempo pela metade', () => {
    let farm: FarmState = { ...createFarm('a'), xp: lvl(4), coins: 100_000 };
    for (let i = 0; i < ITEMS.adubo.perDay; i++) farm = applyFarm(farm, { type: 'buyItem', item: 'adubo', pay: 'coins' }, T0);
    expect(farm.coins).toBe(100_000 - ITEMS.adubo.perDay * (20 + 40));
    expect(() => applyFarm(farm, { type: 'buyItem', item: 'adubo', pay: 'coins' }, T0)).toThrow('por dia');
    expect(() => applyFarm(farm, { type: 'buyItem', item: 'adubo', pay: 'gems' }, T0)).toThrow('joias');
    farm = addGems(farm, 'teste', 3, 'teste', T0);
    farm = applyFarm(farm, { type: 'buyItem', item: 'adubo', pay: 'gems' }, T0);
    expect(farm.gems).toBe(2);
    expect(farm.items?.adubo).toBe(ITEMS.adubo.perDay + 1);
    farm = applyFarm(farm, { type: 'plant', plot: 0, crop: 'milho' }, T0);
    const used = applyFarm(farm, { type: 'useItem', item: 'adubo', plot: 0 }, T0 + 10 * 60_000);
    expect(used.plots[0]!.readyAt).toBe(T0 + 10 * 60_000 + 10 * 60_000);
    expect(() => applyFarm(farm, { type: 'useItem', item: 'adubo', plot: 1 }, T0)).toThrow('vazio');
  });

  it('o ajudante cuida dos problemas das próximas 24 horas', () => {
    for (let seed = 0; seed < 300; seed++) {
      let farm: FarmState = { ...createFarm(seed), items: { ajudante: 1 } };
      farm = applyFarm(farm, { type: 'plant', plot: 0, crop: 'coentro' }, T0);
      if (!farm.plots[0]!.problems.length) continue;
      const helpedFarm = applyFarm(farm, { type: 'useItem', item: 'ajudante' }, T0);
      expect(helpedFarm.plots[0]!.problems.every((x) => x.fixed)).toBe(true);
      expect(helpedFarm.items?.ajudante).toBe(0);
      // Plantado durante o turno também vem cuidado.
      const later = applyFarm(helpedFarm, { type: 'plant', plot: 1, crop: 'coentro' }, T0 + 1000);
      expect(later.plots[1]!.problems.every((x) => x.fixed)).toBe(true);
      return;
    }
    throw new Error('nenhuma semente serve');
  });

  it('trava: joias não viram tostões nem fichas, e o extrato não lança a mesma chave duas vezes', () => {
    const farm = addGems(createFarm('t'), 'pagamento-1', 10, 'teste', T0);
    expect(addGems(farm, 'pagamento-1', 10, 'teste', T0)).toBe(farm);
    const coins = farm.coins;
    // O câmbio mexe só em tostões e fichas.
    EXCHANGE.coinsToChipsOpen = true;
    EXCHANGE.chipsToCoinsOpen = true;
    const r = exchange({ ...farm, coins: 100 }, 'toChips', 100, 0, T0);
    EXCHANGE.coinsToChipsOpen = false;
    expect(r.farm.gems).toBe(10);
    const back = exchange(farm, 'toCoins', 5, 50, T0);
    expect(back.farm.gems).toBe(10);
    EXCHANGE.chipsToCoinsOpen = false;
    // Comprar com joias não rende tostões, e item não vai para o celeiro (não se vende).
    const bought = applyFarm(farm, { type: 'buyItem', item: 'ajudante', pay: 'gems' }, T0);
    expect(bought.coins).toBe(coins);
    expect(Object.keys(bought.barn)).toEqual([]);
    expect(() => addGems(farm, 'x', -11, 'teste', T0)).toThrow('Faltam');
  });
});

describe('Sertão Fértil: joias', () => {
  const lvl = (n: number) => 25 * n * (n - 1);
  const withGems = (farm: FarmState, n: number) => addGems(farm, `t${n}`, n, 'teste', T0);

  it('pagam canteiro, casa e melhoria no lugar de tostões, mas o nível continua valendo', () => {
    let farm = withGems({ ...createFarm('j'), xp: lvl(3), coins: 0 }, 100);
    farm = applyFarm(farm, { type: 'buyPlot', pay: 'gems' }, T0);
    expect(farm.plots).toHaveLength(START_PLOTS + 1);
    expect(farm.gems).toBe(100 - gemsFor(300));
    farm = applyFarm(farm, { type: 'buyHouse', pay: 'gems' }, T0);
    expect(farm.house).toBe(1);
    farm = applyFarm(farm, { type: 'buyImprovement', id: 'cisterna', pay: 'gems' }, T0);
    expect(farm.improvements).toEqual(['cisterna']);
    expect(farm.coins).toBe(0);
    expect(farm.gems).toBe(100 - gemsFor(300) - gemsFor(600) - gemsFor(250));
    expect(() => applyFarm(farm, { type: 'buyImprovement', id: 'pomar', pay: 'gems' }, T0)).toThrow('nível 6');
    expect(() => applyFarm({ ...farm, gems: 0 }, { type: 'buyPlot', pay: 'gems' }, T0)).toThrow('Faltam joias');
  });

  it('"pronto na hora" custa joias pelas horas que faltam', () => {
    let farm = withGems({ ...createFarm('r'), xp: lvl(9), coins: 1000 }, 30);
    farm = applyFarm(farm, { type: 'plant', plot: 0, crop: 'umbu' }, T0);
    expect(ripenGems(24 * 3_600_000)).toBe(24);
    expect(ripenGems(60_000)).toBe(1);
    const at = T0 + 3_600_000 * 4.5;
    const done = applyFarm(farm, { type: 'ripen', plot: 0 }, at);
    expect(done.plots[0]!.readyAt).toBe(at);
    expect(done.gems).toBe(30 - 20);
    expect(() => applyFarm(done, { type: 'ripen', plot: 0 }, at)).toThrow('madura');
    expect(() => applyFarm({ ...farm, gems: 3 }, { type: 'ripen', plot: 0 }, T0)).toThrow('Faltam joias');
  });

  it('pacote pago credita uma vez por pagamento, e a compra de teste tem limite por dia', () => {
    const pack = GEMS.packs[0];
    let farm = creditGemPack(createFarm('c'), pack, 'p1', true, T0);
    expect(farm.gems).toBe(pack.gems);
    expect(creditGemPack(farm, pack, 'p1', true, T0)).toBe(farm);
    for (let i = 2; i <= GEMS.mockPerDay; i++) farm = creditGemPack(farm, pack, `p${i}`, true, T0);
    expect(() => creditGemPack(farm, pack, 'px', true, T0)).toThrow('por dia');
    // Sem o limite (pagamento de verdade, no futuro) e no dia seguinte, credita.
    expect(creditGemPack(farm, pack, 'px', false, T0).gems).toBe(pack.gems * (GEMS.mockPerDay + 1));
    expect(creditGemPack(farm, pack, 'py', true, T0 + 24 * 3_600_000).gems).toBe(pack.gems * (GEMS.mockPerDay + 1));
  });

  it('roça antiga com gotas de chuva passa o saldo e o extrato para joias', () => {
    const old = { ...createFarm('o'), drops: 2, dropsLog: [{ key: 'presente:1', amount: 2, reason: 'x', at: T0 }] };
    const farm = parseFarm(JSON.stringify(old))!;
    expect(farm.gems).toBe(2);
    expect(farm.gemsLog).toHaveLength(1);
    expect('drops' in farm).toBe(false);
  });
});

describe('Sertão Fértil: produção', () => {
  const HOUR = 3_600_000;
  const lvl = (n: number) => xpForLevel(n);

  it('coentro não rende mais por hora que as outras sementes', () => {
    const perHour = (c: (typeof CROPS)[number]) => ((c.yield * c.price - c.seed) / c.growMs) * HOUR;
    const xpHour = (c: (typeof CROPS)[number]) => (c.xp / c.growMs) * HOUR;
    for (const c of CROPS.filter((x) => x.id !== 'coentro' && x.level <= 3)) {
      expect(perHour(CROP.coentro)).toBeLessThanOrEqual(perHour(c));
      expect(xpHour(CROP.coentro)).toBeLessThanOrEqual(xpHour(c) + 4);
    }
  });

  it('galinhas juntam um ovo por hora até encher, e recolher guarda o resto do tempo', () => {
    let farm = applyFarm(createFarm('g'), { type: 'collect', product: 'ovo' }, T0);
    // Roça sem data: as galinhas já estão cheias.
    expect(farm.products?.ovo).toBe(ANIMALS.ovo.cap);
    expect(farm.xp).toBe(ANIMALS.ovo.cap * PRODUCTS.ovo.xp);
    expect(() => applyFarm(farm, { type: 'collect', product: 'ovo' }, T0 + HOUR - 1)).toThrow('ainda não');
    farm = applyFarm(farm, { type: 'collect', product: 'ovo' }, T0 + 2.5 * HOUR);
    expect(farm.products?.ovo).toBe(ANIMALS.ovo.cap + 2);
    // Sobrou meia hora: o próximo sai meia hora depois.
    expect(farmView(farm, T0 + 2.5 * HOUR).animals.find((a) => a.product === 'ovo')!.nextAt).toBe(T0 + 3 * HOUR);
    expect(farmView(farm, T0 + 100 * HOUR).animals.find((a) => a.product === 'ovo')!.ready).toBe(ANIMALS.ovo.cap);
  });

  it('leite só com o curral, e as cabras começam a juntar na compra', () => {
    const base = { ...createFarm('l'), xp: lvl(4), coins: 5000 };
    expect(() => applyFarm(base, { type: 'collect', product: 'leite' }, T0)).toThrow('curral');
    const farm = applyFarm(base, { type: 'buyImprovement', id: 'curral' }, T0);
    expect(() => applyFarm(farm, { type: 'collect', product: 'leite' }, T0 + HOUR)).toThrow('ainda não');
    const got = applyFarm(farm, { type: 'collect', product: 'leite' }, T0 + ANIMALS.leite.everyMs * 2);
    expect(got.products?.leite).toBe(2);
    const sold = applyFarm(got, { type: 'sellProduct', product: 'leite', amount: 2 }, T0 + ANIMALS.leite.everyMs * 2);
    expect(sold.coins).toBe(got.coins + 2 * PRODUCTS.leite.price);
    expect(() => applyFarm(sold, { type: 'sellProduct', product: 'leite', amount: 1 }, T0)).toThrow('Não tem tanto');
  });

  it('casa de farinha: a mandioca entra na fila e sai farinha; joias adiantam a fila', () => {
    const base: FarmState = { ...createFarm('f'), xp: lvl(11), improvements: ['farinha'], barn: { mandioca: 10 }, gems: 10 };
    expect(() => applyFarm({ ...base, improvements: [] }, { type: 'mill' }, T0)).toThrow('casa de farinha');
    let farm = applyFarm(base, { type: 'mill' }, T0);
    farm = applyFarm(farm, { type: 'mill' }, T0);
    farm = applyFarm(farm, { type: 'mill' }, T0);
    expect(farm.barn.mandioca).toBe(10 - 3 * MILL.mandioca);
    expect(farm.mill).toEqual([T0 + MILL.makeMs, T0 + 2 * MILL.makeMs, T0 + 3 * MILL.makeMs]);
    expect(() => applyFarm({ ...farm, barn: { mandioca: 9 } }, { type: 'mill' }, T0)).toThrow('fila');
    expect(() => applyFarm(farm, { type: 'collect', product: 'farinha' }, T0)).toThrow('Nenhuma');
    const one = applyFarm(farm, { type: 'collect', product: 'farinha' }, T0 + MILL.makeMs);
    expect(one.products?.farinha).toBe(1);
    expect(one.mill).toHaveLength(2);
    expect(() => applyFarm({ ...one, barn: {} }, { type: 'mill' }, T0)).toThrow('mandiocas');
    // Adiantar: joias pelas horas que faltam para a última fornada.
    const rushed = applyFarm(one, { type: 'millNow' }, T0 + MILL.makeMs);
    expect(rushed.gems).toBe(10 - 4);
    const all = applyFarm(rushed, { type: 'collect', product: 'farinha' }, T0 + MILL.makeMs);
    expect(all.products?.farinha).toBe(3);
    expect(() => applyFarm(all, { type: 'millNow' }, T0 + MILL.makeMs)).toThrow('esperando');
    // Vender tudo leva a farinha junto.
    expect(applyFarm(all, { type: 'sellAll' }, T0 + MILL.makeMs).coins).toBe(all.coins + 3 * PRODUCTS.farinha.price + (all.barn.mandioca ?? 0) * 27);
  });
});

describe('Sertão Fértil: metas e medalhas', () => {
  it('colher, cuidar, vender, entregar e ajudar contam nas metas', () => {
    const { farm, p } = farmWith(1);
    const tended = applyFarm(farm, { type: 'tend', plot: 0, problem: p.problems[0]!.kind }, p.problems[0]!.at);
    const done = applyFarm(tended, { type: 'harvest', plot: 0 }, p.readyAt);
    const sold = applyFarm(done, { type: 'sellAll' }, p.readyAt);
    expect(sold.stats).toMatchObject({ cuidado: 1, colheita: 1, vendas: sold.coins - done.coins });
    const helper = helpNeighbor(farm, createFarm('h'), 0, p.problems[0]!.kind, p.problems[0]!.at).helper;
    expect(helper.stats?.vizinho).toBe(1);
  });

  it('pegar a medalha dá tostões e adubo, um degrau por vez, até o ouro', () => {
    const goal = GOALS.find((g) => g.id === 'colheita')!;
    let farm: FarmState = { ...createFarm('m'), stats: { colheita: goal.steps[0] - 1 } };
    expect(() => applyFarm(farm, { type: 'claim', goal: 'colheita' }, T0)).toThrow('Ainda falta');
    expect(farmView(farm, T0).goals.find((g) => g.id === 'colheita')!.claimable).toBe(false);
    farm = { ...farm, stats: { colheita: goal.steps[2] } };
    expect(farmView(farm, T0).goals.find((g) => g.id === 'colheita')!.claimable).toBe(true);
    const coins = farm.coins;
    for (let i = 0; i < 3; i++) farm = applyFarm(farm, { type: 'claim', goal: 'colheita' }, T0);
    expect(farm.coins).toBe(coins + MEDALS.reduce((s, m) => s + m.coins, 0));
    expect(farm.items?.adubo).toBe(MEDALS.reduce((s, m) => s + m.adubo, 0));
    expect(farm.medals?.colheita).toBe(3);
    expect(() => applyFarm(farm, { type: 'claim', goal: 'colheita' }, T0)).toThrow('todas');
    // Medalhas aparecem para quem visita; as joias não compram medalha.
    expect(neighborView(farm, 'v', createFarm('v'), T0).medals).toEqual({ colheita: 3 });
    expect(farm.gemsLog ?? []).toHaveLength(0);
  });
});

describe('Sertão Fértil: lucro das sementes', () => {
  it('lucro por hora vem das tabelas e a melhor semente depende do nível e das melhorias', async () => {
    const { profitPerHour, bestSeed } = await import('../../../src/games/sertao/engine');
    expect(profitPerHour([], 'coentro')).toBe(Math.round(((4 * 2 - 6) / CROP.coentro.growMs) * 3_600_000));
    expect(bestSeed([], 1)).toBe('feijao');
    expect(CROPS.filter((c) => c.level <= 3).every((c) => profitPerHour([], c.id) <= profitPerHour([], bestSeed([], 3)))).toBe(true);
    // A casa de farinha deixa a mandioca mais cara: ela sobe no ranking.
    expect(profitPerHour(['farinha'], 'mandioca')).toBeGreaterThan(profitPerHour([], 'mandioca'));
  });
});

describe('Sertão Fértil: aviso de roça pronta', () => {
  const planting = (readyAt: number): Planting => ({ crop: 'milho', plantedAt: T0 - 60 * MIN, readyAt, problems: [], pinchedBy: [], pinched: 0 });

  it('conta só o que ficou pronto depois do último aviso', () => {
    const farm: FarmState = { ...createFarm(1), plots: [planting(T0 + 5 * MIN), planting(T0 + 20 * MIN), planting(T0 - MIN), null] };
    expect(readyNotice(farm, T0, T0 + 4 * MIN)).toBeNull();
    expect(readyNotice(farm, T0, T0 + 6 * MIN)).toBe('Sua roça espera: 1 canteiro para colher.');
    expect(readyNotice(farm, T0, T0 + 30 * MIN)).toBe('Sua roça espera: 2 canteiros para colher.');
    // O que já estava pronto antes não avisa de novo.
    expect(readyNotice(farm, T0 + 30 * MIN, T0 + 90 * MIN)).toBeNull();
  });

  it('avisa galinheiro cheio, curral cheio (se tiver curral) e farinha pronta', () => {
    const fullEggs = T0 + ANIMALS.ovo.cap * ANIMALS.ovo.everyMs;
    const base: FarmState = { ...createFarm(1), animalsAt: { ovo: T0, leite: T0 }, mill: [T0 + MILL.makeMs, T0 + 2 * MILL.makeMs] };
    expect(readyNotice(base, T0, fullEggs)).toBe('Sua roça espera: o galinheiro cheio de ovos e 2 sacos de farinha.');
    const withCurral: FarmState = { ...base, improvements: ['curral'], mill: [] };
    expect(readyNotice(withCurral, T0, T0 + ANIMALS.leite.cap * ANIMALS.leite.everyMs)).toBe('Sua roça espera: o galinheiro cheio de ovos e o curral cheio de leite.');
  });
});

describe('Sertão Fértil: presentes entre vizinhos', () => {
  const withBarn = (seed: string, barn: FarmState['barn']): FarmState => ({ ...createFarm(seed), barn });
  const ana = { id: 'ana', name: 'Ana' };

  it('sai do celeiro de quem manda e espera fechado na roça de quem recebe', () => {
    const r = sendNeighborGift(withBarn('a', { milho: 5 }), createFarm('b'), ana, 'bia', 'milho', T0);
    expect(r.sender.barn.milho).toBe(5 - NEIGHBOR_GIFTS.amount);
    expect(r.receiver.barn.milho ?? 0).toBe(0);
    expect(farmView(r.receiver, T0).inbox).toEqual([{ fromName: 'Ana', crop: 'milho', amount: NEIGHBOR_GIFTS.amount }]);
    expect(farmView(r.sender, T0).giftsLeft).toBe(NEIGHBOR_GIFTS.perDay - 1);
    expect(giftSentTo(r.sender, 'bia', T0)).toBe(true);
  });

  it('abrir põe tudo no celeiro e esvazia a caixa', () => {
    let bia = createFarm('b');
    bia = sendNeighborGift(withBarn('a', { milho: 3 }), bia, ana, 'bia', 'milho', T0).receiver;
    bia = sendNeighborGift(withBarn('c', { feijao: 9 }), bia, { id: 'caio', name: 'Caio' }, 'bia', 'feijao', T0).receiver;
    const opened = applyFarm(bia, { type: 'openGifts' }, T0 + MIN);
    expect(opened.barn).toMatchObject({ milho: 3, feijao: 3 });
    expect(opened.inbox).toEqual([]);
    expect(() => applyFarm(opened, { type: 'openGifts' }, T0 + MIN)).toThrow('Nenhum presente');
  });

  it('um por vizinho por dia, com limite diário, e volta no dia seguinte', () => {
    let me = withBarn('a', { milho: 100 });
    me = sendNeighborGift(me, createFarm('b'), ana, 'bia', 'milho', T0).sender;
    expect(giftRefusal(me, createFarm('b'), 'bia', 'milho', T0)).toContain('já mandou');
    for (let i = 1; i < NEIGHBOR_GIFTS.perDay; i++) me = sendNeighborGift(me, createFarm(`v${i}`), ana, `v${i}`, 'milho', T0).sender;
    expect(giftRefusal(me, createFarm('z'), 'z', 'milho', T0)).toContain(`Até ${NEIGHBOR_GIFTS.perDay}`);
    const tomorrow = T0 + 24 * 60 * MIN;
    expect(giftRefusal(me, createFarm('b'), 'bia', 'milho', tomorrow)).toBeNull();
    expect(giftSentTo(me, 'bia', tomorrow)).toBe(false);
  });

  it('precisa ter a colheita no celeiro e a caixa do vizinho não pode estar cheia', () => {
    expect(() => sendNeighborGift(withBarn('a', { milho: NEIGHBOR_GIFTS.amount - 1 }), createFarm('b'), ana, 'bia', 'milho', T0)).toThrow(FarmError);
    const full: FarmState = { ...createFarm('b'), inbox: Array.from({ length: NEIGHBOR_GIFTS.inbox }, () => ({ from: 'x', fromName: 'X', crop: 'milho' as const, amount: 3, at: T0 })) };
    expect(giftRefusal(withBarn('a', { milho: 9 }), full, 'bia', 'milho', T0)).toContain('cheia');
  });
});

describe('Sertão Fértil: colheita caprichada e álbum', () => {
  /** Planta feijão no canteiro 0 e colhe maduro; devolve como foi. */
  const harvestOnce = (farm: FarmState, at = T0) => {
    const planted = applyFarm(farm, { type: 'plant', plot: 0, crop: 'feijao' }, at);
    const ready = planted.plots[0]!.readyAt;
    return applyFarm(planted, { type: 'harvest', plot: 0 }, ready);
  };
  const findSeed = (ok: (f: FarmState) => boolean) => {
    for (let seed = 0; seed < 3000; seed++) {
      if (applyFarm(createFarm(seed), { type: 'plant', plot: 0, crop: 'feijao' }, T0).plots[0]!.problems.length) continue;
      const f = harvestOnce(createFarm(seed));
      if (ok(f)) return f;
    }
    throw new Error('nenhuma semente serve');
  };

  it('colheita farta dá o dobro e a tela fica sabendo', () => {
    const plain = findSeed((f) => !f.lastHarvest![0]!.bounty && !f.lastHarvest![0]!.rare);
    const lucky = findSeed((f) => f.lastHarvest![0]!.bounty && !f.lastHarvest![0]!.rare);
    expect(lucky.barn.feijao).toBe(2 * plain.barn.feijao!);
    expect(farmView(lucky, T0).lastHarvest[0]).toMatchObject({ plot: 0, crop: 'feijao', bounty: true });
  });

  it('colheita rara vira figurinha, dá unidades e experiência a mais', () => {
    const plain = findSeed((f) => !f.lastHarvest![0]!.bounty && !f.lastHarvest![0]!.rare);
    const rare = findSeed((f) => !f.lastHarvest![0]!.bounty && f.lastHarvest![0]!.rare);
    expect(rare.barn.feijao).toBe(plain.barn.feijao! + LUCK.rareExtra);
    expect(rare.xp).toBe(plain.xp + LUCK.rareXp);
    expect(rare.album).toEqual({ feijao: 1 });
    expect(albumCount(rare)).toBe(1);
  });

  it('colher em sequência soma experiência; parar zera a conta', () => {
    expect([1, 2, 3, 6, 9, 30].map(comboXp)).toEqual([0, 0, 1, 2, 3, LUCK.comboMaxXp]);
    let farm = createFarm('combo');
    for (let i = 0; i < 6; i++) farm = applyFarm(farm, { type: 'plant', plot: i, crop: 'coentro' }, T0);
    const ready = Math.max(...farm.plots.map((p) => p!.readyAt));
    const all = applyFarm(farm, { type: 'harvestAll' }, ready);
    expect(all.lastHarvest!.map((h) => h.combo)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(all.combo).toEqual({ n: 6, at: ready });
    const later = harvestOnce(all, ready + LUCK.comboMs + 1);
    expect(later.combo!.n).toBe(1);
    expect(later.lastHarvest).toHaveLength(1);
  });

  it('prêmios do álbum saem em ordem, só com figurinhas diferentes suficientes', () => {
    const farm: FarmState = { ...createFarm('a'), album: { feijao: 5 } };
    expect(() => applyFarm(farm, { type: 'claimAlbum' }, T0)).toThrow(`Junte ${ALBUM_PRIZES[0]!.at}`);
    const two = applyFarm({ ...farm, album: { feijao: 1, milho: 1 } }, { type: 'claimAlbum' }, T0);
    expect(two.coins).toBe(START_COINS + ALBUM_PRIZES[0]!.coins);
    expect(two.items!.adubo).toBe(ALBUM_PRIZES[0]!.adubo);
    expect(two.albumPrizes).toBe(1);
    expect(() => applyFarm(two, { type: 'claimAlbum' }, T0)).toThrow(`Junte ${ALBUM_PRIZES[1]!.at}`);
    const full: FarmState = { ...createFarm('b'), album: Object.fromEntries(CROPS.map((c) => [c.id, 1])), albumPrizes: ALBUM_PRIZES.length };
    expect(() => applyFarm(full, { type: 'claimAlbum' }, T0)).toThrow('todos os prêmios');
    expect(Object.keys(RARES).sort()).toEqual(CROPS.map((c) => c.id).sort());
  });
});

describe('Sertão Fértil: terra melhorada e pés que rebrotam', () => {
  const rich = (seed: string, xp = 100_000): FarmState => ({ ...createFarm(seed), coins: 50_000, xp });

  it('melhorar a terra cobra, pede nível e vai até a última', () => {
    expect(() => applyFarm({ ...createFarm('a'), coins: 50_000 }, { type: 'upgradeSoil', plot: 0 }, T0)).toThrow(`nível ${SOILS[1]!.level}`);
    let farm = applyFarm(rich('a'), { type: 'upgradeSoil', plot: 2 }, T0);
    expect(farm.coins).toBe(50_000 - SOILS[1]!.price);
    expect(farmView(farm, T0).plots.map((p) => p.soil)).toEqual([0, 0, 1, 0, 0, 0]);
    farm = applyFarm(farm, { type: 'upgradeSoil', plot: 2 }, T0);
    expect(soilOf(farm, 2)).toBe(2);
    expect(() => applyFarm(farm, { type: 'upgradeSoil', plot: 2 }, T0)).toThrow('já é a melhor');
    expect(() => applyFarm(farm, { type: 'upgradeSoil', plot: 99 }, T0)).toThrow('não existe');
    expect(() => applyFarm({ ...rich('b'), coins: 10 }, { type: 'upgradeSoil', plot: 0 }, T0)).toThrow('Faltam tostões');
  });

  it('terra melhor cresce mais rápido e dá mais', () => {
    let farm = rich('c');
    farm = applyFarm(applyFarm(farm, { type: 'upgradeSoil', plot: 1 }, T0), { type: 'upgradeSoil', plot: 1 }, T0);
    farm = applyFarm(farm, { type: 'plant', plot: 0, crop: 'feijao' }, T0);
    farm = applyFarm(farm, { type: 'plant', plot: 1, crop: 'feijao' }, T0);
    const [plain, best] = [farm.plots[0]!, farm.plots[1]!];
    expect(best.readyAt - T0).toBe(Math.round((plain.readyAt - T0) * (1 - SOILS[2]!.speed)));
    expect((best.extra ?? 0) - (plain.extra ?? 0)).toBe(SOILS[2]!.extra);
  });

  it('caju dá três colheitas: rebrota já crescido e some na última', () => {
    let farm = applyFarm(rich('d'), { type: 'plant', plot: 0, crop: 'caju' }, T0);
    expect(farm.plots[0]!.harvestsLeft).toBe(3);
    let at = farm.plots[0]!.readyAt;
    farm = applyFarm(farm, { type: 'harvest', plot: 0 }, at);
    const again = farm.plots[0]!;
    expect(again).toMatchObject({ crop: 'caju', harvestsLeft: 2, readyAt: at + CROP.caju.regrow!.ms });
    expect(farmView(farm, at).plots[0]).toMatchObject({ stage: 2, harvestsLeft: 2 });
    at = again.readyAt;
    farm = applyFarm(farm, { type: 'harvest', plot: 0 }, at);
    expect(farm.plots[0]!.harvestsLeft).toBe(1);
    farm = applyFarm(farm, { type: 'harvest', plot: 0 }, farm.plots[0]!.readyAt);
    expect(farm.plots[0]).toBeNull();
    expect(farm.stats!.colheita).toBe(3);
  });
});

describe('Sertão Fértil: roçado', () => {
  const full = (xp: number): FarmState => ({ ...createFarm('r'), coins: 50_000, xp, plots: Array.from({ length: MAX_PLOTS }, () => null) });

  it('abre com a horta cheia e o nível, e traz canteiros que funcionam como os outros', () => {
    expect(() => applyFarm({ ...createFarm('r'), coins: 50_000, xp: 100_000 }, { type: 'buyRocado' }, T0)).toThrow('Encha a horta');
    expect(() => applyFarm(full(0), { type: 'buyRocado' }, T0)).toThrow(`nível ${ROCADO.level}`);
    const farm = applyFarm(full(100_000), { type: 'buyRocado' }, T0);
    expect(farm.plots).toHaveLength(MAX_PLOTS + ROCADO.plots);
    expect(farm.coins).toBe(50_000 - ROCADO.price);
    expect(() => applyFarm(farm, { type: 'buyRocado' }, T0)).toThrow('já tem');
    expect(() => applyFarm(farm, { type: 'buyPlot' }, T0)).toThrow('tamanho máximo');
    const last = MAX_PLOTS + ROCADO.plots - 1;
    let f = applyFarm(farm, { type: 'plant', plot: last, crop: 'feijao' }, T0);
    f = applyFarm(f, { type: 'upgradeSoil', plot: last }, T0);
    f = applyFarm(f, { type: 'harvest', plot: last }, f.plots[last]!.readyAt);
    expect(f.barn.feijao).toBeGreaterThan(0);
    expect(soilOf(f, last)).toBe(1);
  });
});

describe('Sertão Fértil: ranking da semana', () => {
  const DAY = 24 * 60 * MIN;

  it('colher e ajudar vizinho somam pontos, e a semana nova começa do zero na segunda', () => {
    // 17/12/2026 é quinta: segunda 21/12 já é outra semana.
    const monday = Date.parse('2026-12-21T03:00:00Z');
    expect(weekOf(monday - 1)).toBe(weekOf(T0));
    expect(weekOf(monday)).toBe(weekOf(T0) + 1);

    let { farm } = farmWith(0);
    farm = applyFarm(farm, { type: 'harvest', plot: 0 }, farm.plots[0]!.readyAt);
    expect(weekPoints(farm, T0)).toBe(WEEK_POINTS.harvest);
    expect(farmView(farm, T0).weekPoints).toBe(WEEK_POINTS.harvest);

    const owner = farmWith(1);
    const kind = owner.p.problems[0]!.kind;
    const helped = helpNeighbor(owner.farm, farm, 0, kind, owner.p.problems[0]!.at).helper;
    expect(weekPoints(helped, T0)).toBe(WEEK_POINTS.harvest + WEEK_POINTS.help);

    expect(weekPoints(helped, T0 + 7 * DAY)).toBe(0);
    const later = farmWith(0).farm;
    const next = applyFarm({ ...later, week: helped.week }, { type: 'harvest', plot: 0 }, T0 + 7 * DAY);
    expect(weekPoints(next, T0 + 7 * DAY)).toBe(WEEK_POINTS.harvest);
  });
});

describe('Sertão Fértil: enfeites', () => {
  const rich = (): FarmState => ({ ...createFarm('d'), coins: 50_000, xp: 100_000 });

  it('compra uma vez só, respeita nível e tostões, e não vende prêmio de festa', () => {
    expect(() => applyFarm({ ...rich(), xp: 0 }, { type: 'buyDecor', decor: 'espantalho' }, T0)).toThrow(`nível ${DECOR.espantalho.level}`);
    expect(() => applyFarm({ ...rich(), coins: 0 }, { type: 'buyDecor', decor: 'banco' }, T0)).toThrow('Faltam tostões');
    expect(() => applyFarm(rich(), { type: 'buyDecor', decor: 'fogueira' }, T0)).toThrow('prêmio de festa');
    const farm = applyFarm(rich(), { type: 'buyDecor', decor: 'banco' }, T0);
    expect(farm.coins).toBe(50_000 - DECOR.banco.price!);
    expect(farmView(farm, T0).decor.owned).toEqual(['banco']);
    expect(() => applyFarm(farm, { type: 'buyDecor', decor: 'banco' }, T0)).toThrow('já tem');
  });

  it('paga com joias pelo mesmo câmbio das outras compras', () => {
    const farm = applyFarm(addGems(rich(), 'teste', 500, 'teste', T0), { type: 'buyDecor', decor: 'vasos', pay: 'gems' }, T0);
    expect(farm.coins).toBe(50_000);
    expect(farm.gems).toBe(500 - gemsFor(DECOR.vasos.price!));
  });

  it('põe, troca de lugar e guarda; não muda colheita nem tostões', () => {
    let farm = applyFarm(applyFarm(rich(), { type: 'buyDecor', decor: 'banco' }, T0), { type: 'buyDecor', decor: 'vasos' }, T0);
    const coins = farm.coins;
    expect(() => applyFarm(farm, { type: 'placeDecor', decor: 'carrinho', spot: 0 }, T0)).toThrow('ainda não tem');
    expect(() => applyFarm(farm, { type: 'placeDecor', decor: 'banco', spot: DECOR_SPOTS }, T0)).toThrow('não existe');
    farm = applyFarm(farm, { type: 'placeDecor', decor: 'banco', spot: 2 }, T0);
    farm = applyFarm(farm, { type: 'placeDecor', decor: 'vasos', spot: 2 }, T0);
    expect(farmView(farm, T0).decor.placed).toEqual([null, null, 'vasos', null, null, null]);
    farm = applyFarm(farm, { type: 'placeDecor', decor: 'banco', spot: 0 }, T0);
    farm = applyFarm(farm, { type: 'placeDecor', decor: 'banco', spot: 5 }, T0);
    expect(farmView(farm, T0).decor.placed).toEqual([null, null, 'vasos', null, null, 'banco']);
    farm = applyFarm(farm, { type: 'placeDecor', decor: 'vasos', spot: null }, T0);
    expect(farmView(farm, T0).decor.placed[2]).toBeNull();
    expect(farm.coins).toBe(coins);
    expect(neighborView(farm, 'x', createFarm('v'), T0).decor).toEqual([null, null, null, null, null, 'banco']);
  });
});

describe('Sertão Fértil: festas', () => {
  const at = (iso: string) => Date.parse(iso);

  it('cada festa vale só entre as datas dela, na hora de Brasília', () => {
    expect(festaAt(at('2026-12-17T12:00:00Z'))).toBeNull();
    expect(festaAt(at('2026-12-20T02:59:00Z'))).toBeNull(); // ainda dia 19 em Brasília
    expect(festaAt(at('2026-12-20T03:00:00Z'))).toMatchObject({ festa: { id: 'reis' }, year: 2026 });
    // Janeiro ainda é a festa que começou em dezembro.
    expect(festaAt(at('2027-01-06T15:00:00Z'))).toMatchObject({ festa: { id: 'reis' }, year: 2026, endsAt: at('2027-01-07T03:00:00Z') });
    expect(festaAt(at('2027-01-07T03:00:00Z'))).toBeNull();
    expect(festaAt(at('2027-06-10T03:00:00Z'))).toMatchObject({ festa: { id: 'saojoao' }, year: 2027 });
    expect(festaAt(at('2027-06-30T23:00:00Z'))).toMatchObject({ festa: { id: 'saojoao' } });
    expect(festaAt(at('2027-07-01T03:00:00Z'))).toBeNull();
  });

  it('três entregas do celeiro, uma depois da outra; a última dá o enfeite', () => {
    const now = at('2026-12-22T12:00:00Z');
    const reis = FESTAS.find((f) => f.id === 'reis')!;
    const barn = Object.fromEntries(reis.steps.map((s) => [s.crop, s.amount]));
    let farm: FarmState = { ...createFarm('f'), barn: { ...barn, [reis.steps[0]!.crop]: reis.steps[0]!.amount - 1 } };
    expect(() => applyFarm(farm, { type: 'festaDeliver' }, at('2026-12-17T12:00:00Z'))).toThrow('Não há festa');
    expect(() => applyFarm(farm, { type: 'festaDeliver' }, now)).toThrow('Faltam 1');
    farm = { ...farm, barn };
    const before = { coins: farm.coins, xp: farm.xp };
    for (const [i, step] of reis.steps.entries()) {
      expect(farmView(farm, now).festa).toMatchObject({ id: 'reis', step: i });
      farm = applyFarm(farm, { type: 'festaDeliver' }, now);
      expect(farm.barn[step.crop]).toBe(0);
    }
    expect(farm.coins).toBe(before.coins + reis.steps.reduce((n, s) => n + s.coins, 0));
    expect(farm.xp).toBe(before.xp + reis.steps.reduce((n, s) => n + s.xp, 0));
    expect(farmView(farm, now).decor.owned).toEqual([reis.prize]);
    expect(() => applyFarm(farm, { type: 'festaDeliver' }, now)).toThrow('todas as entregas');
    // No ano seguinte a festa recomeça, e o enfeite não repete.
    const nextYear = at('2027-12-22T12:00:00Z');
    expect(farmView(farm, nextYear).festa).toMatchObject({ step: 0 });
    let again: FarmState = { ...farm, barn };
    for (let i = 0; i < reis.steps.length; i++) again = applyFarm(again, { type: 'festaDeliver' }, nextYear);
    expect(again.decor!.owned).toEqual([reis.prize]);
  });

  it('toda festa pede colheitas que existem e dá um enfeite que não se compra', () => {
    for (const festa of FESTAS) {
      expect(festa.steps).toHaveLength(3);
      for (const step of festa.steps) expect(CROP[step.crop]).toBeDefined();
      expect(DECOR[festa.prize].price).toBeNull();
    }
  });
});
