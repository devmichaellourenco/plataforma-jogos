/**
 * O que a roça vai ganhando com o tempo: a casa (da taipa à sede da fazenda), as melhorias da terra
 * e o verde, que cresce com o nível e com as melhorias. Só desenha; o que a roça tem vem da visão.
 */
import type { ReactNode } from 'react';
import type { ImprovementId } from '../engine';
import { IMPROVEMENTS } from '../engine';

import { stationShift } from './Stations';

const OUT = '#3a120d';

/** Quanto a terra está verde, de 0 (seca) a 1: metade pelo nível (até o 13), metade pelas melhorias. */
export function lushOf(level: number, improvements: readonly ImprovementId[]): number {
  return Math.min(1, (Math.max(0, level - 1) / 12) * 0.5 + (improvements.length / IMPROVEMENTS.length) * 0.5);
}

/** Mistura duas cores #rrggbb. */
export function mix(a: string, b: string, t: number): string {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

function Window({ x, y, w = 28, h = 26, night, shutters }: { x: number; y: number; w?: number; h?: number; night: boolean; shutters?: string }) {
  return (
    <g>
      {shutters && <><rect x={x - 9} y={y} width="9" height={h} fill={shutters} /><rect x={x + w} y={y} width="9" height={h} fill={shutters} /></>}
      <rect x={x} y={y} width={w} height={h} fill={night ? '#ffd56a' : '#3b2414'} className={night ? 'window-lit' : undefined} />
      <path d={`M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}`} strokeWidth="2" />
    </g>
  );
}

/**
 * A casa é desenhada na mesma perspectiva dos canteiros (isométrica): parede da frente ao longo da roça,
 * empena do lado esquerdo e telhado de duas águas. Cada parede é desenhada reta e depois inclinada
 * para o plano dela, então porta e janelas são retângulos comuns.
 * Origem: a quina da frente, no chão. `w` vai para cima e para a direita, `d` para cima e para a esquerda.
 */
interface HouseSpec {
  w: number; d: number; h: number; ridge: number;
  wall: string; side: string; roof: string; roofDark: string;
  /** Desenho da parede da frente (x de 0 a w, y de -h a 0). */
  front: (night: boolean) => ReactNode;
  /** Desenho da parede do lado (x de 0 a d, y de -h a 0). */
  side_?: (night: boolean) => ReactNode;
  /** Por cima do resto, já em coordenadas da cena da casa (alpendre, sino). */
  extra?: (night: boolean) => ReactNode;
}

const FRONT_FACE = 'matrix(1 -0.5 0 1 0 0)';
const SIDE_FACE = 'matrix(-1 -0.5 0 1 0 0)';

const P = (pts: [number, number][]) => pts.map(([x, y]) => `${x},${y}`).join(' ');

function IsoHouse({ spec, night }: { spec: HouseSpec; night: boolean }) {
  const { w, d, h, ridge } = spec;
  const r0: [number, number] = [-d / 2, -d / 4 - h - ridge];
  const r1: [number, number] = [r0[0] + w, r0[1] - w / 2];
  const o = 8; // beiral
  const f0: [number, number] = [o, -h + o / 2 + 2];
  const f1: [number, number] = [w + o, -w / 2 - h + o / 2 + 2];
  const b0: [number, number] = [-d - o, -d / 2 - h - o / 2 + 2];
  const b1: [number, number] = [b0[0] + w, b0[1] - w / 2];
  return (
    <g>
      <ellipse cx={w / 2 - d / 2} cy={-w / 4 - d / 4 + 4} rx={(w + d) / 2 + 14} ry={(w + d) / 4 + 8} fill="#000" opacity=".1" stroke="none" />
      <polygon points={P([r0, r1, b1, b0])} fill={spec.roofDark} />
      <polygon points={P([[0, 0], [-d, -d / 2], [-d, -d / 2 - h], [0, -h]])} fill={spec.side} />
      <polygon points={P([[0, -h], [-d, -d / 2 - h], r0])} fill={spec.side} />
      {spec.side_ && <g transform={SIDE_FACE}>{spec.side_(night)}</g>}
      <polygon points={P([[0, 0], [w, -w / 2], [w, -w / 2 - h], [0, -h]])} fill={spec.wall} />
      <g transform={FRONT_FACE}>{spec.front(night)}</g>
      <polygon points={P([f0, f1, r1, r0])} fill={spec.roof} />
      <path d={`M${(f0[0] + r0[0]) / 2} ${(f0[1] + r0[1]) / 2} L${(f1[0] + r1[0]) / 2} ${(f1[1] + r1[1]) / 2}`} stroke={spec.roofDark} strokeWidth="2" fill="none" />
      {spec.extra?.(night)}
    </g>
  );
}

const Door = ({ x, w = 26, h = 46, fill }: { x: number; w?: number; h?: number; fill: string }) => <rect x={x} y={-h} width={w} height={h} fill={fill} />;

/** Alpendre na frente da parede principal: chão, esteios e telhadinho, na mesma perspectiva. */
function Porch({ w, depth, top, roof, posts, floor }: { w: number; depth: number; top: number; roof: string; posts: number; floor: string }) {
  const out = (t: number, y: number): [number, number] => [depth + t * w, depth / 2 - (t * w) / 2 + y];
  return (
    <g>
      <polygon points={P([[0, 0], [w, -w / 2], out(1, 0), out(0, 0)])} fill={floor} />
      {Array.from({ length: posts }, (_, i) => {
        const [x, y] = out(i / (posts - 1), 0);
        return <rect key={i} x={x - 3} y={y - top + 6} width="6" height={top - 6} fill="#8a5a2e" />;
      })}
      <polygon points={P([[0, -top - 8], [w, -w / 2 - top - 8], out(1, -top + 4), out(0, -top + 4)])} fill={roof} />
    </g>
  );
}

const HOUSES: HouseSpec[] = [
  // Casa de taipa.
  {
    w: 150, d: 64, h: 62, ridge: 44, wall: '#d9a56b', side: '#b8814c', roof: '#c4512b', roofDark: '#a8401f',
    front: (night) => (
      <>
        <Door x={22} fill="#6b3a1c" />
        <Window x={84} y={-48} w={32} h={26} night={night} />
        <path d="M4 -26 C24 -30 44 -24 64 -28 M80 -10 C100 -14 120 -8 146 -12" stroke="#b98a55" strokeWidth="2" fill="none" />
      </>
    ),
    side_: (night) => <Window x={20} y={-46} w={22} h={22} night={night} />,
  },
  // Casa de tijolo.
  {
    w: 160, d: 66, h: 66, ridge: 46, wall: '#c8693f', side: '#a4512e', roof: '#e0703a', roofDark: '#c25a2a',
    front: (night) => (
      <>
        <g stroke="#a24f2c" strokeWidth="1.5">
          {[-14, -28, -42, -56].map((y, i) => <path key={y} d={`M${i % 2 ? 6 : 18} ${y} h16 M${i % 2 ? 96 : 108} ${y} h16 M${i % 2 ? 132 : 140} ${y} h14`} />)}
        </g>
        <Door x={64} fill="#3f7a4a" />
        <Window x={18} y={-52} night={night} />
        <Window x={112} y={-52} night={night} />
      </>
    ),
    side_: (night) => <Window x={20} y={-50} w={24} h={24} night={night} />,
  },
  // Casa com alpendre e rede.
  {
    w: 170, d: 68, h: 72, ridge: 48, wall: '#f4ead4', side: '#dccdae', roof: '#d4552b', roofDark: '#b5441f',
    front: (night) => (
      <>
        <Door x={70} w={28} h={50} fill="#2f6aa0" />
        <Window x={22} y={-60} night={night} shutters="#2f6aa0" />
        <Window x={124} y={-60} night={night} shutters="#2f6aa0" />
      </>
    ),
    side_: (night) => <Window x={22} y={-56} w={24} h={26} night={night} shutters="#2f6aa0" />,
    extra: () => (
      <g>
        <Porch w={170} depth={22} top={44} roof="#c4512b" posts={4} floor="#c9a97a" />
        <path d="M78 -14 C92 4 118 -8 132 -36" stroke="#e23b2a" strokeWidth="5" fill="none" />
        <path d="M78 -14 C92 0 118 -12 132 -36" stroke="#ffc233" strokeWidth="2" fill="none" />
      </g>
    ),
  },
  // Casarão de dois andares.
  {
    w: 180, d: 72, h: 112, ridge: 50, wall: '#f2d38a', side: '#d9b66a', roof: '#c4512b', roofDark: '#a8401f',
    front: (night) => (
      <>
        <path d="M0 -56 H180" stroke="#c99a48" strokeWidth="4" />
        {[16, 58, 100, 142].map((x) => <Window key={`a${x}`} x={x} y={-102} w={22} h={30} night={night} shutters="#3f7a4a" />)}
        {[16, 142].map((x) => <Window key={`b${x}`} x={x} y={-46} w={22} h={30} night={night} shutters="#3f7a4a" />)}
        <path d="M74 0 V-34 a16 16 0 0 1 32 0 V0 Z" fill="#6b3a1c" />
      </>
    ),
    side_: (night) => <><Window x={24} y={-102} w={22} h={30} night={night} /><Window x={24} y={-46} w={22} h={30} night={night} /></>,
  },
  // Sede da fazenda, com varanda de arcos e sino.
  {
    w: 200, d: 76, h: 120, ridge: 56, wall: '#fbf6ea', side: '#e2d8c2', roof: '#c4512b', roofDark: '#a8401f',
    front: (night) => (
      <>
        {[12, 52, 128, 168].map((x) => <Window key={`a${x}`} x={x} y={-110} w={22} h={30} night={night} shutters="#2f6aa0" />)}
        <rect x="86" y="-112" width="28" height="34" fill="#2f6aa0" />
        <path d="M0 -62 H200" strokeWidth="4" stroke="#c4512b" />
        <path d="M0 0 V-58 H200 V0" fill="#efe4cc" />
        {[0, 40, 80, 120, 160].map((x) => <path key={x} d={`M${x + 6} 0 V-28 a14 14 0 0 1 28 0 V0 Z`} fill={x === 80 ? '#6b3a1c' : '#b98a55'} />)}
      </>
    ),
    side_: (night) => (
      <>
        <Window x={28} y={-110} w={22} h={30} night={night} shutters="#2f6aa0" />
        <Window x={28} y={-46} w={22} h={30} night={night} shutters="#2f6aa0" />
      </>
    ),
    extra: (night) => (
      <g transform="translate(-38 -197)">
        <circle cx="0" cy="18" r="8" fill={night ? '#ffd56a' : '#2f6aa0'} className={night ? 'window-lit' : undefined} />
      </g>
    ),
  },
];

/** Onde fica a quina da frente da casa: atrás do canto esquerdo da roça, com a porta virada para os canteiros. */
export const HOUSE_SPOT: [number, number] = [172, 322];

/** A casa da roça, atrás do canto esquerdo dos canteiros. */
export function House({ tier, night }: { tier: number; night: boolean }) {
  const spec = HOUSES[Math.max(0, Math.min(HOUSES.length - 1, tier))]!;
  return (
    <g transform={`translate(${HOUSE_SPOT[0]} ${HOUSE_SPOT[1]})`} stroke={OUT} strokeWidth="3" strokeLinejoin="round" className="house">
      <IsoHouse spec={spec} night={night} />
    </g>
  );
}

function FruitTree({ x, y, s = 1, fruit }: { x: number; y: number; s?: number; fruit: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
      <path d="M-3 0 L-2 -24 M-2 -18 L-12 -28 M-2 -20 L8 -30" stroke="#6e4426" strokeWidth="6" strokeLinecap="round" fill="none" />
      <g className="canopy">
        <circle cx="-12" cy="-38" r="17" fill="#4f8f3a" /><circle cx="12" cy="-40" r="18" fill="#5c9e40" /><circle cx="0" cy="-54" r="17" fill="#6aad48" />
        {[[-14, -36], [8, -46], [16, -34], [-4, -58]].map(([fx, fy]) => <circle key={`${fx}`} cx={fx} cy={fy} r="3.6" fill={fruit} strokeWidth="1.5" />)}
      </g>
    </g>
  );
}

function Goat({ x, y, flip, color }: { x: number; y: number; flip?: boolean; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <g className="goat" stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <path d="M-16 -10 C-16 -20 10 -22 12 -12 L12 -2 L-14 -2 Z" fill={color} />
        <path d="M-12 -2 V8 M-6 -2 V8 M4 -2 V8 M10 -2 V8" />
        <path d="M10 -14 L16 -26 C22 -28 26 -24 24 -18 L18 -12 Z" fill={color} />
        <path d="M17 -27 C14 -34 18 -36 20 -30 M21 -27 C22 -34 26 -34 24 -28" fill="none" />
        <circle cx="20" cy="-22" r="1.2" fill={OUT} />
        <path d="M22 -16 L22 -10" />
      </g>
    </g>
  );
}

function Duck({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="duck" style={{ animationDelay: `${delay}s` }} stroke={OUT} strokeWidth="1.8" strokeLinejoin="round">
        <path d="M-12 0 C-12 -8 6 -8 8 -2 C10 -10 18 -10 18 -4 L22 -2 L17 0 C14 4 -8 4 -12 0 Z" fill="#fff6e8" />
        <circle cx="14" cy="-6" r="1" fill={OUT} />
      </g>
    </g>
  );
}

/** Melhorias do fundo (atrás da cerca): casa de farinha (com fumaça enquanto tem fornada), pomar e cata-vento. */
export function BackImprovements({ has, millBusy = false, compact = false }: { has: readonly ImprovementId[]; millBusy?: boolean; compact?: boolean }) {
  const [mx, my] = stationShift('farinha', compact);
  const own = new Set(has);
  return (
    <g>
      {own.has('pomar') && (
        <g>
          <FruitTree x={480} y={238} s={0.9} fruit="#f2a524" />
          <FruitTree x={566} y={230} s={0.8} fruit="#e23b2a" />
          <FruitTree x={650} y={240} s={0.95} fruit="#f2a524" />
          <FruitTree x={736} y={232} s={0.8} fruit="#e23b2a" />
        </g>
      )}
      {own.has('catavento') && (
        <g transform="translate(962 300)" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M-22 0 L-4 -150 M22 0 L4 -150 M-17 -40 H17 M-12 -80 H12 M-8 -116 H8" fill="none" stroke="#8a8f96" strokeWidth="4" />
          <path d="M-17 -40 L12 -80 M17 -40 L-12 -80" fill="none" stroke="#8a8f96" strokeWidth="2" />
          <g transform="translate(0 -154)">
            <g className="windmill">
              {Array.from({ length: 8 }, (_, i) => <path key={i} d="M0 0 L6 -40 L-6 -40 Z" fill={i % 2 ? '#f4f1e6' : '#e0703a'} transform={`rotate(${i * 45})`} strokeWidth="1.5" />)}
            </g>
            <circle r="6" fill="#5a5f66" />
          </g>
          <path d="M8 -154 L36 -150 L36 -162 Z" fill="#e0703a" strokeWidth="1.5" />
        </g>
      )}
      {own.has('farinha') && (
        <g transform={`translate(${-26 + mx} ${290 + my})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M6 0 V-50 M108 0 V-50" stroke="#6e4426" strokeWidth="6" />
          <path d="M-8 -46 L56 -82 L122 -46 Z" fill="#c4512b" />
          <path d="M20 0 V-22 H90 V0 Z" fill="#b98a55" />
          <ellipse cx="55" cy="-24" rx="38" ry="6" fill="#8a8f96" />
          <path d="M30 -30 C40 -36 70 -36 80 -30" stroke="#f4e6c0" strokeWidth="4" fill="none" />
          {millBusy && <g className="smoke" fill="#e8e2d6" stroke="none" opacity=".8"><circle cx="64" cy="-90" r="6" /><circle cx="70" cy="-104" r="8" /></g>}
        </g>
      )}
    </g>
  );
}

/** Melhorias da frente: cisterna, jardim, curral e açude. */
export function FrontImprovements({ has, compact = false }: { has: readonly ImprovementId[]; compact?: boolean }) {
  const [cx, cy] = stationShift('leite', compact);
  const own = new Set(has);
  return (
    <g>
      {own.has('cisterna') && (
        <g transform="translate(58 352)" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M-34 0 V-34 A34 10 0 0 1 34 -34 V0 A34 10 0 0 1 -34 0 Z" fill="#f4f1e6" />
          <ellipse cx="0" cy="-34" rx="34" ry="10" fill="#d9d4c4" />
          <path d="M-34 -18 A34 10 0 0 0 34 -18" fill="none" stroke="#8fd4f5" strokeWidth="4" />
          <path d="M30 -30 h12 v18" fill="none" strokeWidth="3" stroke="#8a8f96" />
        </g>
      )}
      {own.has('jardim') && (
        <g stroke={OUT} strokeWidth="1.5">
          {([[196, 326, '#ff5f8a'], [226, 311, '#ffc233'], [256, 296, '#b26ae0'], [286, 281, '#ff5f8a'], [26, 392, '#ffc233'], [52, 396, '#e23b2a'], [80, 392, '#ff5f8a'], [108, 396, '#b26ae0']] as const).map(([x, y, c]) => (
            <g key={`${x}`} transform={`translate(${x} ${y})`}><g className="flower">
              <path d="M0 0 V-12" stroke="#3d7a2c" strokeWidth="2" />
              <ellipse cx="-8" cy="-4" rx="8" ry="4" fill="#4f8f3a" /><ellipse cx="8" cy="-4" rx="8" ry="4" fill="#4f8f3a" />
              {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx="0" cy="-19" r="4" fill={c} transform={`rotate(${a} 0 -14)`} />)}
              <circle cx="0" cy="-14" r="3" fill="#fff6b0" />
            </g></g>
          ))}
        </g>
      )}
      {own.has('curral') && (
        <g transform={`translate(${cx} ${cy})`}>
          <g stroke={OUT} strokeWidth="2.5">
            <path d="M870 380 L930 350 L992 380 L932 410 Z" fill="#c99a5a" />
            <path d="M870 380 L930 350 L992 380 L932 410 Z" fill="none" stroke="#8a5a2e" strokeWidth="4" transform="translate(0 -14)" />
            {([[870, 380], [930, 350], [992, 380], [932, 410], [900, 395], [962, 395]] as const).map(([x, y]) => <rect key={`${x}${y}`} x={x - 3} y={y - 26} width="6" height="28" fill="#a06a36" />)}
          </g>
          <Goat x={914} y={386} color="#fff6e8" />
          <Goat x={950} y={378} flip color="#8a5a3a" />
        </g>
      )}
      {own.has('acude') && (
        <g>
          <ellipse cx="880" cy="566" rx="104" ry="32" fill="#4fa3c7" stroke={OUT} strokeWidth="3" />
          <ellipse cx="880" cy="562" rx="84" ry="22" fill="#6fc0e0" />
          <path d="M830 560 h30 M890 572 h36 M850 576 h20" stroke="#e8f8ff" strokeWidth="2.5" strokeLinecap="round" className="ripple" />
          <Duck x={850} y={562} delay={0} />
          <Duck x={912} y={570} delay={0.8} />
          <g stroke={OUT} strokeWidth="2" fill="#4f8f3a">
            <path d="M780 560 l-4 -22 l6 18 l2 -26 l4 26 l6 -18 l-4 22 Z" /><path d="M970 574 l-4 -20 l6 16 l2 -24 l4 24 l6 -16 l-4 20 Z" />
          </g>
        </g>
      )}
    </g>
  );
}

// Lugares do capim e das moitas: aparecem mais conforme a terra fica verde.
const TUFTS: readonly [number, number][] = [
  [30, 450], [120, 470], [210, 520], [300, 580], [400, 595], [760, 590], [980, 520], [840, 450], [990, 430], [950, 300],
  [60, 560], [160, 590], [240, 470], [880, 500], [30, 330], [700, 600], [520, 600], [130, 410],
];
const BUSHES: readonly [number, number][] = [[250, 560], [120, 600], [800, 470], [1000, 600], [20, 600]];

/** Capim, moitas e flores do mato que aparecem conforme a terra fica verde. */
export function Greenery({ lush }: { lush: number }) {
  const tufts = TUFTS.slice(0, Math.round(lush * TUFTS.length));
  const bushes = lush >= 0.35 ? BUSHES.slice(0, Math.round(((lush - 0.35) / 0.65) * BUSHES.length) + 1) : [];
  return (
    <g stroke={OUT} strokeLinejoin="round">
      {tufts.map(([x, y], i) => (
        <g key={`t${x}${y}`} transform={`translate(${x} ${y})`} strokeWidth="1.5">
          <path d="M-12 0 L-8 -14 L-4 -2 L0 -18 L4 -2 L8 -14 L12 0 Z" fill={i % 2 ? '#6aad48' : '#7fbf52'} />
          {lush > 0.6 && i % 3 === 0 && <circle cx="0" cy="-20" r="3" fill={i % 2 ? '#ffc233' : '#ff8aa0'} />}
        </g>
      ))}
      {bushes.map(([x, y]) => (
        <g key={`b${x}${y}`} transform={`translate(${x} ${y})`} strokeWidth="2.5">
          <circle cx="-14" cy="-10" r="14" fill="#4f8f3a" /><circle cx="12" cy="-12" r="16" fill="#5c9e40" /><circle cx="0" cy="-22" r="14" fill="#6aad48" />
        </g>
      ))}
    </g>
  );
}
