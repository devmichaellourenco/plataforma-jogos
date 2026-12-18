/**
 * Desenhos do Sertão Fértil, todos feitos aqui em SVG: o canteiro, cada planta madura,
 * as fases do crescimento, os problemas e a capa do jogo.
 */
import type { CropId, ProblemKind } from '../engine';

const OUT = '#3a120d';

/** Cor da folhagem de cada planta enquanto cresce. */
const LEAF: Record<CropId, string> = {
  coentro: '#4f9d2d', feijao: '#5a9a2a', milho: '#7cab2a', jerimum: '#4d8f3a', melancia: '#3f8a35',
  mandioca: '#5e8f2e', algodao: '#6c8f3a', pimenta: '#3f7f2a', caju: '#58852e', umbu: '#6b8a33',
};

/** Cor do botão ou flor que aparece na terceira fase, antes de madurar. */
const BUD: Record<CropId, string> = {
  coentro: '#f4f1e0', feijao: '#c9a2e8', milho: '#f3d36b', jerimum: '#ffb52e', melancia: '#ffe15a',
  mandioca: '#d6e86a', algodao: '#ffe58a', pimenta: '#ffffff', caju: '#ff8aa0', umbu: '#fff3c4',
};

/** Cada planta madura, desenhada em volta do centro (50, 52). */
export function Ripe({ crop }: { crop: CropId }) {
  switch (crop) {
    case 'coentro':
      return (
        <g stroke={OUT} strokeWidth="2.5">
          <path d="M50 78 L44 52 M50 78 L50 46 M50 78 L57 52" fill="none" />
          {[[40, 48], [50, 40], [60, 48], [45, 38], [56, 36], [36, 40], [64, 40]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="8" fill="#5fb336" />)}
        </g>
      );
    case 'feijao':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinecap="round">
          <path d="M50 80 C46 60 54 46 50 26" fill="none" />
          <ellipse cx="38" cy="38" rx="11" ry="7" fill="#5a9a2a" transform="rotate(-25 38 38)" />
          <ellipse cx="62" cy="34" rx="11" ry="7" fill="#5a9a2a" transform="rotate(25 62 34)" />
          <path d="M44 44 C34 56 34 66 30 76" fill="none" stroke="#9cc24a" strokeWidth="6" />
          <path d="M56 42 C64 54 66 66 72 74" fill="none" stroke="#9cc24a" strokeWidth="6" />
          <path d="M50 50 C48 62 46 70 44 80" fill="none" stroke="#b5d45f" strokeWidth="5" />
        </g>
      );
    case 'milho':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M50 22 C64 30 64 66 50 80 C36 66 36 30 50 22 Z" fill="#ffcf33" />
          <path d="M44 34 H56 M42 44 H58 M42 54 H58 M44 64 H56" stroke="#d99a12" strokeWidth="2" />
          <path d="M50 80 C34 72 28 52 32 36 C40 50 44 64 50 80 Z" fill="#7cab2a" />
          <path d="M50 80 C66 72 72 52 68 36 C60 50 56 64 50 80 Z" fill="#8fbf33" />
          <path d="M50 22 C48 16 44 14 40 14 M50 22 C52 15 56 13 60 14" fill="none" stroke="#b2702a" />
        </g>
      );
    case 'jerimum':
      return (
        <g stroke={OUT} strokeWidth="2.5">
          <path d="M50 38 C54 30 58 28 62 28" fill="none" stroke="#5c7a2a" strokeWidth="4" />
          <ellipse cx="50" cy="60" rx="30" ry="21" fill="#f08a24" />
          <ellipse cx="50" cy="60" rx="17" ry="21" fill="#f39a3a" />
          <ellipse cx="50" cy="60" rx="5" ry="21" fill="#f6ad52" />
        </g>
      );
    case 'melancia':
      return (
        <g stroke={OUT} strokeWidth="2.5">
          <ellipse cx="50" cy="60" rx="33" ry="22" fill="#2f7d32" />
          <path d="M24 52 C40 46 60 46 76 52 M20 62 C40 56 60 56 80 62 M26 72 C40 66 60 66 74 72" fill="none" stroke="#9ccc65" strokeWidth="3" />
          <path d="M70 42 C74 34 80 34 82 38" fill="none" stroke="#5c7a2a" strokeWidth="3" />
        </g>
      );
    case 'mandioca':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M50 52 C40 60 30 74 22 84 C34 78 44 68 52 58 Z" fill="#a8693a" />
          <path d="M50 52 C52 64 52 76 48 88 C58 78 60 66 56 54 Z" fill="#b97a45" />
          <path d="M50 52 C62 60 72 70 80 80 C70 76 60 68 54 58 Z" fill="#a8693a" />
          <path d="M50 54 V30" fill="none" stroke="#8c4a2a" strokeWidth="4" />
          {[-60, -25, 0, 25, 60].map((a) => <ellipse key={a} cx="50" cy="18" rx="4.5" ry="13" fill="#5e8f2e" transform={`rotate(${a} 50 30)`} />)}
        </g>
      );
    case 'algodao':
      return (
        <g stroke={OUT} strokeWidth="2.5">
          <path d="M50 82 V44 M50 60 L34 46 M50 56 L66 42" fill="none" stroke="#7a4a2a" strokeWidth="4" />
          {[[50, 36], [32, 40], [68, 36]].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <path d={`M${x! - 10} ${y! + 8} L${x} ${y! + 14} L${x! + 10} ${y! + 8}`} fill="#8a5a33" />
              <circle cx={x! - 5} cy={y} r="8" fill="#fff" /><circle cx={x! + 5} cy={y} r="8" fill="#fff" /><circle cx={x} cy={y! - 6} r="8" fill="#fff" />
            </g>
          ))}
        </g>
      );
    case 'pimenta':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M50 82 V40" fill="none" stroke="#3f7f2a" strokeWidth="4" />
          <ellipse cx="38" cy="42" rx="12" ry="7" fill="#3f7f2a" transform="rotate(-30 38 42)" />
          <ellipse cx="62" cy="38" rx="12" ry="7" fill="#3f7f2a" transform="rotate(30 62 38)" />
          {[[36, 56, -20], [50, 50, 0], [64, 56, 20], [44, 66, -10], [58, 68, 12]].map(([x, y, r]) => (
            <path key={`${x}${y}`} d={`M${x} ${y} c-4 4 -4 14 0 20 c4 -6 4 -16 0 -20 Z`} fill="#e0301e" transform={`rotate(${r} ${x} ${y})`} />
          ))}
        </g>
      );
    case 'caju':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M50 30 C66 30 70 46 66 62 C62 78 38 78 34 62 C30 46 34 30 50 30 Z" fill="#f2552c" />
          <path d="M42 40 C38 48 38 58 42 66" fill="none" stroke="#ffb03a" strokeWidth="3" />
          <path d="M42 30 C40 18 50 12 58 16 C64 20 60 28 52 30 Z" fill="#9b8466" />
          <path d="M58 16 C62 10 68 10 70 12" fill="none" stroke="#5c7a2a" strokeWidth="3" />
        </g>
      );
    case 'umbu':
      return (
        <g stroke={OUT} strokeWidth="2.5">
          <path d="M20 40 C36 30 64 30 80 40 M50 33 V22" fill="none" stroke="#7a4a2a" strokeWidth="4" />
          {[[30, 54], [50, 50], [70, 54], [40, 68], [60, 68]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="10" fill="#c3cf3e" />)}
          {[[28, 51], [48, 47], [68, 51], [38, 65], [58, 65]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.5" fill="#fff" stroke="none" opacity=".7" />)}
        </g>
      );
  }
}

