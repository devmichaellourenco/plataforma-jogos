import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CROP, EXCHANGE, FARM_NOTICE, START_COINS, type FarmState } from '../../src/games/sertao/engine';
import { Ledger } from '../../src/platform/ledger/ledger';
import { STARTER_BALANCE } from '../../src/platform/wallet';
import { FRIEND_LIMIT, FarmService, mockPayments, parseAction } from '../../src/games/sertao/service';
import { HttpError, type RouteRequest } from '../../server/api';
import { sertaoRoutes } from '../../server/sertao';
import { SqliteStore } from '../../server/store';

const T0 = Date.parse('2026-12-17T12:00:00Z');
let now = T0;
let store: SqliteStore;
let farms: FarmService;
let ledger: Ledger;
let seeds = 0;

function account(id: string, nickname: string) {
  store.createAccount({ id, email: `${id}@exemplo.com`, nickname, avatar: `rosto-${id}`, createdAt: new Date(T0).toISOString() });
  ledger.grantStarter(id);
}

const farmOf = (id: string) => JSON.parse(store.getFarm(id)!) as FarmState;

beforeEach(() => {
  now = T0;
  store = new SqliteStore(':memory:');
  ledger = new Ledger(store, () => now);
  farms = new FarmService({ store, chips: ledger, now: () => now, randomSeed: () => `s${seeds++}`, profile: (id) => { const a = store.findAccount(id); return a && { nickname: a.nickname, avatar: a.avatar }; } });
  account('ana', 'Ana');
  account('bia', 'Bia');
});

/** Planta coentro no canteiro 0 até sair com o número de problemas pedido (arrancando o que não serve). */
function plantWith(id: string, problems: number) {
  for (let i = 0; i < 200; i++) {
    farms.act(id, { type: 'plant', plot: 0, crop: 'coentro' });
    if (farmOf(id).plots[0]!.problems.length === problems) return farmOf(id).plots[0]!;
    farms.act(id, { type: 'uproot', plot: 0 });
  }
  throw new Error('sem sorte');
}

