/**
 * Biblioteca de vegetação do Sertão Fértil: árvores, arbustos e canteiros de flores com o mesmo traço.
 * Padrão comum: contorno escuro único por copa, luz vinda de cima à esquerda (claro em cima à esquerda,
 * sombra embaixo à direita) e sombra no chão em elipse 2:1. Só desenho: nada aqui se toca nem muda a roça.
 */
const OUT = '#3a120d';

/** Três famílias de verde, para as plantas não saírem todas iguais: [sombra, base, luz]. */
export const GREENS = {
  leaf: ['#3f8f3a', '#58b046', '#8ad65c'],
  deep: ['#2c7a48', '#41a05a', '#74cc7c'],
  lime: ['#5f962c', '#82bb3a', '#b6dc5c'],
} as const;
export type Tone = keyof typeof GREENS;

type Blob = readonly [number, number, number];

/** Copa feita de bolas: um contorno só por fora, sombra embaixo à direita e brilho em cima à esquerda. */
function Canopy({ blobs, tone }: { blobs: readonly Blob[]; tone: Tone }) {
  const [dark, mid, light] = GREENS[tone];
  return (
    <g>
      <g fill={OUT} stroke={OUT} strokeWidth="6" strokeLinejoin="round">{blobs.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
      <g fill={dark}>{blobs.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
      <g fill={mid}>{blobs.map(([x, y, r], i) => <circle key={i} cx={x - r * 0.14} cy={y - r * 0.18} r={r * 0.86} />)}</g>
      <g fill={light} opacity=".85">{blobs.map(([x, y, r], i) => <ellipse key={i} cx={x - r * 0.34} cy={y - r * 0.44} rx={r * 0.38} ry={r * 0.24} transform={`rotate(-28 ${x - r * 0.34} ${y - r * 0.44})`} />)}</g>
      <g fill="none" stroke={dark} strokeWidth="2" strokeLinecap="round" opacity=".7">
        {blobs.map(([x, y, r], i) => <path key={i} d={`M${x - r * 0.1} ${y + r * 0.42} q${r * 0.28} ${r * 0.16} ${r * 0.5} ${-r * 0.06}`} />)}
      </g>
    </g>
  );
}

const SHAPES: Record<'round' | 'tall' | 'wide', readonly Blob[]> = {
  round: [[-26, -72, 25], [25, -74, 27], [-2, -62, 24], [0, -98, 29]],
  tall: [[0, -64, 27], [-19, -90, 23], [19, -92, 23], [0, -120, 24]],
  wide: [[-44, -66, 23], [44, -68, 23], [0, -60, 24], [-17, -86, 27], [20, -90, 28]],
};
const FRUIT_AT: readonly [number, number][] = [[-30, -66], [26, -62], [-6, -84], [10, -106], [38, -82], [-18, -100]];

export function Tree({ x, y, s = 1, kind = 'round', tone = 'leaf', fruit, flip }: { x: number; y: number; s?: number; kind?: 'round' | 'tall' | 'wide'; tone?: Tone; fruit?: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} aria-hidden="true">
      <ellipse cx="6" cy="2" rx="44" ry="22" fill="#000" opacity=".14" />
      <g stroke={OUT} strokeWidth="3" strokeLinejoin="round">
        <path d="M-9 2 C-6 -14 -7 -30 -5 -48 L7 -48 C7 -30 8 -14 11 2 Z" fill="#8a5a2e" />
        <path d="M2 -44 L3 -4" stroke="#6e4426" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <g className="canopy">
        <Canopy blobs={SHAPES[kind]} tone={tone} />
        {fruit && <g fill={fruit} stroke={OUT} strokeWidth="1.5">{FRUIT_AT.map(([fx, fy], i) => <circle key={i} cx={fx} cy={fy} r="4.5" />)}</g>}
      </g>
    </g>
  );
}

const BUSH: readonly Blob[] = [[-15, -10, 13], [14, -11, 15], [0, -21, 14]];
const BUSH_BLOOM: readonly [number, number][] = [[-14, -16], [3, -27], [16, -14], [-2, -9]];

export function Bush({ x, y, s = 1, tone = 'leaf', bloom }: { x: number; y: number; s?: number; tone?: Tone; bloom?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} aria-hidden="true">
      <ellipse cx="3" cy="2" rx="30" ry="15" fill="#000" opacity=".12" />
      <Canopy blobs={BUSH} tone={tone} />
      {bloom && <g stroke={OUT} strokeWidth="1.2">{BUSH_BLOOM.map(([fx, fy], i) => <g key={i}><circle cx={fx} cy={fy} r="4" fill={bloom} /><circle cx={fx} cy={fy} r="1.5" fill="#fff6b0" stroke="none" /></g>)}</g>}
    </g>
  );
}

const PATCH: readonly [number, number][] = [[-22, -8], [-10, -18], [3, -9], [14, -19], [25, -8], [-3, -27]];

/** Canteirinho de flores: folhas baixas e flores de cinco pétalas, com as cores passadas. */
export function FlowerPatch({ x, y, s = 1, colors, tone = 'leaf' }: { x: number; y: number; s?: number; colors: readonly string[]; tone?: Tone }) {
  const [dark, mid] = GREENS[tone];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} aria-hidden="true">
      <ellipse cx="2" cy="2" rx="34" ry="17" fill="#000" opacity=".1" />
      <g stroke={OUT} strokeWidth="1.5" strokeLinejoin="round">
        {([[-24, 0, -30], [-12, 1, -12], [0, 2, 0], [12, 1, 12], [24, 0, 30]] as const).map(([lx, ly, a], i) => (
          <path key={i} d="M0 0 C-7 -8 -6 -18 0 -24 C6 -18 7 -8 0 0 Z" fill={i % 2 ? dark : mid} transform={`translate(${lx} ${ly}) rotate(${a})`} />
        ))}
      </g>
      <g className="flower">
        {PATCH.map(([fx, fy], i) => (
          <g key={i} transform={`translate(${fx} ${fy})`} stroke={OUT} strokeWidth="1.1">
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-3.6" rx="2.6" ry="3.8" fill={colors[i % colors.length]} transform={`rotate(${a})`} />)}
            <circle r="2" fill="#ffd23f" />
          </g>
        ))}
      </g>
    </g>
  );
}

/** Mata ao longe, na linha do morro: copas sem contorno, em duas fileiras, para o fundo não ficar pelado. */
export function FarTrees({ from, to, y, back, front }: { from: number; to: number; y: number; back: string; front: string }) {
  const n = Math.floor((to - from) / 38);
  return (
    <g aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const x = from + i * 38;
        return <circle key={`a${i}`} cx={x} cy={y - 8 + 5 * Math.sin(x / 31)} r={17 + 5 * Math.sin(x / 17)} fill={back} />;
      })}
      {Array.from({ length: n }, (_, i) => {
        const x = from + 19 + i * 38;
        return <circle key={`b${i}`} cx={x} cy={y + 3 + 4 * Math.cos(x / 23)} r={13 + 4 * Math.cos(x / 13)} fill={front} />;
      })}
    </g>
  );
}
