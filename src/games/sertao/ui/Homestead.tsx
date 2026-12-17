/**
 * O que a roça vai ganhando com o tempo: a casa (da taipa à sede da fazenda), as melhorias da terra
 * e o verde, que cresce com o nível e com as melhorias. Só desenha; o que a roça tem vem da visão.
 */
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

function Taipa({ night }: { night: boolean }) {
  return (
    <>
      <path d="M0 0 V-70 H140 V0 Z" fill="#d9a56b" />
      <path d="M140 0 V-70 L190 -92 V-26 Z" fill="#b8814c" />
      <path d="M-14 -66 L64 -118 L154 -68 Z" fill="#c4512b" />
      <path d="M64 -118 L120 -140 L204 -96 L154 -68 Z" fill="#a8401f" />
      <path d="M8 -74 L64 -110 M30 -70 L76 -106 M100 -70 L70 -104 M126 -70 L86 -100" stroke="#8a3218" strokeWidth="2" fill="none" />
      <rect x="18" y="-48" width="30" height="48" fill="#6b3a1c" />
      <Window x={78} y={-52} w={36} h={28} night={night} />
      <path d="M2 -30 C20 -34 40 -28 60 -32 M80 -12 C100 -16 120 -10 138 -14" stroke="#b98a55" strokeWidth="2" fill="none" />
    </>
  );
}

function Tijolo({ night }: { night: boolean }) {
  return (
    <>
      <path d="M0 0 V-74 H150 V0 Z" fill="#c8693f" />
      <path d="M150 0 V-74 L200 -96 V-26 Z" fill="#a4512e" />
      <g stroke="#a24f2c" strokeWidth="1.5">
        {[-14, -28, -42, -56].map((y, i) => <path key={y} d={`M${i % 2 ? 10 : 24} ${y} h18 M${i % 2 ? 60 : 74} ${y} h18 M${i % 2 ? 110 : 124} ${y} h16`} />)}
      </g>
      <path d="M-14 -70 L70 -124 L164 -72 Z" fill="#e0703a" />
      <path d="M70 -124 L128 -146 L214 -100 L164 -72 Z" fill="#c25a2a" />
      <path d="M10 -76 L70 -116 M36 -74 L84 -110 M110 -74 L80 -108 M138 -74 L96 -104" stroke="#a8461e" strokeWidth="2" fill="none" />
      <rect x="62" y="-50" width="28" height="50" fill="#3f7a4a" />
      <circle cx="84" cy="-24" r="2" fill="#ffd56a" strokeWidth="1" />
      <Window x={16} y={-56} night={night} />
      <Window x={110} y={-56} night={night} />
      <path d="M-6 0 H158" strokeWidth="3" />
    </>
  );
}

function Alpendre({ night }: { night: boolean }) {
  return (
    <>
      <path d="M0 -10 V-84 H170 V-10 Z" fill="#f4ead4" />
      <path d="M170 -10 V-84 L222 -106 V-34 Z" fill="#dccdae" />
      <path d="M-16 -80 L78 -138 L186 -82 Z" fill="#d4552b" />
      <path d="M78 -138 L140 -160 L238 -110 L186 -82 Z" fill="#b5441f" />
      <path d="M12 -86 L78 -130 M120 -86 L88 -122" stroke="#a8401f" strokeWidth="2" fill="none" />
      <rect x="70" y="-62" width="30" height="52" fill="#2f6aa0" />
      <Window x={22} y={-64} night={night} shutters="#2f6aa0" />
      <Window x={128} y={-64} night={night} shutters="#2f6aa0" />
      {/* Alpendre na frente, com rede. */}
      <path d="M-22 4 H186 L196 -6 H-12 Z" fill="#c9a97a" />
      <path d="M-24 -44 H190 L172 -62 H-8 Z" fill="#c4512b" />
      {[-14, 50, 120, 180].map((x) => <rect key={x} x={x - 3} y={-44} width="6" height="46" fill="#8a5a2e" />)}
      <path d="M53 -36 C70 -14 100 -14 117 -36" stroke="#e23b2a" strokeWidth="5" fill="none" />
      <path d="M53 -36 C70 -18 100 -18 117 -36" stroke="#ffc233" strokeWidth="2" fill="none" />
      {/* Vaso de planta no canto. */}
      <path d="M150 -10 h14 l-2 12 h-10 Z" fill="#b5441f" />
      <circle cx="157" cy="-16" r="8" fill="#4f8f3a" />
    </>
  );
}