/** Rama de folhas no chão, por baixo do que dá rente à terra (jerimum, melancia). */
function Vine({ crop }: { crop: CropId }) {
  return (
    <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" fill={LEAF[crop]}>
      <path d="M14 74 C14 62 28 58 34 66 C30 74 22 78 14 74 Z" />
      <path d="M86 72 C88 60 74 56 68 64 C72 72 80 76 86 72 Z" />
      <path d="M30 84 C24 78 30 70 40 74 C40 82 36 86 30 84 Z" />
      <path d="M72 84 C78 78 72 70 62 74 C62 82 66 86 72 84 Z" />
      <path d="M18 74 C34 82 66 82 84 72" fill="none" stroke="#3f7f2a" strokeWidth="3" />
    </g>
  );
}

/** Pé de caju: tronco e copa por trás da fruta. */
function CashewTree() {
  return (
    <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
      <path d="M50 88 V40" fill="none" stroke="#7a4a2a" strokeWidth="6" />
      <path d="M22 34 C18 18 36 6 50 12 C64 4 84 16 78 34 C84 46 66 54 50 48 C34 54 16 46 22 34 Z" fill={LEAF.caju} />
    </g>
  );
}

/** A planta madura como fica na roça: o fruto com a planta que dá ele. */
export function RipeInField({ crop }: { crop: CropId }) {
  if (crop === 'jerimum' || crop === 'melancia') return <g><Vine crop={crop} /><Ripe crop={crop} /></g>;
  if (crop === 'caju') return <g><CashewTree /><g transform="translate(14 22) scale(0.72)"><Ripe crop={crop} /></g></g>;
  return <Ripe crop={crop} />;
}

