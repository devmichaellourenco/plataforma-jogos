import { useEffect, useState } from 'react';
import type { Replay } from '../accounts/client';
import { stakeFor } from '../match/match';
import { useAccount } from './account-context';
import type { AnyGameKit } from './game-ui';
import { play } from './sound';

/**
 * Rever a partida: a mesa do jogo mostra, passo a passo, o que o seu assento viu.
 * Só leitura: nenhuma ação sai daqui.
 */
export function ReplayView({ kits, matchId, onClose }: {
  /** Os jogos do site: a partida é mostrada pela mesa do jogo dela. */
  kits: AnyGameKit[];
  matchId: string;
  onClose: () => void;
}) {
  const { api } = useAccount();
  const [replay, setReplay] = useState<Replay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = replay?.steps.length ?? 0;
  /** Assistindo e ainda não chegou ao fim. */
  const running = playing && step < total - 1;

  useEffect(() => {
    api.replay(matchId).then(setReplay).catch((err) => setError(err instanceof Error ? err.message : 'Não deu para abrir a partida.'));
  }, [api, matchId]);

  // "Assistir": avança um passo por segundo até o fim.
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setStep((s) => Math.min(total - 1, s + 1)), 1000);
    return () => clearTimeout(timer);
  }, [running, step, total]);

  // Setas do teclado andam um passo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep((s) => Math.min(total - 1, s + 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  if (error || !replay) {
    return (
      <main className="online-wait">
        <section className="ticket waiting-room">
          <h2>Rever a partida</h2>
          <p className="mode-note">{error ?? 'Carregando a partida...'}</p>
          <button type="button" className="primary big" onClick={onClose}>Voltar ao salão</button>
        </section>
      </main>
    );
  }

  const go = (next: number) => {
    play('tap');
    setPlaying(false);
    setStep(Math.max(0, Math.min(total - 1, next)));
  };
  const kit = kits.find((k) => k.module.id === replay.gameId);
  if (!kit) {
    return (
      <main className="online-wait">
        <section className="ticket waiting-room">
          <h2>Rever a partida</h2>
          <p className="mode-note">Este jogo não está mais no site.</p>
          <button type="button" className="primary big" onClick={onClose}>Voltar ao salão</button>
        </section>
      </main>
    );
  }
  const { ui } = kit;

  return (
    <div className="replay">
      <div className="replay-bar" role="toolbar" aria-label="Rever a partida">
        <b>Revendo</b>
        <button type="button" onClick={() => go(0)} aria-label="Começo" disabled={step === 0}>|&lsaquo;</button>
        <button type="button" onClick={() => go(step - 1)} aria-label="Passo anterior" disabled={step === 0}>&lsaquo;</button>
        <input type="range" min={0} max={total - 1} value={step} aria-label="Passo da partida"
          onChange={(e) => { setPlaying(false); setStep(Number(e.target.value)); }} />
        <button type="button" onClick={() => go(step + 1)} aria-label="Próximo passo" disabled={step >= total - 1}>&rsaquo;</button>
        <button type="button" onClick={() => { play('tap'); if (step >= total - 1) setStep(0); setPlaying(!running); }}>
          {running ? 'Pausar' : 'Assistir'}
        </button>
        <span className="replay-count" data-testid="replay-step">{step + 1}/{total}</span>
        <button type="button" className="link" onClick={onClose}>Fechar</button>
      </div>
      <ui.Table
        view={replay.steps[step]!}
        stake={replay.mode === 'ranked' && replay.roomId ? stakeFor(replay.roomId, replay.seats.length) : null}
        prizeCredited={replay.mode === 'ranked'}
        deadlineAt={null}
        onAct={() => 'Você está revendo a partida: nada é jogado.'}
        onLeave={onClose}
      />
    </div>
  );
}