function Casarao({ night }: { night: boolean }) {
  return (
    <>
      <path d="M0 0 V-120 H190 V0 Z" fill="#f2d38a" />
      <path d="M190 0 V-120 L240 -142 V-24 Z" fill="#d9b66a" />
      <path d="M-4 -60 H194" stroke="#c99a48" strokeWidth="4" />
      <path d="M-18 -116 L86 -176 L206 -118 Z" fill="#c4512b" />
      <path d="M86 -176 L150 -198 L256 -140 L206 -118 Z" fill="#a8401f" />
      <path d="M14 -122 L86 -168 M44 -120 L98 -158 M150 -120 L102 -160 M178 -120 L118 -164" stroke="#8a3218" strokeWidth="2" fill="none" />
      {[18, 62, 110, 154].map((x) => <Window key={`a${x}`} x={x} y={-108} w={22} h={30} night={night} shutters="#3f7a4a" />)}
      {[18, 154].map((x) => <Window key={`b${x}`} x={x} y={-48} w={22} h={30} night={night} shutters="#3f7a4a" />)}
      <path d="M78 0 V-40 a17 17 0 0 1 34 0 V0 Z" fill="#6b3a1c" />
      <path d="M70 0 h50 v6 h-50 Z" fill="#c9a97a" />
      <path d="M200 -70 L232 -84 M200 -40 L232 -54" stroke="#c99a48" strokeWidth="2" />
    </>
  );
}

function Sede({ night }: { night: boolean }) {
  return (
    <>
      <path d="M0 0 V-128 H230 V0 Z" fill="#fbf6ea" />
      <path d="M230 0 V-128 L276 -150 V-24 Z" fill="#e2d8c2" />
      <path d="M-20 -124 L115 -190 L250 -126 Z" fill="#c4512b" />
      <path d="M115 -190 L170 -212 L294 -150 L250 -126 Z" fill="#a8401f" />
      {/* Frontão no meio, com janela redonda. */}
      <path d="M70 -128 L115 -168 L160 -128 Z" fill="#fbf6ea" />
      <circle cx="115" cy="-144" r="10" fill={night ? '#ffd56a' : '#2f6aa0'} className={night ? 'window-lit' : undefined} />
      {[14, 58, 152, 196].map((x) => <Window key={`a${x}`} x={x} y={-116} w={22} h={30} night={night} shutters="#2f6aa0" />)}
      <rect x="100" y="-116" width="30" height="34" fill="#2f6aa0" />
      <path d="M96 -80 H134" strokeWidth="3" />
      {/* Varanda com arcos. */}
      <path d="M-6 -62 H236" strokeWidth="4" stroke="#c4512b" />
      <path d="M0 0 V-58 H230 V0" fill="#efe4cc" />
      {[0, 46, 92, 138, 184].map((x) => <path key={x} d={`M${x + 6} 0 V-30 a17 17 0 0 1 34 0 V0 Z`} fill={x === 92 ? '#6b3a1c' : '#b98a55'} />)}
      {[0, 46, 92, 138, 184, 230].map((x) => <rect key={x} x={x - 3} y={-58} width="6" height="58" fill="#fbf6ea" />)}
      <path d="M-14 0 h258 v8 h-258 Z" fill="#c9a97a" />
      {/* Sino em cima. */}
      <path d="M108 -190 V-206 h14 V-190" fill="#fbf6ea" />
      <path d="M111 -194 a4 5 0 0 1 8 0 Z" fill="#e0b23a" strokeWidth="1.5" />
    </>
  );
}

const HOUSE_ART = [Taipa, Tijolo, Alpendre, Casarao, Sede];

/** A casa da roça, na esquerda da cena. */
export function House({ tier, night }: { tier: number; night: boolean }) {
  const Art = HOUSE_ART[Math.max(0, Math.min(HOUSE_ART.length - 1, tier))]!;
  return (
    <g transform="translate(120 290)" stroke={OUT} strokeWidth="3" strokeLinejoin="round" className="house">
      <Art night={night} />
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
        <g transform={`translate(${-4 + mx} ${286 + my})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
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
          {([[132, 302, '#ff5f8a'], [160, 306, '#ffc233'], [188, 302, '#b26ae0'], [216, 306, '#ff5f8a'], [26, 392, '#ffc233'], [52, 396, '#e23b2a'], [80, 392, '#ff5f8a'], [108, 396, '#b26ae0']] as const).map(([x, y, c]) => (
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