describe('Sertão Fértil no servidor', () => {
  it('a roça nasce na primeira visita e fica guardada', () => {
    expect(store.getFarm('ana')).toBeNull();
    const view = farms.mine('ana');
    expect(view.coins).toBe(START_COINS);
    expect(store.getFarm('ana')).not.toBeNull();
    farms.act('ana', { type: 'plant', plot: 1, crop: 'feijao' });
    expect(farms.mine('ana').plots[1]!.crop).toBe('feijao');
    expect(farms.mine('ana').coins).toBe(START_COINS - CROP.feijao.seed);
  });

  it('pedido recusado não grava nada', () => {
    farms.mine('ana');
    const before = store.getFarm('ana');
    expect(() => farms.act('ana', { type: 'harvest', plot: 0 })).toThrow('vazio');
    expect(store.getFarm('ana')).toBe(before);
  });

  it('vizinhos: lista, visita sem ver tostões, ajuda e belisca', () => {
    farms.mine('bia');
    const p = plantWith('ana', 1);
    expect(farms.neighbors('bia')).toEqual([{ accountId: 'ana', nickname: 'Ana', avatar: 'rosto-ana', level: 1, chores: 0, ripe: 0, friend: false }]);
    now = p.problems[0]!.at;
    expect(farms.neighbors('bia')[0]!.chores).toBe(1);
    const visit = farms.visit('bia', 'ana');
    expect(visit.nickname).toBe('Ana');
    expect(visit.avatar).toBe('rosto-ana');
    expect(visit.farm).not.toHaveProperty('coins');
    expect(visit.farm.plots[0]!.problems).toEqual([p.problems[0]!.kind]);
    const helped = farms.help('bia', 'ana', 0, p.problems[0]!.kind);
    expect(helped.rewarded).toBe(true);
    expect(helped.me.xp).toBe(2);
    expect(farmOf('ana').plots[0]!.problems[0]!.fixed).toBe(true);
    // Maduro: a Bia belisca uma vez. Coentro dá 4, e 30% de 4 é 1.
    now = p.readyAt;
    expect(farms.neighbors('bia')[0]!.ripe).toBe(1);
    const pinched = farms.pinch('bia', 'ana', 0);
    expect(pinched.me.barn.coentro).toBe(1);
    expect(() => farms.pinch('bia', 'ana', 0)).toThrow('já beliscou');
    farms.act('ana', { type: 'harvest', plot: 0 });
    expect(farmOf('ana').barn.coentro).toBe(3);
  });

  it('não visita a própria roça nem vizinho que não existe', () => {
    farms.mine('ana');
    expect(() => farms.visit('ana', 'ana')).toThrow('sua roça');
    expect(() => farms.visit('ana', 'ninguem')).toThrow('não encontrado');
  });

  it('excluir a conta apaga a roça', () => {
    farms.mine('ana');
    store.eraseAccount('ana', T0);
    expect(store.getFarm('ana')).toBeNull();
  });

  it('só aceita ações no formato certo', () => {
    expect(parseAction({ type: 'plant', plot: 2, crop: 'milho' })).toEqual({ type: 'plant', plot: 2, crop: 'milho' });
    expect(() => parseAction({ type: 'plant', plot: 2, crop: 'trigo' })).toThrow('desconhecida');
    expect(() => parseAction({ type: 'roubar' })).toThrow('desconhecida');
    expect(parseAction({ type: 'harvest', plot: '1' })).toEqual({ type: 'harvest', plot: -1 });
    expect(parseAction({ type: 'buyHouse' })).toEqual({ type: 'buyHouse' });
    expect(parseAction({ type: 'orchard' })).toEqual({ type: 'orchard' });
    expect(parseAction({ type: 'buyImprovement', id: 'acude' })).toEqual({ type: 'buyImprovement', id: 'acude' });
    expect(() => parseAction({ type: 'buyImprovement', id: 'piscina' })).toThrow('desconhecida');
  });

  describe('câmbio do armazém', () => {
    beforeEach(() => { EXCHANGE.coinsToChipsOpen = true; EXCHANGE.chipsToCoinsOpen = true; });
    afterEach(() => { EXCHANGE.coinsToChipsOpen = false; EXCHANGE.chipsToCoinsOpen = false; });

    it('com tostões → fichas fechado, o servidor recusa e não grava nada', () => {
      EXCHANGE.coinsToChipsOpen = false;
      farms.mine('ana');
      const before = store.getFarm('ana');
      const chips = ledger.balance('ana');
      expect(() => farms.exchange('ana', 'toChips', 100)).toThrow('fechada por enquanto');
      expect(store.getFarm('ana')).toBe(before);
      expect(ledger.balance('ana')).toBe(chips);
      expect(farms.exchange('ana', 'toCoins', 10).farm.coins).toBe(START_COINS + 10 * EXCHANGE.coinsFromChip);
      // Os dois fechados (como está hoje): fichas → tostões também recusa, sem gravar.
      EXCHANGE.chipsToCoinsOpen = false;
      const now2 = store.getFarm('ana');
      expect(() => farms.exchange('ana', 'toCoins', 10)).toThrow('fichas por tostões está fechada');
      expect(store.getFarm('ana')).toBe(now2);
    });

    /** O extrato fecha: cada linha leva o saldo certo, e só há boas-vindas e câmbio. */
    function ledgerCloses(id: string) {
      const txs = ledger.transactions(id, 1000).reverse();
      let running = 0;
      for (const tx of txs) {
        running += tx.amount;
        expect(tx.balanceAfter).toBe(running);
      }
      expect(running).toBe(ledger.balance(id));
      expect(txs.filter((t) => t.kind !== 'exchange').map((t) => t.kind)).toEqual(['starter']);
    }
    /** Dá tostões à roça da Ana, direto no banco. */
    function giveCoins(coins: number) {
      farms.mine('ana');
      store.putFarm('ana', JSON.stringify({ ...farmOf('ana'), coins }), 1, now);
    }

    it('10 tostões viram 1 ficha, e o extrato registra', () => {
      const r = farms.exchange('ana', 'toChips', 100);
      expect(r.chips).toBe(STARTER_BALANCE + 10);
      expect(r.farm.coins).toBe(START_COINS - 100);
      expect(r.farm.exchangeLeft.coins).toBe(EXCHANGE.coinsPerDay - 100);
      const [tx] = ledger.transactions('ana', 1);
      expect(tx).toMatchObject({ kind: 'exchange', amount: 10, reference: 'Sertão Fértil: 100 tostões por 10 fichas' });
      expect(() => farms.exchange('ana', 'toChips', 15)).toThrow('de 10 em 10');
      ledgerCloses('ana');
    });

    it('1 ficha vira 5 tostões', () => {
      const r = farms.exchange('ana', 'toCoins', 100);
      expect(r.farm.coins).toBe(START_COINS + 500);
      expect(r.chips).toBe(STARTER_BALANCE - 100);
      ledgerCloses('ana');
    });

    it('ir e voltar perde metade', () => {
      farms.exchange('ana', 'toCoins', 100);
      const back = farms.exchange('ana', 'toChips', 500).chips;
      expect(back).toBe(STARTER_BALANCE - 50);
      ledgerCloses('ana');
    });

    it('limite por dia nos dois sentidos, e o dia seguinte libera', () => {
      giveCoins(20_000);
      farms.exchange('ana', 'toChips', EXCHANGE.coinsPerDay);
      expect(() => farms.exchange('ana', 'toChips', 10)).toThrow('Hoje ainda dá para trocar 0 tostões');
      farms.exchange('ana', 'toCoins', EXCHANGE.chipsPerDay);
      expect(() => farms.exchange('ana', 'toCoins', 1)).toThrow('0 fichas');
      now += 24 * 60 * 60_000;
      expect(farms.exchange('ana', 'toChips', 10).farm.exchangeLeft.coins).toBe(EXCHANGE.coinsPerDay - 10);
      ledgerCloses('ana');
    });

    it('troca recusada não mexe em nada', () => {
      farms.mine('ana');
      const farm = store.getFarm('ana');
      const balance = ledger.balance('ana');
      expect(() => farms.exchange('ana', 'toChips', START_COINS + 10)).toThrow('Faltam tostões');
      expect(() => farms.exchange('ana', 'toCoins', STARTER_BALANCE + 1)).toThrow('Faltam fichas');
      expect(() => farms.exchange('ana', 'toChips', -10)).toThrow('inválida');
      expect(() => farms.exchange('ana', 'roubar', 10)).toThrow('desconhecida');
      expect(store.getFarm('ana')).toBe(farm);
      expect(ledger.balance('ana')).toBe(balance);
      expect(ledger.transactions('ana', 10)).toHaveLength(1);
    });

    it('cada troca tem chave própria no extrato', () => {
      farms.exchange('ana', 'toChips', 10);
      farms.exchange('ana', 'toCoins', 1);
      expect(ledger.hasEntry('ana', 'sertao:cambio:1')).toBe(true);
      expect(ledger.hasEntry('ana', 'sertao:cambio:2')).toBe(true);
    });
  });

  describe('convite para a vizinhança', () => {
    it('quem abre o convite vira vizinho fixo dos dois lados, antes dos estranhos', () => {
      account('caio', 'Caio');
      farms.mine('ana');
      farms.mine('caio');
      now += 1000;
      farms.mine('bia');
      expect(farms.acceptInvite('bia', 'ana')).toEqual({ nickname: 'Ana', avatar: 'rosto-ana', added: true });
      expect(farms.acceptInvite('bia', 'ana').added).toBe(false);
      now += 1000;
      farms.act('caio', { type: 'plant', plot: 0, crop: 'coentro' });
      expect(farms.neighbors('bia').map((n) => [n.accountId, n.friend])).toEqual([['ana', true], ['caio', false]]);
      expect(farms.neighbors('ana').map((n) => [n.accountId, n.friend])).toEqual([['bia', true], ['caio', false]]);
    });

    it('cria a roça de quem chega pelo convite', () => {
      farms.mine('ana');
      expect(store.getFarm('bia')).toBeNull();
      farms.acceptInvite('bia', 'ana');
      expect(store.getFarm('bia')).not.toBeNull();
    });

    it('recusa convite próprio, de conta sem roça e código estranho', () => {
      farms.mine('ana');
      expect(() => farms.acceptInvite('ana', 'ana')).toThrow('Esse convite é seu');
      expect(() => farms.acceptInvite('ana', 'bia')).toThrow('Convite não encontrado');
      expect(() => farms.acceptInvite('ana', 'ninguem')).toThrow('Convite não encontrado');
      expect(() => farms.acceptInvite('ana', '../x')).toThrow('Convite inválido');
      expect(() => farms.acceptInvite('ana', 42)).toThrow('Convite inválido');
      expect(store.friendCount('ana')).toBe(0);
    });

    it('vizinhança tem limite', () => {
      farms.mine('ana');
      for (let i = 0; i < FRIEND_LIMIT; i++) {
        account(`v${i}`, `V${i}`);
        farms.acceptInvite(`v${i}`, 'ana');
      }
      expect(() => farms.acceptInvite('bia', 'ana')).toThrow('já está cheia');
      expect(store.friendCount('bia')).toBe(0);
    });

    it('desfazer tira dos dois lados e a roça continua lá', () => {
      farms.mine('ana');
      farms.acceptInvite('bia', 'ana');
      const left = farms.unfriend('ana', 'bia');
      expect(left).toEqual([expect.objectContaining({ accountId: 'bia', friend: false })]);
      expect(farms.neighbors('bia')[0]).toMatchObject({ accountId: 'ana', friend: false });
      expect(store.getFarm('bia')).not.toBeNull();
    });

    it('apagar a conta apaga a vizinhança dela', () => {
      farms.mine('ana');
      farms.acceptInvite('bia', 'ana');
      store.eraseAccount('bia', now);
      expect(store.friendCount('ana')).toBe(0);
    });
  });

  describe('rotas /api/sertao', () => {
    const routes = () => sertaoRoutes(farms);
    const req = (method: string, path: string, body: Record<string, unknown> = {}, who: string | null = 'ana'): RouteRequest => ({
      method, path, body: async () => body,
      accountId: () => { if (!who) throw new HttpError(401, 'Entre na sua conta.'); return who; },
    });

    it('atende a roça, os vizinhos e ignora outros caminhos', async () => {
      expect(await routes()(req('GET', '/api/me'))).toBeUndefined();
      expect(await routes()(req('GET', '/api/sertao/roca'))).toMatchObject({ coins: START_COINS });
      expect(await routes()(req('POST', '/api/sertao/roca', { type: 'plant', plot: 0, crop: 'coentro' }))).toMatchObject({ coins: START_COINS - CROP.coentro.seed });
      farms.mine('bia');
      expect(await routes()(req('GET', '/api/sertao/vizinhos'))).toMatchObject({ neighbors: [{ accountId: 'bia' }] });
      expect(await routes()(req('GET', '/api/sertao/vizinhos/bia'))).toMatchObject({ nickname: 'Bia' });
      await expect(routes()(req('POST', '/api/sertao/cambio', { direction: 'toChips', amount: 10 }))).rejects.toMatchObject({ status: 400 });
      await expect(routes()(req('POST', '/api/sertao/cambio', { direction: 'toCoins', amount: 1 }))).rejects.toMatchObject({ status: 400 });
    });

    it('convite e desfazer passam pela rota', async () => {
      farms.mine('bia');
      expect(await routes()(req('POST', '/api/sertao/convite', { de: 'bia' }))).toMatchObject({ nickname: 'Bia', added: true });
      expect(await routes()(req('GET', '/api/sertao/vizinhos'))).toMatchObject({ neighbors: [{ accountId: 'bia', friend: true }] });
      expect(await routes()(req('POST', '/api/sertao/vizinhos/bia/desfazer'))).toMatchObject({ neighbors: [{ accountId: 'bia', friend: false }] });
      await expect(routes()(req('POST', '/api/sertao/convite', { de: 'ana' }))).rejects.toMatchObject({ status: 400 });
      await expect(routes()(req('POST', '/api/sertao/convite', { de: 'bia' }, null))).rejects.toMatchObject({ status: 401 });
    });

    it('sem conta é 401 e recusa do jogo é 400', async () => {
      await expect(routes()(req('GET', '/api/sertao/roca', {}, null))).rejects.toMatchObject({ status: 401 });
      await expect(routes()(req('POST', '/api/sertao/roca', { type: 'harvest', plot: 0 }))).rejects.toMatchObject({ status: 400, message: 'O canteiro está vazio.' });
      await expect(routes()(req('POST', '/api/sertao/vizinhos/bia/beliscar', { plot: 0 }))).rejects.toMatchObject({ status: 400 });
    });

    it('produção e metas passam pela rota; produto ou meta desconhecidos são recusados', async () => {
      const got = await routes()(req('POST', '/api/sertao/roca', { type: 'collect', product: 'ovo' })) as { products: { ovo: number } };
      expect(got.products.ovo).toBeGreaterThan(0);
      expect(await routes()(req('POST', '/api/sertao/roca', { type: 'sellProduct', product: 'ovo', amount: 1 }))).toMatchObject({ products: { ovo: got.products.ovo - 1 } });
      await expect(routes()(req('POST', '/api/sertao/roca', { type: 'collect', product: 'ouro' }))).rejects.toMatchObject({ status: 400 });
      await expect(routes()(req('POST', '/api/sertao/roca', { type: 'claim', goal: 'colheita' }))).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Ainda falta') });
      await expect(routes()(req('POST', '/api/sertao/roca', { type: 'claim', goal: 'joias' }))).rejects.toMatchObject({ status: 400 });
      await expect(routes()(req('POST', '/api/sertao/roca', { type: 'mill' }))).rejects.toMatchObject({ status: 400, message: expect.stringContaining('casa de farinha') });
    });
  });

  it('joias: entram com chave única e não mexem nas fichas nem em tostões', () => {
    farms.mine('ana');
    const chips = ledger.balance('ana');
    const a = farms.grantGems('ana', 'pg-1', 5, 'teste');
    expect(a.gems).toBe(5);
    expect(farms.grantGems('ana', 'pg-1', 5, 'teste').gems).toBe(5);
    expect(a.coins).toBe(START_COINS);
    expect(ledger.balance('ana')).toBe(chips);
    expect(() => farms.grantGems('ana', 'pg-2', -3, 'teste')).toThrow('inválida');
    // Não há ação para vender itens, trocar joias ou passar joias a outra conta.
    expect(() => parseAction({ type: 'sell', crop: 'adubo', amount: 1 })).toThrow('desconhecida');
    expect(() => parseAction({ type: 'sellGems', amount: 1 })).toThrow('desconhecida');
    expect(() => parseAction({ type: 'giveGems', to: 'bia', amount: 1 })).toThrow('desconhecida');
    expect(() => farms.exchange('ana', 'toChips' as never, 'joias' as never)).toThrow();
    expect(parseAction({ type: 'buyItem', item: 'adubo', pay: 'gems' })).toEqual({ type: 'buyItem', item: 'adubo', pay: 'gems' });
    expect(() => parseAction({ type: 'buyItem', item: 'adubo', pay: 'fichas' })).toThrow('desconhecida');
  });

  it('loja de joias: compra de teste credita pelo provedor, com limite por dia, e fechada recusa', () => {
    let n = 0;
    const shop = new FarmService({ store, chips: ledger, now: () => now, randomSeed: () => 's', payments: mockPayments(() => `id${++n}`), profile: () => null });
    expect(shop.gemStore('ana')).toMatchObject({ mode: 'mock', left: 5 });
    const chips = ledger.balance('ana');
    const view = shop.buyGems('ana', 'bornal');
    expect(view.gems).toBe(120);
    expect(view.coins).toBe(START_COINS);
    expect(ledger.balance('ana')).toBe(chips);
    expect(farmOf('ana').gemsLog![0]).toMatchObject({ key: 'pagamento:teste-id1', amount: 120 });
    expect(() => shop.buyGems('ana', 'diamante')).toThrow('Pacote desconhecido');
    for (let i = 0; i < 4; i++) shop.buyGems('ana', 'saquinho');
    expect(() => shop.buyGems('ana', 'saquinho')).toThrow('por dia');
    expect(shop.gemStore('ana').left).toBe(0);
    const closed = new FarmService({ store, chips: ledger, now: () => now, randomSeed: () => 's', payments: mockPayments(() => 'x', 'off'), profile: () => null });
    expect(() => closed.buyGems('ana', 'bornal')).toThrow('fechada');
    expect(() => farms.buyGems('ana', 'bornal')).toThrow('fechada');
    expect(parseAction({ type: 'buyPlot', pay: 'gems' })).toEqual({ type: 'buyPlot', pay: 'gems' });
    expect(parseAction({ type: 'buyHouse', pay: 'fichas' })).toEqual({ type: 'buyHouse' });
    expect(parseAction({ type: 'ripen', plot: 2 })).toEqual({ type: 'ripen', plot: 2 });
  });
});