/** Planta em crescimento: 0 covinha com semente, 1 broto, 2 pé com folhas. */
export function Growing({ crop, stage }: { crop: CropId; stage: 0 | 1 | 2 }) {
  const leaf = LEAF[crop];
  if (stage === 0) {
    return (
      <g stroke={OUT} strokeWidth="2.5">
        <ellipse cx="50" cy="72" rx="16" ry="6" fill="#7b3f1d" />
        <circle cx="45" cy="70" r="2.5" fill="#f4d7a1" /><circle cx="53" cy="71" r="2.5" fill="#f4d7a1" />
      </g>
    );
  }
  if (stage === 1) {
    return (
      <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M50 76 V58" fill="none" stroke="#3f7f2a" strokeWidth="4" />
        <path d="M50 60 C40 60 34 54 34 48 C42 48 48 52 50 60 Z" fill={leaf} />
        <path d="M50 60 C60 60 66 54 66 48 C58 48 52 52 50 60 Z" fill={leaf} />
      </g>
    );
  }
  return (
    <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
      <path d="M50 78 V34" fill="none" stroke="#3f7f2a" strokeWidth="4" />
      {[[66, -1], [54, 1], [42, -1], [42, 1]].map(([y, side], i) => (
        <path key={i} d={`M50 ${y} C${50 + side! * 12} ${y! - 2} ${50 + side! * 20} ${y! - 10} ${50 + side! * 22} ${y! - 16} C${50 + side! * 10} ${y! - 16} ${50 + side! * 4} ${y! - 8} 50 ${y} Z`} fill={leaf} />
      ))}
      <ellipse cx="50" cy="30" rx="7" ry="10" fill={leaf} />
      {[[50, 22], [36, 30], [64, 30]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.5" fill={BUD[crop]} />)}
    </g>
  );
}

/** O que aparece por cima do canteiro com problema. */
export function ProblemArt({ kind }: { kind: ProblemKind }) {
  if (kind === 'mato') {
    return (
      <g className="weed" stroke={OUT} strokeWidth="2" strokeLinejoin="round" fill="#9a9a2a">
        <path d="M14 84 L18 66 L22 80 L26 62 L30 84 Z" /><path d="M72 86 L76 68 L80 82 L84 64 L88 86 Z" />
      </g>
    );
  }
  if (kind === 'praga') {
    return (
      <g className="pest" stroke={OUT} strokeWidth="2">
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={66 + i * 6} cy={44 - (i % 2) * 3} r="4.5" fill="#8bd24a" />)}
        <circle cx="90" cy="42" r="5" fill="#5aa02c" /><circle cx="91" cy="41" r="1.2" fill={OUT} />
      </g>
    );
  }
  return (
    <g className="dry" stroke={OUT} strokeWidth="2" fill="none">
      <path d="M20 86 L28 80 L26 74 M72 88 L80 82 L88 84 M44 92 L52 86 L60 90" stroke="#5a2c12" />
      <path d="M80 18 c-6 8 -8 12 -8 16 a8 8 0 0 0 16 0 c0 -4 -2 -8 -8 -16 Z" fill="#9fd6f5" />
    </g>
  );
}

