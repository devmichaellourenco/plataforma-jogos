import { useCallback, useEffect, useMemo } from 'react';
import type { GameAction } from '../core/game';
import { HUMAN_ID, nextBot, playHuman, stepBot, type Match } from '../match/match';
import type { GameKit } from './game-ui';

/** Partida neste navegador, contra robôs: o jogo roda aqui e os robôs jogam no ritmo da mesa. */
export function LocalTable<S, A extends GameAction, V>({ kit, match, onChange, onLeave, onRematch }: {
  kit: GameKit<S, A, V>;
  match: Match<S>;
  onChange: (m: Match<S>) => void;
  onLeave: () => void;
  onRematch: () => void;
}) {
  const { module: game, ui } = kit;
  const view = useMemo(() => game.view(match.state, HUMAN_ID), [game, match.state]);

  // Um robô de cada vez, depois de a tela mostrar o que acabou de acontecer.
  useEffect(() => {
    if (!game.botPaceMs || !nextBot(game, match)) return;
    const timer = setTimeout(() => onChange(stepBot(game, match)), game.botPaceMs + game.pauseAfter(match.previous, match.state));
    return () => clearTimeout(timer);
  }, [game, match, onChange]);

  const onAct = useCallback(
    (action: A) => {
      const { match: next, error } = playHuman(game, match, action);
      if (!error) onChange(next);
      return error;
    },
    [game, match, onChange],
  );

  return <ui.Table key={match.seed} view={view} stake={null} prizeCredited={false} onAct={onAct} onLeave={onLeave} onRematch={onRematch} />;
}
