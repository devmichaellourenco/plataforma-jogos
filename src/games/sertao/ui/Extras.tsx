/**
 * Painéis das novidades da roça: o ranking da semana (em Vizinhos), a festa do calendário (em Dia)
 * e os enfeites (em Fazenda). Só mostram a visão e enviam ações; quem confere tudo é o servidor.
 */
import { useEffect, useState } from 'react';
import { PlayerAvatar } from '../../../platform/ui/Avatar';
import { CROP, DECOR, DECOR_IDS, FESTAS, WEEK_POINTS, gemsFor, type DecorId, type FarmAction, type FarmView } from '../engine';
import { farmApi } from '../client';
import type { RankRow } from '../service';
import { CoinIcon, CropIcon } from './art';
import { DecorArt } from './DecorArt';
import { GemIcon } from './Gems';

/** Ranking da semana entre você e os vizinhos fixos. `refresh` muda quando a lista de vizinhos muda. */
export function Ranking({ refresh }: { refresh: unknown }) {
  const [rows, setRows] = useState<RankRow[] | null>(null);
  useEffect(() => {
    let alive = true;
    farmApi.ranking().then((r) => { if (alive) setRows(r); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [refresh]);
  if (!rows) return null;
  return (
    <div className="ranking">
      <h3>Ranking da semana</h3>
      <p className="sertao-note">Cada canteiro colhido vale {WEEK_POINTS.harvest} ponto e cada ajuda na roça de um vizinho vale {WEEK_POINTS.help}. Zera toda segunda-feira.</p>
      {rows.length < 2 ? <p className="sertao-note">Chame um amigo para ter com quem disputar.</p> : (
        <ol>
          {rows.map((r, i) => (
            <li key={r.accountId} className={r.me ? 'me' : ''}>
              <span className="pos">{i + 1}º</span>
              <PlayerAvatar id={r.avatar} size={34} />
              <span className="who"><b>{r.me ? `${r.nickname} (você)` : r.nickname}</b><small>nível {r.level}</small></span>
              <span className="pts">{r.points} {r.points === 1 ? 'ponto' : 'pontos'}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Cartão da festa de agora: as três entregas, o que falta e o enfeite de prêmio. */
export function FestaCard({ view, now, onAct }: { view: FarmView; now: number; onAct: (action: FarmAction, from: HTMLElement) => void }) {
  const on = view.festa;
  const festa = on && FESTAS.find((f) => f.id === on.id);
  if (!on || !festa) return null;
  const days = Math.max(1, Math.ceil((on.endsAt - now) / (24 * 60 * 60_000)));
  const ask = festa.steps[on.step];
  const have = ask ? view.barn[ask.crop] ?? 0 : 0;
  return (
    <section className="festa" aria-label={festa.name}>
      <div className="festa-head">
        <svg viewBox="-34 -104 68 110" width="50" height="80" aria-hidden="true"><DecorArt id={festa.prize} /></svg>
        <div>
          <h3>{festa.name}</h3>
          <small>{festa.about} {days === 1 ? 'Acaba hoje.' : `Faltam ${days} dias.`}</small>
        </div>
      </div>
      <ol className="festa-steps">
        {festa.steps.map((s, i) => (
          <li key={i} className={i < on.step ? 'done' : i === on.step ? 'now' : ''}>
            <CropIcon crop={s.crop} size={26} />
            <span><b>{s.amount} de {CROP[s.crop].name}</b><small><CoinIcon size={12} /> {s.coins} · {s.xp} XP{i === festa.steps.length - 1 && ` · ${DECOR[festa.prize].name}`}</small></span>
            <em>{i < on.step ? 'Entregue' : i === on.step ? `${Math.min(have, s.amount)}/${s.amount}` : ''}</em>
          </li>
        ))}
      </ol>
      {ask ? (
        <button type="button" className="primary" disabled={have < ask.amount} onClick={(e) => onAct({ type: 'festaDeliver' }, e.currentTarget)}>
          {have < ask.amount ? `Faltam ${ask.amount - have} de ${CROP[ask.crop].name} no celeiro` : `Entregar ${ask.amount} de ${CROP[ask.crop].name}`}
        </button>
      ) : <p className="sertao-note">Festa completa. O enfeite está guardado em Fazenda, em Enfeites.</p>}
    </section>
  );
}

/** Enfeites: comprar, pôr na roça (a página mostra os lugares) e guardar. */
export function DecorShop({ view, onBuy, onShop, onPlace }: { view: FarmView; onBuy: (action: FarmAction) => void; onShop: () => void; onPlace: (decor: DecorId) => void }) {
  return (
    <section className="decor-shop" aria-label="Enfeites">
      <h3>Enfeites</h3>
      <p className="sertao-note">Enfeite é só para deixar a roça do seu jeito: não muda colheita, tempo nem preço. Você escolhe o lugar de cada um.</p>
      <ul>
        {DECOR_IDS.map((id) => {
          const d = DECOR[id];
          const owned = view.decor.owned.includes(id);
          const placed = view.decor.placed.includes(id);
          const why = d.price === null ? null : view.level < d.level ? `Nível ${d.level}` : view.coins < d.price ? `Faltam ${(d.price - view.coins).toLocaleString('pt-BR')}` : null;
          return (
            <li key={id} className={owned ? 'owned' : ''}>
              <svg viewBox="-44 -104 88 114" width="54" height="70" aria-hidden="true"><DecorArt id={id} /></svg>
              <span><b>{d.name}</b><small>{d.about}</small></span>
              <span className="acts">
                {owned ? (
                  <>
                    <button type="button" className="primary" onClick={() => onPlace(id)}>{placed ? 'Mudar de lugar' : 'Pôr na roça'}</button>
                    {placed && <button type="button" onClick={() => onBuy({ type: 'placeDecor', decor: id, spot: null })}>Guardar</button>}
                  </>
                ) : d.price === null ? <em>Prêmio de festa</em> : (
                  <>
                    <button type="button" className="primary" disabled={!!why} onClick={() => onBuy({ type: 'buyDecor', decor: id })}>
                      <CoinIcon size={15} /> {d.price.toLocaleString('pt-BR')}{why && <small> · {why}</small>}
                    </button>
                    <button type="button" className="gem-btn" disabled={view.level < d.level} title="Pagar com joias"
                      onClick={() => (view.gems < gemsFor(d.price!) ? onShop() : onBuy({ type: 'buyDecor', decor: id, pay: 'gems' }))}>
                      <GemIcon size={14} /> {gemsFor(d.price)}
                    </button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
