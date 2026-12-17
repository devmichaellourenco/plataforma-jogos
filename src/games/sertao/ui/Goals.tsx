/**
 * Metas e medalhas: cada meta tem bronze, prata e ouro. A tela mostra a conta e o botão de pegar;
 * quem confere se chegou é o servidor.
 */
import { GOALS, MEDALS, type FarmAction, type FarmView, type GoalId } from '../engine';
import { CoinIcon } from './art';
import { toolImage } from './tools';

const MEDAL_COLOR = ['#c98a4b', '#c9d1d6', '#ffcf3a'];

/** Uma medalha: cheia quando já pega, só o contorno quando ainda falta. */
export function Medal({ tier, on, size = 22, title }: { tier: number; on: boolean; size?: number; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className="medal" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g stroke="#3a120d" strokeWidth="2" strokeLinejoin="round">
        <path d="M10 2 L16 12 L22 2" fill={on ? '#d5321f' : 'none'} opacity={on ? 1 : 0.35} />
        <circle cx="16" cy="20" r="10" fill={on ? MEDAL_COLOR[tier] : '#fff'} opacity={on ? 1 : 0.45} />
        {on && <path d="M16 14 L17.8 18 L22 18.4 L18.8 21 L19.8 25 L16 22.8 L12.2 25 L13.2 21 L10 18.4 L14.2 18 Z" fill="#fff8" strokeWidth="1" />}
      </g>
    </svg>
  );
}

/** As medalhas de uma roça em fila (para a visita): só as metas que já têm alguma. */
export function MedalRow({ medals }: { medals: Partial<Record<GoalId, number>> }) {
  const got = GOALS.filter((g) => (medals[g.id] ?? 0) > 0);
  if (got.length === 0) return null;
  return (
    <span className="medal-row" aria-label="Medalhas">
      {got.map((g) => {
        const tier = medals[g.id]! - 1;
        return <Medal key={g.id} tier={tier} on size={20} title={`${g.name}: ${MEDALS[tier]!.name.toLowerCase()}`} />;
      })}
    </span>
  );
}

export function Goals({ view, onAct }: { view: FarmView; onAct: (action: FarmAction, from: HTMLElement) => void }) {
  return (
    <div className="goals">
      <p className="sertao-note">Cada meta tem três medalhas. Ao chegar no número, pegue a medalha: ela dá tostões e adubo, e os vizinhos veem na visita.</p>
      <ul>
        {GOALS.map((g) => {
          const v = view.goals.find((x) => x.id === g.id)!;
          const target = v.target;
          const from = v.medals === 0 ? 0 : g.steps[v.medals - 1]!;
          const pct = target === null ? 100 : Math.min(100, ((v.count - from) / (target - from)) * 100);
          const medal = MEDALS[v.medals];
          return (
            <li key={g.id} className={v.claimable ? 'ready' : ''}>
              <span className="medals">{MEDALS.map((m, i) => <Medal key={m.name} tier={i} on={i < v.medals} title={i < v.medals ? m.name : undefined} />)}</span>
              <span className="goal-text">
                <b>{g.name}</b>
                <small>{target === null ? `Todas as medalhas: ${v.count.toLocaleString('pt-BR')} ${g.about}.` : `${Math.min(v.count, target).toLocaleString('pt-BR')} de ${target.toLocaleString('pt-BR')} ${g.about}`}</small>
                <span className="goal-bar"><span style={{ width: `${pct}%` }} /></span>
              </span>
              {medal && (
                <button type="button" className={v.claimable ? 'primary' : ''} disabled={!v.claimable} onClick={(e) => onAct({ type: 'claim', goal: g.id }, e.currentTarget)}
                  title={`Medalha de ${medal.name.toLowerCase()}`}>
                  {v.claimable ? 'Pegar' : medal.name}: <CoinIcon size={14} /> {medal.coins} + <img src={toolImage('adubo')} alt="adubo" width="16" height="16" /> {medal.adubo}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
