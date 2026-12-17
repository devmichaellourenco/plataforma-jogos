import { beforeEach, describe, expect, it } from 'vitest';
import { CROP, START_COINS, type FarmState } from '../../src/games/sertao/engine';
import { FarmService, parseAction } from '../../src/games/sertao/service';
import { HttpError, type RouteRequest } from '../../server/api';
import { sertaoRoutes } from '../../server/sertao';
import { SqliteStore } from '../../server/store';

const T0 = Date.parse('2026-12-17T12:00:00Z');
let now = T0;
let store: SqliteStore;
let farms: FarmService;
let seeds = 0;

function account(id: string, nickname: string) {
  store.createAccount({ id, email: `${id}@exemplo.com`, nickname, avatar: '', createdAt: new Date(T0).toISOString() });
}

const farmOf = (id: string) => JSON.parse(store.getFarm(id)!) as FarmState;

beforeEach(() => {
  now = T0;
  store = new SqliteStore(':memory:');
  farms = new FarmService({ store, now: () => now, randomSeed: () => `s${seeds++}`, nickname: (id) => store.findAccount(id)?.nickname ?? null });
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
    expect(farms.neighbors('bia')).toEqual([{ accountId: 'ana', nickname: 'Ana', level: 1, chores: 0, ripe: 0 }]);
    now = p.problems[0]!.at;
    expect(farms.neighbors('bia')[0]!.chores).toBe(1);
    const visit = farms.visit('bia', 'ana');
    expect(visit.nickname).toBe('Ana');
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
    });

    it('sem conta é 401 e recusa do jogo é 400', async () => {
      await expect(routes()(req('GET', '/api/sertao/roca', {}, null))).rejects.toMatchObject({ status: 401 });
      await expect(routes()(req('POST', '/api/sertao/roca', { type: 'harvest', plot: 0 }))).rejects.toMatchObject({ status: 400, message: 'O canteiro está vazio.' });
      await expect(routes()(req('POST', '/api/sertao/vizinhos/bia/beliscar', { plot: 0 }))).rejects.toMatchObject({ status: 400 });
    });
  });
});
