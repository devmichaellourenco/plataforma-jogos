import { ChipPile } from './BarScene';
import { DrawnCard } from './PlayingCard';

/** Três cartas em leque, e fichas se for o caso: o desenho do jogo no cartão da página inicial. */
export function CardFan({ cards, chips = false, label }: { cards: { rank: string; suit: number }[]; chips?: boolean; label: string }) {
  return (
    <svg className="card-fan" viewBox="0 0 220 120" role="img" aria-label={label}>
      {chips && <><ChipPile x={34} y={100} color="#f2a900" n={4} /><ChipPile x={188} y={104} color="#1f7fc4" n={3} /></>}
      {cards.slice(0, 3).map((c, i) => (
        <DrawnCard key={i} rank={c.rank} suit={c.suit} x={70 + i * 40} y={[66, 58, 66][i]!} rotate={[-14, 0, 14][i]!} scale={1.25} />
      ))}
    </svg>
  );
}