describe('aviso de roça pronta', () => {
  const MIN = 60_000;
  it('avisa quem saiu da roça e tem colheita madura, sem repetir', () => {
    farms.act('ana', { type: 'plant', plot: 0, crop: 'coentro' });
    const ready = farmOf('ana').plots[0]!.readyAt;
    const last = new Map<string, number>();
    const due = () => farms.dueNotices(['ana', 'bia'], (id) => last.get(id) ?? null);
    // Ainda crescendo: nada.
    now = ready - MIN;
    expect(due()).toEqual([]);
    // Madura, mas a pessoa mexeu na roça agora há pouco: espera ela sair.
    now = ready + MIN;
    farms.mine('ana');
    store.putFarm('ana', store.getFarm('ana')!, 1, ready + MIN);
    expect(due()).toEqual([]);
    // Fora da roça há mais de 10 minutos, mas mexeu depois de amadurecer: já viu, não avisa.
    now = ready + MIN + FARM_NOTICE.awayMs;
    expect(due()).toEqual([]);
  });

  it('avisa uma vez o que amadureceu depois que a pessoa saiu, sem repetir depois do intervalo', () => {
    farms.act('ana', { type: 'plant', plot: 0, crop: 'coentro' });
    farms.act('ana', { type: 'plant', plot: 1, crop: 'feijao' });
    const last = new Map<string, number>();
    const due = () => farms.dueNotices(['ana'], (id) => last.get(id) ?? null);
    now = T0 + FARM_NOTICE.awayMs + MIN;
    expect(due()).toEqual([{ accountId: 'ana', body: 'Sua roça espera: 2 canteiros para colher.' }]);
    last.set('ana', now);
    // Dentro do intervalo, nada; depois dele, também nada, porque nada novo amadureceu.
    now += MIN;
    expect(due()).toEqual([]);
    now = last.get('ana')! + FARM_NOTICE.gapMs;
    expect(due()).toEqual([]);
  });
});

