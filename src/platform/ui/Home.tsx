import type { ComponentType } from 'react';
import { playersText } from '../core/game';
import { WeekStrip } from './Progress';
import { useAccount } from './account-context';
import type { AnyGameKit, PageKit } from './game-ui';
import { play } from './sound';
import { LegalLinks } from './Legal';

/** Página inicial: a entrada do bar, com um cartão para cada jogo. Cada cartão leva à página do jogo. */
export function Home({ kits, pages = [], Art, onGame }: {
  kits: AnyGameKit[];
  pages?: PageKit[];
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
        {[
          ...kits.map(({ module: game, ui }) => ({ id: game.id, title: game.title, Cover: ui.Cover, tagline: ui.tagline, accent: ui.accent,
            note: `${playersText(game)} jogadores · contra robô, com amigos ou valendo fichas` })),
          ...pages,
        ].map(({ id, title, Cover, tagline, accent, note }) => (
          <a key={id} className="game-card" href={`?jogo=${id}`} style={accent ? { '--accent': accent } as React.CSSProperties : undefined}
            onClick={(e) => { e.preventDefault(); play('tap'); onGame(id); }}>
            <span className="game-cover">{Cover && <Cover />}</span>
            <span className="game-info">
              <h2>{title}</h2>
              {tagline && <p>{tagline}</p>}
              {note && <small>{note}</small>}
            </span>
            <span className="game-go" aria-hidden="true">Jogar</span>
          </a>
        ))}
      </section>
      <div className="floor" aria-hidden="true" />
      {me && <WeekStrip />}
      <footer>Para maiores de 18 anos. As fichas são virtuais: não se compram, não se vendem e não viram dinheiro nem prêmio. <LegalLinks /></footer>
    </main>
  );
}
