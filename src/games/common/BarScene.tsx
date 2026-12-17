import { Bust } from './Face';
import { DrawnCard } from './PlayingCard';

const FLAGS = ['#d5321f', '#0d8a80', '#fff6e0', '#1f7fc4'];

export function ChipPile({ x, y, color, n }: { x: number; y: number; color: string; n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${x} ${y - i * 7})`}>
          <path d="M-19 0v7a19 8 0 0 0 38 0v-7z" fill="#3a120d" />
          <ellipse rx="19" ry="8" fill={color} stroke="#3a120d" strokeWidth="2" />
          <ellipse rx="11" ry="4.400" fill="none" stroke="#fff6e0" strokeWidth="2.500" strokeDasharray="6 4" />
        </g>
      ))}
    </>
  );
}

const TRUCO_CARDS = [{ rank: '4', suit: 3 }, { rank: '7', suit: 2 }, { rank: 'A', suit: 1 }];

/** A turma em volta da mesa de bar: ilustração do salão. `cards`: as três cartas no meio da mesa. */
export function BarScene({ cards = TRUCO_CARDS }: { cards?: { rank: string; suit: number }[] }) {
  return (
    <svg className="bar-scene" viewBox="0 0 700 440" role="img" aria-label="Quatro amigos em volta de uma mesa de bar, com cartas e fichas">
      <path d="M0 34Q350 96 700 34" fill="none" stroke="#3a120d" strokeWidth="3" />
      {Array.from({ length: 13 }, (_, i) => {
        const x = 28 + i * 53.5;
        const t = x / 700;
        const y = 34 + 124 * t * (1 - t);
        return <path key={i} d={`M${x - 15} ${y}h30l-15 30z`} fill={FLAGS[i % 4]} stroke="#3a120d" strokeWidth="2" strokeLinejoin="round" />;
      })}
      <g transform="translate(18 118) scale(3)"><Bust id="tonho" /></g>
      <g transform="translate(490 118) scale(3)"><Bust id="lurdes" /></g>
      <g transform="translate(176 86) scale(2.900)"><Bust id="neide" /></g>
      <g transform="translate(334 92) scale(2.900)"><Bust id="dede" /></g>
      <g fill="#a32012" stroke="#3a120d" strokeWidth="4">
        <path d="M60 340v100h24v-90zM640 340v100h-24v-90z" />
        <path d="M22 318v22q0 24 60 30 268 24 536 0 60-6 60-30v-22z" />
        <ellipse cx="350" cy="316" rx="328" ry="54" fill="#d5321f" />
      </g>
      <ellipse cx="350" cy="313" rx="296" ry="42" fill="#e5493a" />
      <g transform="translate(0 296) scale(1 .620)">
        {cards.slice(0, 3).map((c, i) => (
          <DrawnCard key={i} rank={c.rank} suit={c.suit} x={272 + i * 60} y={[20, 10, 24][i]!} rotate={[-16, 3, 18][i]!} scale={1.15} />
        ))}
      </g>
      <ChipPile x={500} y={322} color="#f2a900" n={4} /><ChipPile x={546} y={332} color="#1f7fc4" n={2} /><ChipPile x={180} y={330} color="#fff6e0" n={3} />
    </svg>
  );
}
