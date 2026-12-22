/**
 * Rotas do Sertão Fértil em /api/sertao. Tudo pede conta: a roça é de quem entrou.
 *
 * - GET  /api/sertao/roca                    a sua roça
 * - POST /api/sertao/roca                    uma ação na sua roça
 * - GET  /api/sertao/vizinhos                roças da vizinhança
 * - GET  /api/sertao/ranking                 ranking da semana entre você e os vizinhos fixos
 * - GET  /api/sertao/vizinhos/:id            visitar um vizinho
 * - POST /api/sertao/vizinhos/:id/ajudar     cuidar de um problema na roça dele
 * - POST /api/sertao/vizinhos/:id/beliscar   levar uma unidade de um canteiro maduro
 * - POST /api/sertao/vizinhos/:id/desfazer   tirar da vizinhança fixa
 * - POST /api/sertao/vizinhos/:id/presente   mandar presente a um vizinho fixo ({ crop })
 * - POST /api/sertao/convite                 aceitar o convite de um amigo ({ de: conta de quem convidou })
 * - POST /api/sertao/cambio                  câmbio do armazém entre tostões e fichas (fechado por enquanto)
 * - GET  /api/sertao/joias                   a loja de joias (modo, pacotes, compras que restam hoje)
 * - POST /api/sertao/joias                   comprar um pacote de joias (hoje, compra simulada)
 */
import { FarmError } from '../src/games/sertao/engine';
import { parseAction, type FarmService } from '../src/games/sertao/service';
import { HttpError, type ApiRoutes } from './api';

const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : -1);

export function sertaoRoutes(farms: FarmService): ApiRoutes {
  return async ({ method, path, accountId, body }) => {
    if (!path.startsWith('/api/sertao/')) return undefined;
    try {
      if (path === '/api/sertao/roca') {
        if (method === 'GET') return farms.mine(accountId());
        if (method === 'POST') {
          const me = accountId();
          return farms.act(me, parseAction(await body()));
        }
      }
      if (method === 'POST' && path === '/api/sertao/cambio') {
        const me = accountId();
        const req = await body();
        return farms.exchange(me, req.direction, req.amount);
      }
      if (path === '/api/sertao/joias') {
        if (method === 'GET') return farms.gemStore(accountId());
        if (method === 'POST') {
          const me = accountId();
          return farms.buyGems(me, (await body()).pack);
        }
      }
      if (method === 'POST' && path === '/api/sertao/convite') {
        const me = accountId();
        return farms.acceptInvite(me, (await body()).de);
      }
      if (method === 'GET' && path === '/api/sertao/ranking') return { ranking: farms.ranking(accountId()) };
      if (method === 'GET' && path === '/api/sertao/vizinhos') return { neighbors: farms.neighbors(accountId()) };
      const visit = /^\/api\/sertao\/vizinhos\/([\w-]{1,64})(?:\/(ajudar|beliscar|desfazer|presente))?$/.exec(path);
      if (visit) {
        const [, neighborId, verb] = visit as unknown as [string, string, string | undefined];
        if (method === 'GET' && !verb) return farms.visit(accountId(), neighborId);
        if (method === 'POST' && verb) {
          const me = accountId();
          const req = await body();
          if (verb === 'desfazer') return { neighbors: farms.unfriend(me, neighborId) };
          if (verb === 'presente') return farms.sendGift(me, neighborId, req.crop);
          return verb === 'ajudar' ? farms.help(me, neighborId, int(req.plot), req.problem) : farms.pinch(me, neighborId, int(req.plot));
        }
      }
      return undefined;
    } catch (err) {
      if (err instanceof FarmError) throw new HttpError(400, err.message);
      throw err;
    }
  };
}
