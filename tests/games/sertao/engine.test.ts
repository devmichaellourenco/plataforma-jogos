import { describe, expect, it } from 'vitest';
import {
  CROP, CROPS, EXCHANGE, FarmError, HOUSES, IMPROVEMENTS, exchange, exchangeLeft, exchangeQuote, MAX_PLOTS, NEIGHBORS, START_COINS, START_PLOTS, applyFarm, createFarm, farmView, harvestAmount,
  helpNeighbor, levelOf, neighborView, pinchCap, pinchNeighbor, xpForLevel, type FarmState, type Planting,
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
    const done = applyFarm(farm, { type: 'harvestAll' }, T0 + 2 * MIN);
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
    expect(Object.keys(view).sort()).toEqual(['house', 'improvements', 'level', 'now', 'plots']);
  });

  it('a tabela de sementes vai do nível 1 ao 9, cada uma rendendo mais que a semente', () => {
    expect(CROPS[0]!.level).toBe(1);
    for (const c of CROPS) expect(c.yield * c.price).toBeGreaterThan(c.seed);
  });
});

describe('Sertão Fértil: câmbio', () => {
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
