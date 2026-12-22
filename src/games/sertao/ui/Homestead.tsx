/**
 * O que a roça vai ganhando com o tempo: a casa (da taipa à sede da fazenda), as melhorias da terra
 * e o verde, que cresce com o nível e com as melhorias. Só desenha; o que a roça tem vem da visão.
 */
import type { ImprovementId } from '../engine';
import { IMPROVEMENTS, PERKS } from '../engine';

import { Door, IsoHouse, P, Rails, Window, iso, type HouseSpec } from './iso';
import { stationShift } from './Stations';

import { Bush } from './Flora';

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

/** Um caju pendurado: a fruta (vermelha ou amarela) com a castanha em cima. */
function HangingCashew({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`} strokeWidth="1.6">
      <path d="M0 -6 V0" fill="none" />
      <path d="M0 0 C6 0 7 6 6 11 C5 16 -5 16 -6 11 C-7 6 -6 0 0 0 Z" fill={color} />
      <path d="M-3 0 C-5 -5 1 -8 4 -6 C6 -4 4 -1 1 0 Z" fill="#9b8466" />
    </g>
  );
}

/** Cajueiro: tronco torto e baixo, copa larga. Maduro, com cajus pendurados. */
function CashewTree({ x, y, s = 1, ripe }: { x: number; y: number; s?: number; ripe: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
      <ellipse cx="0" cy="0" rx="36" ry="18" fill="#00000022" stroke="none" />
      <path d="M-4 0 C-6 -10 2 -16 -2 -26 M-2 -20 C-14 -26 -22 -30 -28 -40 M-1 -24 C10 -30 18 -34 26 -44" stroke="#6e4426" strokeWidth="7" strokeLinecap="round" fill="none" />
      <g className="canopy">
        <path d="M-52 -46 C-60 -66 -38 -82 -20 -74 C-12 -92 16 -94 26 -76 C44 -84 62 -66 54 -48 C62 -32 40 -22 24 -30 C12 -20 -12 -20 -22 -30 C-40 -22 -60 -30 -52 -46 Z" fill="#4f8f3a" />
        <path d="M-34 -58 C-28 -70 -10 -72 -4 -62 M10 -66 C18 -78 36 -74 38 -62" fill="none" stroke="#6aad48" strokeWidth="5" strokeLinecap="round" />
        {ripe
          ? [[-40, -40, '#e23b2a'], [-18, -32, '#f2a524'], [6, -34, '#e23b2a'], [30, -40, '#f2a524'], [44, -50, '#e23b2a'], [-30, -56, '#f2a524']].map(([fx, fy, c]) => <HangingCashew key={`${fx}`} x={fx as number} y={fy as number} color={c as string} />)
          : [[-30, -40], [4, -36], [34, -44]].map(([fx, fy]) => <circle key={fx} cx={fx} cy={fy} r="3" fill="#9fcf5a" strokeWidth="1.4" />)}
      </g>
    </g>
  );
}

/** Mangueira: copa redonda e escura, mangas quando o pomar está pronto. */
function MangoTree({ x, y, s = 1, ripe }: { x: number; y: number; s?: number; ripe: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
      <ellipse cx="0" cy="0" rx="30" ry="15" fill="#00000022" stroke="none" />
      <path d="M0 0 V-34 M0 -24 L-12 -36 M0 -28 L10 -40" stroke="#6e4426" strokeWidth="7" strokeLinecap="round" fill="none" />
      <g className="canopy">
        <circle cx="-18" cy="-52" r="22" fill="#3d7a2e" /><circle cx="18" cy="-54" r="23" fill="#457f32" /><circle cx="0" cy="-74" r="24" fill="#4f8f3a" />
        {(ripe ? [[-22, -44], [14, -40], [24, -60], [-6, -64], [-28, -62]] : [[-10, -46], [16, -50]]).map(([fx, fy]) => (
          <ellipse key={`${fx}`} cx={fx} cy={fy} rx={ripe ? 5 : 3.5} ry={ripe ? 7 : 5} fill={ripe ? '#f2a524' : '#8dbb4a'} strokeWidth="1.5" />
        ))}
      </g>
    </g>
  );
}

/**
 * O pomar fica atrás da cerca, num gramado na mesma grade da horta (2:1): os lados do gramado
 * seguem a cerca (1, 0,5) e a direção de fundo (1, −0,5), e as árvores ficam numa fila paralela à cerca.
 */
const ORCHARD_BACK: [number, number] = [620, 240];
const ORCHARD_DEPTH = 80;
const ORCHARD_LEN = 170;
const along = ([x, y]: [number, number], t: number, d: number): [number, number] => [x + t + d, y + t / 2 - d / 2];
const ORCHARD_FRONT = along(ORCHARD_BACK, 0, -ORCHARD_DEPTH);
const ORCHARD_ROW = (t: number) => along(ORCHARD_FRONT, t, ORCHARD_DEPTH / 2);
const ORCHARD = { bubble: [ORCHARD_ROW(80)[0], ORCHARD_ROW(80)[1] - 118] as const };

/** O pomar: dois cajueiros e uma mangueira num gramadinho. Tocar colhe quando tem caju. */
function Orchard({ ready, onTap }: { ready: boolean; onTap?: (el: Element) => void }) {
  const act = onTap && ((e: { currentTarget: Element }) => onTap(e.currentTarget));
  const lawn = [ORCHARD_FRONT, along(ORCHARD_FRONT, ORCHARD_LEN, 0), along(ORCHARD_BACK, ORCHARD_LEN, 0), ORCHARD_BACK];
  const [a, b, c] = [ORCHARD_ROW(22), ORCHARD_ROW(80), ORCHARD_ROW(140)];
  return (
    <g className={`orchard ${act ? 'station tap' : ''}`} data-station="pomar"
      {...(act && { role: 'button', tabIndex: 0, 'aria-label': ready ? 'Pomar: colher os cajus' : 'Pomar: dá cajus de novo amanhã', onClick: act,
        onKeyDown: (e: { key: string; preventDefault: () => void; currentTarget: Element }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap!(e.currentTarget); } } })}>
      <g>
        <polygon points={P(lawn)} fill="#8fbf4f" stroke={OUT} strokeWidth="2" strokeLinejoin="round" opacity=".9" />
        <CashewTree x={a[0]} y={a[1]} s={0.8} ripe={ready} />
        <MangoTree x={b[0]} y={b[1]} s={0.85} ripe={ready} />
        <CashewTree x={c[0]} y={c[1]} s={0.8} ripe={ready} />
        {act && <polygon points={P([along(ORCHARD_FRONT, 0, 0), along(ORCHARD_FRONT, ORCHARD_LEN, 0), [along(ORCHARD_BACK, ORCHARD_LEN, 0)[0], along(ORCHARD_BACK, ORCHARD_LEN, 0)[1] - 110], [ORCHARD_BACK[0], ORCHARD_BACK[1] - 110]])} fill="transparent" />}
      </g>
      {ready && (
        <g transform={`translate(${ORCHARD.bubble[0]} ${ORCHARD.bubble[1]})`}>
          <g className="station-bubble">
            <path d="M-26 -38 H26 A10 10 0 0 1 36 -28 V-12 A10 10 0 0 1 26 -2 H6 L0 6 L-6 -2 H-26 A10 10 0 0 1 -36 -12 V-28 A10 10 0 0 1 -26 -38 Z" fill="#4f8f3a" stroke={OUT} strokeWidth="2.5" />
            <g transform="translate(-16 -22) scale(1.3)" stroke={OUT}><HangingCashew x={0} y={0} color="#e23b2a" /></g>
            <text x="10" y="-13" textAnchor="middle" className="station-count">{PERKS.pomarAmount}</text>
          </g>
        </g>
      )}
    </g>
  );
}

function Goat({ x, y, flip, color, k = 1 }: { x: number; y: number; flip?: boolean; color: string; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -k : k} ${k})`}>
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

/** Casa de farinha: galpão aberto de telha, com o forno de tijolo e o tacho de cobre. */
const MILL: HouseSpec = {
  w: 66, d: 56, h: 46, ridge: 24, wall: '#c9a97a', side: '#b98a55', roof: '#c4512b', roofDark: '#a8401f', open: true, front: () => null,
};

function MillOven({ busy }: { busy: boolean }) {
  // Forno no meio do galpão: caixa de tijolo, com o tacho raso em cima e a boca do fogo na frente.
  const o = iso([0, 0], 14, 12);
  const [a, b, hh] = [36, 28, 18];
  const top = (x: number, y: number): [number, number] => [x, y - hh];
  const p0 = o, p1 = iso(o, a, 0), p2 = iso(o, a, b), p3 = iso(o, 0, b);
  return (
    <g>
      <polygon points={P([p0, p3, top(...p3), top(...p0)])} fill="#a4512e" />
      <polygon points={P([p0, p1, top(...p1), top(...p0)])} fill="#c8693f" />
      <polygon points={P([top(...p0), top(...p1), top(...p2), top(...p3)])} fill="#d77a4a" />
      <path d={`M${p0[0] + 8} ${p0[1] - 2} a6 6 0 0 1 12 -6 v8 z`} fill={busy ? '#ffb52e' : '#3b2414'} transform="translate(2 -4)" />
      <ellipse cx={(p0[0] + p2[0]) / 2} cy={(p0[1] + p2[1]) / 2 - hh - 1} rx="22" ry="11" fill="#c77a3a" />
      <ellipse cx={(p0[0] + p2[0]) / 2} cy={(p0[1] + p2[1]) / 2 - hh - 1} rx="16" ry="7" fill="#f4e6c0" strokeWidth="1.5" />
      <path d={`M${(p0[0] + p2[0]) / 2 + 4} ${(p0[1] + p2[1]) / 2 - hh - 2} l26 -20`} stroke="#8a5a2e" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

function Sacks() {
  return (
    <g strokeWidth="2">
      {[[-40, 2], [-26, 10]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M-10 0 C-12 -8 -10 -16 -6 -20 H6 C10 -16 12 -8 10 0 Z" fill="#f1e3c0" />
          <path d="M-6 -20 C-2 -24 2 -24 6 -20" fill="#e6cf98" />
        </g>
      ))}
    </g>
  );
}

/** Monte de mandioca esperando a vez, ao lado do galpão. */
function Roots() {
  return (
    <g transform="translate(62 -6)" strokeWidth="2">
      {[[-14, 0, -20], [0, -4, 10], [12, 2, -6], [-4, -10, 24], [8, -12, -14]].map(([x, y, r], i) => (
        <path key={i} d="M-12 0 C-8 -6 8 -6 12 -1 C8 3 -8 4 -12 0 Z" fill={i % 2 ? '#a8693a' : '#b97a45'} transform={`translate(${x} ${y}) rotate(${r})`} />
      ))}
    </g>
  );
}

/** Melhorias do fundo (atrás da cerca): casa de farinha (com fumaça enquanto tem fornada), pomar e cata-vento. */
export function BackImprovements({ has, millBusy = false, compact = false, orchardReady = false, onOrchard }: { has: readonly ImprovementId[]; millBusy?: boolean; compact?: boolean; orchardReady?: boolean; onOrchard?: (el: Element) => void }) {
  const [mx, my] = stationShift('farinha', compact);
  const own = new Set(has);
  return (
    <g>
      {own.has('pomar') && <Orchard ready={orchardReady} onTap={onOrchard} />}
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
        <g transform={`translate(${55 + mx} ${312 + my})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <IsoHouse spec={{ ...MILL, inside: <MillOven busy={millBusy} /> }} night={false} />
          {millBusy && <g className="smoke" fill="#e8e2d6" stroke="none" opacity=".85"><circle cx="-10" cy="-112" r="7" /><circle cx="-4" cy="-128" r="9" /></g>}
          <Sacks />
          <Roots />
        </g>
      )}
    </g>
  );
}

const SHED: HouseSpec = {
  w: 42, d: 30, h: 34, ridge: 14, wall: '#c99a5a', side: '#a87a40', roof: '#b98a55', roofDark: '#8a5a2e', open: true, front: () => null,
  inside: <g stroke={OUT} strokeWidth="2"><path d="M-4 -8 C2 -22 26 -28 32 -18 C36 -10 30 -4 20 -2 Z" fill="#e8c35a" /><path d="M12 -12 l8 -4 M24 -16 l8 -2" stroke="#c9a03a" /></g>,
};

/** Curral das cabras: cercado de três varas, porteira, telheiro com feno, cocho e as cabras. */
function Corral({ dx, dy }: { dx: number; dy: number }) {
  const B: [number, number] = [931 + dx, 428 + dy];
  const R = iso(B, 92, 0);
  const L = iso(B, 0, 92);
  const T = iso(B, 92, 92);
  const gate0 = iso(B, 0, 30);
  const gate1 = iso(B, 0, 62);
  const trough = iso(B, 40, 58);
  return (
    <g>
      <polygon points={P([B, R, T, L])} fill="#c99a5a" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
      <g fill="#b5844a">{([[-30, 0], [10, 12], [24, -10], [-8, -20]] as const).map(([x, y]) => <ellipse key={`${x}`} cx={B[0] + x} cy={B[1] - 46 + y} rx="6" ry="2.5" />)}</g>
      <Rails pts={[L, T, R]} h={28} rails={3} />
      <g transform={`translate(${T[0] - 6} ${T[1] + 40})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
        <IsoHouse spec={SHED} night={false} />
      </g>
      <g stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <polygon points={P([trough, iso(trough, 30, 0), iso(trough, 30, 10), iso(trough, 0, 10)])} fill="#8a5a2e" />
        <path d={`M${trough[0] + 4} ${trough[1] - 6} l22 -11`} stroke="#9cc24a" strokeWidth="4" />
      </g>
      <Goat x={B[0] - 46} y={B[1] - 30} color="#fff6e8" k={1.4} />
      <Goat x={B[0] - 2} y={B[1] - 20} flip color="#8a5a3a" k={1.4} />
      <Goat x={B[0] + 44} y={B[1] - 30} color="#d9c2a0" k={1.25} />
      <Rails pts={[L, gate1]} h={16} rails={2} />
      <Rails pts={[gate0, B, R]} h={16} rails={2} />
      {/* porteira: quadro com a trava em X */}
      <g stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <polygon points={P([[gate1[0], gate1[1] - 2], [gate0[0], gate0[1] - 2], [gate0[0], gate0[1] - 18], [gate1[0], gate1[1] - 18]])} fill="none" stroke="#a06a36" strokeWidth="4" />
        <path d={`M${gate1[0]} ${gate1[1] - 2} L${gate0[0]} ${gate0[1] - 18} M${gate1[0]} ${gate1[1] - 18} L${gate0[0]} ${gate0[1] - 2}`} stroke="#a06a36" strokeWidth="3" />
        {[gate0, gate1].map(([x, y]) => <rect key={x} x={x - 3.5} y={y - 26} width="7" height="28" fill="#a06a36" />)}
      </g>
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
        <g transform="translate(52 356)" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <ellipse cx="0" cy="0" rx="46" ry="23" fill="#000" opacity=".12" stroke="none" />
          {/* cisterna de placas: um cilindro na grade 2:1 (círculo do chão vira elipse com o dobro de largura) */}
          <path d="M-40 0 V-40 A40 20 0 0 1 40 -40 V0 A40 20 0 0 1 -40 0 Z" fill="#eeeadf" />
          <path d="M-40 -20 A40 20 0 0 0 40 -20" fill="none" stroke="#c9c2b0" strokeWidth="2" />
          {[-26, -9, 9, 26].map((x) => <path key={x} d={`M${x} ${Math.sqrt(1 - (x / 40) ** 2) * 20} V${-40 + Math.sqrt(1 - (x / 40) ** 2) * 20}`} stroke="#c9c2b0" strokeWidth="2" />)}
          <ellipse cx="0" cy="-40" rx="40" ry="20" fill="#dcd6c6" />
          <path d="M-30 -42 C-20 -56 20 -56 30 -42" fill="none" stroke="#c9c2b0" strokeWidth="2" />
          <ellipse cx="4" cy="-44" rx="10" ry="5" fill="#8a8f96" />
          <path d="M-40 -6 A40 20 0 0 0 40 -6" fill="none" stroke="#7cc3e8" strokeWidth="5" opacity=".7" />
          {/* torneira com lata embaixo */}
          <path d="M30 -10 h12 v8" fill="none" strokeWidth="4" stroke="#8a8f96" />
          <path d="M36 6 h12 l-1 10 h-10 Z" fill="#b8bec4" strokeWidth="2" />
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
      {own.has('curral') && <Corral dx={cx} dy={cy} />}
      {own.has('acude') && (
        <g>
          <ellipse cx="880" cy="560" rx="96" ry="48" fill="#4fa3c7" stroke={OUT} strokeWidth="3" />
          <ellipse cx="880" cy="556" rx="80" ry="38" fill="#6fc0e0" />
          <path d="M830 560 h30 M890 572 h36 M850 576 h20" stroke="#e8f8ff" strokeWidth="2.5" strokeLinecap="round" className="ripple" />
          <Duck x={850} y={562} delay={0} />
          <Duck x={912} y={570} delay={0.8} />
          {/* vitórias-régias (elipses 2:1), taboas e pedras da beira */}
          <g stroke={OUT} strokeWidth="1.8">
            {([[826, 540, 13, '#58b046'], [902, 548, 11, '#41a05a'], [868, 584, 12, '#82bb3a'], [934, 590, 9, '#58b046']] as const).map(([x, y, r, c]) => (
              <g key={`${x}`}><ellipse cx={x} cy={y} rx={r} ry={r / 2} fill={c} /><path d={`M${x} ${y} l${r * 0.8} ${-r * 0.2}`} stroke="#2c7a48" strokeWidth="1.5" /></g>
            ))}
            <g transform="translate(868 580)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-3.4" rx="2.4" ry="3.6" fill="#ff8ab8" transform={`rotate(${a})`} strokeWidth="1" />)}<circle r="1.8" fill="#ffd23f" stroke="none" /></g>
          </g>
          <g stroke={OUT} strokeWidth="2">
            {([[786, 572, 11, '#b9a58c'], [802, 588, 9, '#a89580'], [962, 538, 10, '#a89580'], [976, 556, 12, '#b9a58c'], [840, 606, 10, '#b9a58c']] as const).map(([x, y, r, c]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx={r} ry={r * 0.6} fill={c} />)}
          </g>
          <g stroke={OUT} strokeWidth="2" strokeLinejoin="round">
            {([[780, 560], [970, 574], [796, 544]] as const).map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                <path d="M-6 0 C-8 -14 -6 -24 -3 -32 C-2 -22 -2 -12 0 0 Z M0 0 C0 -16 2 -28 5 -38 C6 -26 5 -12 4 0 Z M6 0 C8 -10 10 -18 13 -24 C12 -14 10 -6 9 0 Z" fill={i % 2 ? '#41a05a' : '#58b046'} />
                <path d="M4 -40 V-52" stroke="#6e4426" strokeWidth="5" strokeLinecap="round" />
              </g>
            ))}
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
      {bushes.map(([x, y], i) => <Bush key={`b${x}${y}`} x={x} y={y} tone={(['leaf', 'deep', 'lime'] as const)[i % 3]} bloom={i % 2 ? '#ff6fa3' : undefined} />)}
    </g>
  );
}
