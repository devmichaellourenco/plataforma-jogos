import type { ComponentType } from 'react';
import { playersText } from '../core/game';
import { WeekStrip } from './Progress';
import { useAccount } from './account-context';
import type { AnyGameKit } from './game-ui';
import { play } from './sound';

/** Página inicial: a entrada do bar, com um cartão para cada jogo. Cada cartão leva à página do jogo. */
export function Home({ kits, Art, onGame }: {
  kits: AnyGameKit[];
  /** Ilustração da entrada. */
  Art?: ComponentType;
  onGame: (gameId: string) => void;
}) {
  const { me } = useAccount();
  return (
    <main className="lobby home">
      <div className="home-hero">
        <div className="welcome">
          <h1>Puxa a cadeira que a mesa é sua</h1>
          <p>Jogos de mesa do bar direto no navegador: contra a turma da casa, com os amigos por convite ou valendo fichas virtuais. Escolha a mesa.</p>
        </div>
        {Art && <div className="scene"><Art /></div>}
      </div>
      <section className="game-cards" aria-label="Jogos">
        {kits.map(({ module: game, ui }) => (
          <a key={game.id} className="game-card" href={`?jogo=${game.id}`} style={ui.accent ? { '--accent': ui.accent } as React.CSSProperties : undefined}
            onClick={(e) => { e.preventDefault(); play('tap'); onGame(game.id); }}>
            <span className="game-cover">{ui.Cover && <ui.Cover />}</span>
            <span className="game-info">
              <h2>{game.title}</h2>
              {ui.tagline && <p>{ui.tagline}</p>}
              <small>{playersText(game)} jogadores · contra robô, com amigos ou valendo fichas</small>
            </span>
            <span className="game-go" aria-hidden="true">Jogar</span>
          </a>
        ))}
      </section>
      <div className="floor" aria-hidden="true" />
      {me && <WeekStrip />}
      <footer>Para maiores de 18 anos. As fichas são virtuais: não se compram, não se vendem e não viram dinheiro nem prêmio. <a href="?privacidade">Privacidade</a></footer>
    </main>
  );
}
