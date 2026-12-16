import { useEffect, useState, type CSSProperties } from 'react';
import type { Ranking, WeekChallenges } from '../accounts/client';
import { useAccount } from './account-context';
import { BadgeRow, PlayerAvatar } from './Avatar';
import { ChipIcon } from './Pieces';
import { play } from './sound';
import { useWallet } from './wallet-context';

const DAY = 24 * 60 * 60_000;

/** "faltam 16 dias", "termina amanhã", "termina hoje". */
function timeLeft(endsAt: number, now: number): string {
  const days = Math.floor((endsAt - now) / DAY);
  return days > 1 ? `faltam ${days} dias` : days === 1 ? 'termina amanhã' : 'termina hoje';
}

const message = (err: unknown) => (err instanceof Error ? err.message : 'Algo deu errado. Tente de novo.');

/**
 * Faixa do salão para quem tem conta: pontos de habilidade e desafios da semana.
 */
export function WeekStrip() {
  const { api, me, refresh: refreshAccount } = useAccount();
  const { refresh: refreshWallet } = useWallet();
  const [week, setWeek] = useState<WeekChallenges | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const played = me?.stats.played ?? 0;

  // Relê quando o número de partidas muda (voltou de uma mesa).
  useEffect(() => {
    let alive = true;
    api.challenges().then((w) => alive && setWeek(w)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api, played]);

  if (!me) return null;
  const { rating } = me;

  async function claim(id: string) {
    setBusy(id);
    setError(null);
    try {
      setWeek(await api.claimChallenge(id));
      play('chip');
      await Promise.all([refreshWallet(), refreshAccount()]);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="week-rail table-rim" aria-label="Ranking e desafios da semana">
      <div className="rail-felt">
        <div className="rail-score">
          <small>Temporada de {me.season.name.split(' ')[0]} · {timeLeft(me.season.endsAt, now)}</small>
          <b data-testid="rating">{rating.rating.toLocaleString('pt-BR')}</b>
          <span>{rating.position ? `pontos de habilidade · ${rating.position}º no ranking` : 'pontos de habilidade. Jogue uma mesa de fichas para entrar no ranking'}</span>
          <button type="button" className="link" onClick={() => { play('tap'); setRankingOpen(true); }}>Ver ranking</button>
        </div>
        <div className="rail-sep" aria-hidden="true" />
        <div className="challenges">
          <h3>Desafios da semana <small>viram segunda à meia-noite</small></h3>
          <ul>
            {(week?.challenges ?? []).map((c) => (
              <li key={c.id} className={c.claimed ? 'claimed' : c.done ? 'ready' : ''}>
                <span className="challenge-ring" style={{ '--p': (c.progress / c.goal) * 100 } as CSSProperties}
                  role="progressbar" aria-valuemin={0} aria-valuemax={c.goal} aria-valuenow={c.progress} aria-label={`${c.progress} de ${c.goal}`}>
                  <i>{c.progress}/{c.goal}</i>
                </span>
                <div className="challenge-text">
                  <span>{c.title}</span>
                  {c.claimed ? (
                    <small>Recebido</small>
                  ) : c.done ? (
                    <button type="button" className="primary" disabled={busy === c.id} onClick={() => claim(c.id)}>Receber +{c.reward}</button>
                  ) : (
                    <small><ChipIcon size={12} /> +{c.reward} fichas</small>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!week && <p className="rail-note">Carregando...</p>}
          {error && <p className="message">{error}</p>}
        </div>
      </div>
      {rankingOpen && <RankingModal onClose={() => setRankingOpen(false)} />}
    </section>
  );
}

/** Os 50 melhores das mesas de fichas e a sua posição. */
export function RankingModal({ onClose }: { onClose: () => void }) {
  const { api, me } = useAccount();
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.ranking().then(setRanking).catch((err) => setError(message(err)));
  }, [api]);
  const mine = me?.account.nickname;
  const [now] = useState(() => Date.now());
  const season = ranking?.season;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ranking-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal ranking-modal">
        <h2 id="ranking-title">Ranking{season && <small> · temporada de {season.name}</small>}</h2>
        <p className="profile-hint">Pontos de habilidade das mesas de fichas. Vencer quem está à frente vale mais.</p>
        {season && (
          <div className="season-card" data-testid="season">
            <b>{timeLeft(season.endsAt, now)}</b>
            <ol>
              {season.prizes.map((prize, i) => (
                <li key={i}><span>{i + 1}º</span> <ChipIcon size={14} /> {prize.toLocaleString('pt-BR')}</li>
              ))}
            </ol>
            <small>No fim do mês, os 3 primeiros com pelo menos {season.minGames} mesas na temporada recebem as fichas e a insígnia. Depois, os pontos de todos voltam metade do caminho até 1.000.</small>
          </div>
        )}
        {error && <p className="message">{error}</p>}
        {ranking && ranking.top.length === 0 && <p className="profile-hint">Ninguém jogou uma mesa de fichas nesta temporada. Seja a primeira pessoa do ranking.</p>}
        {ranking && ranking.top.length > 0 && (
          <ol className="ranking-list">
            {ranking.top.map((r, i) => (
              <li key={i} className={r.nickname === mine && ranking.mine?.position === i + 1 ? 'me' : ''}>
                <span className="pos">{i + 1}</span>
                <PlayerAvatar id={r.avatar} size={28} />
                <b>{r.nickname} <BadgeRow badges={r.badges} size={14} max={3} /></b>
                <small>{r.games} {r.games === 1 ? 'mesa' : 'mesas'}</small>
                <span className="pts">{r.rating.toLocaleString('pt-BR')}</span>
              </li>
            ))}
          </ol>
        )}
        {ranking?.mine?.position && ranking.mine.position > ranking.top.length && (
          <p className="profile-hint">Você está em {ranking.mine.position}º, com {ranking.mine.rating.toLocaleString('pt-BR')} pontos.</p>
        )}
        <button type="button" className="link" onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
}
