/** Conversa da tela do Sertão Fértil com o servidor (/api/sertao). O cookie da sessão vai junto. */
import { apiBase } from '../../platform/accounts/client';
import type { CropId, ExchangeDirection, FarmAction, FarmView, ProblemKind } from './engine';
import type { InviteResult, Neighbor, RankRow, Visit } from './service';

export class FarmApiError extends Error {}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/sertao${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new FarmApiError('Sem conexão com o servidor.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new FarmApiError(data.error ?? 'Erro no servidor.');
  return data as T;
}

export const farmApi = {
  mine: () => call<FarmView>('GET', '/roca'),
  act: (action: FarmAction) => call<FarmView>('POST', '/roca', action),
  neighbors: async () => (await call<{ neighbors: Neighbor[] }>('GET', '/vizinhos')).neighbors,
  ranking: async () => (await call<{ ranking: RankRow[] }>('GET', '/ranking')).ranking,
  visit: (id: string) => call<Visit>('GET', `/vizinhos/${encodeURIComponent(id)}`),
  help: (id: string, plot: number, problem: ProblemKind) => call<Visit & { rewarded: boolean }>('POST', `/vizinhos/${encodeURIComponent(id)}/ajudar`, { plot, problem }),
  exchange: (direction: ExchangeDirection, amount: number) => call<{ farm: FarmView; chips: number }>('POST', '/cambio', { direction, amount }),
  gemStore: () => call<{ mode: 'mock' | 'off'; packs: readonly { id: string; name: string; gems: number; price: string }[]; left: number }>('GET', '/joias'),
  buyGems: (pack: string) => call<FarmView>('POST', '/joias', { pack }),
  pinch: (id: string, plot: number) => call<Visit>('POST', `/vizinhos/${encodeURIComponent(id)}/beliscar`, { plot }),
  sendGift: (id: string, crop: CropId) => call<Visit>('POST', `/vizinhos/${encodeURIComponent(id)}/presente`, { crop }),
  acceptInvite: (from: string) => call<InviteResult>('POST', '/convite', { de: from }),
  unfriend: async (id: string) => (await call<{ neighbors: Neighbor[] }>('POST', `/vizinhos/${encodeURIComponent(id)}/desfazer`)).neighbors,
};