/** Um canteiro, vazio ou plantado. */
export function PlotArt({ crop, stage, problems = [], dry = false }: { crop: CropId | null; stage: 0 | 1 | 2 | 3; problems?: ProblemKind[]; dry?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="plot-art">
      <path d="M8 74 C8 60 22 56 50 56 C78 56 92 60 92 74 C92 90 78 96 50 96 C22 96 8 90 8 74 Z" fill={dry || problems.includes('seca') ? '#c98b52' : '#9b5a2e'} stroke={OUT} strokeWidth="3" />
      <path d="M20 70 C36 66 64 66 80 70 M18 80 C36 76 64 76 82 80 M24 89 C40 86 60 86 76 89" fill="none" stroke="#6e3a1a" strokeWidth="2.5" strokeLinecap="round" />
      {crop && (stage === 3 ? <Ripe crop={crop} /> : <Growing crop={crop} stage={stage} />)}
      {problems.map((p) => <ProblemArt key={p} kind={p} />)}
    </svg>
  );
}

/** Ícone pequeno de uma colheita (celeiro e sementes). */
export function CropIcon({ crop, size = 40 }: { crop: CropId; size?: number }) {
  return (
    <svg viewBox="10 10 80 80" width={size} height={size} aria-hidden="true" className="crop-icon"><Ripe crop={crop} /></svg>
  );
}

/** Moedinha de tostão. */
export function CoinIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" className="coin-icon">
      <circle cx="10" cy="10" r="8.5" fill="#e8b23a" stroke={OUT} strokeWidth="1.8" />
      <circle cx="10" cy="10" r="5" fill="none" stroke="#a86f12" strokeWidth="1.5" />
    </svg>
  );
}

/** Capa: sol do sertão, mandacaru e a roça verde na terra vermelha. */
export function SertaoCover() {
  return (
    <svg viewBox="0 0 240 150" className="sertao-cover" role="img" aria-label="Sol, mandacaru e canteiros verdes na terra vermelha">
      <circle cx="186" cy="40" r="24" fill="#ffd34d" stroke={OUT} strokeWidth="3" />
      <path d="M0 96 C50 84 110 90 160 84 C200 80 220 86 240 84 V150 H0 Z" fill="#9e4a22" />
      <path d="M0 96 C50 84 110 90 160 84 C200 80 220 86 240 84" fill="none" stroke={OUT} strokeWidth="3" />
      <g stroke={OUT} strokeWidth="3" strokeLinejoin="round" fill="#4f8f3a">
        <path d="M40 100 V42 a9 9 0 0 1 18 0 V100 Z" />
        <path d="M40 74 H30 a6 6 0 0 1 -6 -6 V52 a6 6 0 0 1 12 0 V64 H40" />
        <path d="M58 66 H66 V48 a6 6 0 0 1 12 0 V66 a6 6 0 0 1 -6 6 H58" />
      </g>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${96 + i * 46} ${104 + (i % 2) * 6})`}>
          <ellipse cx="0" cy="14" rx="20" ry="8" fill="#8c4a22" stroke={OUT} strokeWidth="2.5" />
          <path d="M0 14 V0" stroke="#3f7f2a" strokeWidth="4" />
          <path d="M0 4 C-9 4 -13 -2 -13 -7 C-6 -7 -1 -3 0 4 Z M0 4 C9 4 13 -2 13 -7 C6 -7 1 -3 0 4 Z" fill="#6cbf3a" stroke={OUT} strokeWidth="2" />
        </g>
      ))}
    </svg>
  );
}