describe('presentes entre vizinhos no servidor', () => {
  const giveBarn = (id: string, barn: FarmState['barn']) => store.putFarm(id, JSON.stringify({ ...farmOf(id), barn }), 1, now);

  it('só para vizinho fixo; a visita mostra se já mandou', () => {
    farms.mine('ana');
    farms.mine('bia');
    giveBarn('ana', { milho: 10 });
    expect(() => farms.sendGift('ana', 'bia', 'milho')).toThrow('vizinho fixo');
    farms.acceptInvite('bia', 'ana');
    expect(farms.visit('ana', 'bia')).toMatchObject({ friend: true, giftSent: false });
    const v = farms.sendGift('ana', 'bia', 'milho');
    expect(v).toMatchObject({ friend: true, giftSent: true });
    expect(v.me.barn.milho).toBe(7);
    expect(() => farms.sendGift('ana', 'bia', 'milho')).toThrow('já mandou');
    expect(() => farms.sendGift('ana', 'bia', 'ouro')).toThrow('desconhecida');
    expect(farms.mine('bia').inbox).toEqual([{ fromName: 'Ana', crop: 'milho', amount: 3 }]);
    const opened = farms.act('bia', { type: 'openGifts' });
    expect(opened.barn.milho).toBe(3);
    expect(opened.inbox).toEqual([]);
  });

  it('recusa sem colheita no celeiro e não grava nada', () => {
    farms.mine('ana');
    farms.acceptInvite('bia', 'ana');
    const before = [store.getFarm('ana'), store.getFarm('bia')];
    expect(() => farms.sendGift('ana', 'bia', 'milho')).toThrow('Precisa de 3');
    expect([store.getFarm('ana'), store.getFarm('bia')]).toEqual(before);
  });

  it('passa pela rota', async () => {
    farms.mine('ana');
    farms.acceptInvite('bia', 'ana');
    giveBarn('ana', { feijao: 4 });
    const req = (method: string, path: string, body: Record<string, unknown> = {}): RouteRequest => ({ method, path, body: async () => body, accountId: () => 'ana' });
    expect(await sertaoRoutes(farms)(req('POST', '/api/sertao/vizinhos/bia/presente', { crop: 'feijao' }))).toMatchObject({ giftSent: true });
    await expect(sertaoRoutes(farms)(req('POST', '/api/sertao/vizinhos/bia/presente', { crop: 'feijao' }))).rejects.toMatchObject({ status: 400 });
    expect(parseAction({ type: 'openGifts' })).toEqual({ type: 'openGifts' });
  });

  describe('ranking da semana', () => {
    it('mostra você e os vizinhos fixos, mais pontos primeiro, e estranho fica de fora', async () => {
      account('caio', 'Caio');
      farms.mine('ana'); farms.mine('bia'); farms.mine('caio');
      farms.acceptInvite('ana', 'bia');
      plantWith('bia', 0);
      now = farmOf('bia').plots[0]!.readyAt;
      farms.act('bia', { type: 'harvest', plot: 0 });
      plantWith('caio', 0);
      now = farmOf('caio').plots[0]!.readyAt;
      farms.act('caio', { type: 'harvest', plot: 0 });
      const rank = farms.ranking('ana');
      expect(rank.map((r) => [r.nickname, r.points, r.me])).toEqual([['Bia', 1, false], ['Ana', 0, true]]);
      expect(await sertaoRoutes(farms)({ method: 'GET', path: '/api/sertao/ranking', accountId: () => 'bia', body: async () => ({}) } as unknown as RouteRequest)).toMatchObject({ ranking: [{ nickname: 'Bia', me: true }, { nickname: 'Ana' }] });
      // Semana nova: todo mundo volta a zero.
      now += 8 * 24 * 60 * 60_000;
      expect(farms.ranking('ana').every((r) => r.points === 0)).toBe(true);
    });

    it('as ações novas passam pelo conferidor de formato', () => {
      expect(parseAction({ type: 'buyDecor', decor: 'banco', pay: 'gems' })).toEqual({ type: 'buyDecor', decor: 'banco', pay: 'gems' });
      expect(parseAction({ type: 'placeDecor', decor: 'banco', spot: null })).toEqual({ type: 'placeDecor', decor: 'banco', spot: null });
      expect(parseAction({ type: 'festaDeliver' })).toEqual({ type: 'festaDeliver' });
      expect(() => parseAction({ type: 'buyDecor', decor: 'trator' })).toThrow();
    });
  });
});
