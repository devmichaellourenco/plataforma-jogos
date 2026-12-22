/**
 * A roça desenhada como cena: canteiros em perspectiva isométrica sobre um tabuleiro de terra,
 * céu que muda com a hora de Brasília, a casa, as melhorias, cerca, mandacaru, umbuzeiro e os bichos do terreiro.
 * A terra vai ficando verde conforme a roça cresce (`lush`).
 * Só desenha: quem diz o que tem em cada canteiro é a visão que veio do servidor.
 */
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, Ref } from 'react';
import { Bunting, Lantern, Sunflowers } from './Decor';
import { Bush, FarTrees, FlowerPatch, Tree } from './Flora';
import { ALL_PLOTS, CROP, MAX_PLOTS, PROBLEMS, ROCADO, SOILS, stageAt, type DecorId, type FestaId, type ImprovementId, type PlotView } from '../engine';
import { DECOR_AT, DECOR_BACK, DecorArt, FestaScene, SpotMarker } from './DecorArt';
import { CoinIcon, Growing, ProblemArt, RipeInField } from './art';
import { Butterflies, DirtPath, Dog, Fireflies, Wildflowers } from './Scenery';
import { BackImprovements, FrontImprovements, Greenery, House, mix } from './Homestead';
import { Stations, type Station, type StationId } from './Stations';

const OUT = '#3a120d';
export const TILE_W = 136;
export const TILE_H = 68;
const COLS = 6;
const OX = 398;
const OY = 282;

/** O roçado fica à direita, longe da casa: a cena dele começa `FIELD_DX` unidades depois da horta. */
export const FIELD_DX = 1600;
const R_COLS = 4;
const R_ROWS = ROCADO.plots / R_COLS;
const RX = FIELD_DX + 486;
const RY = 315;

/** Centro de um canteiro na cena (os do roçado vêm depois dos da horta). */
export function plotCenter(i: number): { x: number; y: number } {
  if (i >= MAX_PLOTS) {
    const j = i - MAX_PLOTS;
    const [c, r] = [j % R_COLS, Math.floor(j / R_COLS)];
    return { x: RX + ((c - r) * TILE_W) / 2, y: RY + ((c + r) * TILE_H) / 2 };
  }
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  return { x: OX + ((col - row) * TILE_W) / 2, y: OY + ((col + row) * TILE_H) / 2 };
}

/**
 * Cada canteiro é uma fileira de três pés, ao longo dos sulcos (de trás para a frente).
 * O desenho da planta tem a base em (50, 78); `at` põe essa base no ponto da fileira.
 */
const ROW: readonly [number, number][] = [[-28, -10], [0, 3], [28, 16]];
const at = ([dx, dy]: [number, number], s: number) => `translate(${dx - 50 * s} ${dy - 78 * s}) scale(${s})`;

/** Chão ainda sem canteiro: tufos de capim seco e pedrinhas, sempre no mesmo lugar para cada um. */
function RoughGround({ seed }: { seed: number }) {
  const r = (k: number) => (((seed + 1) * 9301 + k * 49297) % 233280) / 233280;
  const spots = [0, 1, 2].map((k) => [Math.round((r(k) - 0.5) * 70), Math.round((r(k + 7) - 0.5) * 30)] as const);
  return (
    <g aria-hidden="true">
      {spots.slice(0, 2).map(([x, y], k) => (
        <path key={k} d={`M${x - 7} ${y} L${x - 4} ${y - 11} L${x - 1} ${y - 2} L${x + 2} ${y - 13} L${x + 4} ${y - 1} L${x + 8} ${y - 9} L${x + 8} ${y} Z`}
          fill={k ? '#b39a3c' : '#a08a32'} stroke={OUT} strokeWidth="1.5" strokeLinejoin="round" />
      ))}
      <ellipse cx={spots[2]![0]} cy={spots[2]![1]} rx="5" ry="3" fill="#b9a58c" stroke={OUT} strokeWidth="1.5" />
    </g>
  );
}

const diamond = (w: number, h: number, dy = 0) => `0,${-h / 2 + dy} ${w / 2},${dy} 0,${h / 2 + dy} ${-w / 2},${dy}`;

/** Hora de Brasília (0 a 24, com fração). */
export const hourOf = (now: number) => (((now / 3_600_000 - 3) % 24) + 24) % 24;

type Phase = 'noite' | 'manha' | 'dia' | 'tarde';
export function phaseOf(hour: number): Phase {
  if (hour < 5 || hour >= 19) return 'noite';
  if (hour < 8) return 'manha';
  if (hour < 16) return 'dia';
  return 'tarde';
}

const SKY: Record<Phase, [string, string]> = {
  noite: ['#0c1a3c', '#2c3f74'],
  manha: ['#7da4df', '#ffc79a'],
  dia: ['#4eaeed', '#c9ecfb'],
  tarde: ['#e2734a', '#ffd88a'],
};

export type EffectKind = 'plant' | 'water' | 'hoe' | 'pick' | 'harvest' | 'pinch' | 'help' | 'nope' | 'buy' | 'bounty' | 'rare';
export interface Effect {
  id: number;
  plot: number;
  kind: EffectKind;
  /** Texto que sobe do canteiro ("+4 coentro"). */
  text?: string;
}

export interface SceneProps {
  plots: PlotView[];
  now: number;
  /** Canteiro à venda (só na sua roça). */
  forSale?: { price: number; level: number; can: boolean } | null;
  selected?: number | null;
  /** Visita: os canteiros mostram o que dá para ajudar e beliscar. */
  visiting?: boolean;
  /** Placa na cerca ("Roça de Ana"). */
  sign?: string;
  /** Casa (0 a 4), melhorias compradas e quanto a terra está verde (0 a 1). */
  house?: number;
  improvements?: readonly ImprovementId[];
  lush?: number;
  effects: Effect[];
  /** Tela estreita (celular): a câmera chega perto da roça e as etiquetas crescem. */
  compact?: boolean;
  /** viewBox da câmera (zoom e deslocamento); sem ele, a cena inteira. */
  viewBox?: string;
  /** Lugares da produção (galinheiro, curral, casa de farinha) e o toque neles (sem toque na visita). */
  stations?: readonly Station[];
  onStation?: (id: StationId, el: Element) => void;
  /** Enfeites postos em cada lugar da cena e a festa de agora. */
  decor?: readonly (DecorId | null)[];
  festa?: FestaId | null;
  /** Escolhendo lugar de enfeite: os lugares aparecem marcados e o toque avisa a página. */
  placing?: boolean;
  onSpot?: (spot: number) => void;
  /** Balões da produção com a palavra "Recolher" (até a pessoa recolher pela primeira vez). */
  stationHint?: boolean;
  /** Pomar com caju para colher hoje, e o toque nele (sem isto, visita: só desenho). */
  orchardReady?: boolean;
  onOrchard?: (el: Element) => void;
  /** Teclado: Enter ou espaço num canteiro. */
  onActivate?: (plot: number) => void;
  svgRef?: Ref<SVGSVGElement>;
  cursor?: string;
  /** Arrastar o dedo age nos canteiros (none) ou rola a página (pan-y). */
  touchAction?: CSSProperties['touchAction'];
  onPointerDown?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerLeave?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerCancel?: (e: ReactPointerEvent<SVGSVGElement>) => void;
}

/** Cerca de madeira de um ponto a outro: duas tábuas com luz em cima e mourões com topo claro. */
function Fence({ from, to, posts }: { from: [number, number]; to: [number, number]; posts: number }) {
  const pts = Array.from({ length: posts + 1 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / posts, from[1] + ((to[1] - from[1]) * i) / posts] as const);
  const rails = `M${from[0]} ${from[1] - 24} L${to[0]} ${to[1] - 24} M${from[0]} ${from[1] - 11} L${to[0]} ${to[1] - 11}`;
  return (
    <g className="fence" strokeLinecap="round" strokeLinejoin="round">
      <path d={rails} stroke={OUT} strokeWidth="9" fill="none" />
      <path d={rails} stroke="#9a6534" strokeWidth="5.5" fill="none" />
      <path d={rails} stroke="#c28a4e" strokeWidth="1.6" fill="none" transform="translate(0 -1.6)" />
      {pts.map(([x, y]) => (
        <g key={`${x}`} stroke={OUT} strokeWidth="2.5">
          <rect x={x - 5} y={y - 36} width="10" height="38" rx="2" fill="#a06a36" />
          <rect x={x - 5} y={y - 36} width="4" height="38" rx="2" fill="#c28a4e" stroke="none" opacity=".7" />
          <rect x={x - 6.5} y={y - 39} width="13" height="6" rx="2" fill="#b87f45" />
        </g>
      ))}
    </g>
  );
}

function Mandacaru({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="cactus" stroke={OUT} strokeWidth="3" strokeLinejoin="round" fill="#4f8f3a">
        <path d="M-10 0 V-86 a10 10 0 0 1 20 0 V0 Z" />
        <path d="M-10 -40 H-24 a7 7 0 0 1 -7 -7 V-66 a7 7 0 0 1 14 0 V-54 H-10" />
        <path d="M10 -52 H20 V-74 a7 7 0 0 1 14 0 V-52 a7 7 0 0 1 -7 7 H10" />
        <path d="M0 -80 V-6 M-24 -62 V-50 M27 -70 V-56" stroke="#3d7a2c" strokeWidth="2" fill="none" />
        <circle cx="0" cy="-97" r="5" fill="#ff5f8a" />
      </g>
    </g>
  );
}

function Chicken() {
  return (
    <g transform="translate(250 312)">
      <g className="chicken-walk">
        <g className="chicken" stroke={OUT} strokeWidth="2" strokeLinejoin="round">
          <path d="M-14 -14 C-14 -26 4 -28 10 -20 L14 -30 C22 -32 24 -22 18 -18 C20 -6 10 0 -2 0 C-12 0 -16 -6 -14 -14 Z" fill="#fff6e8" />
          <path d="M14 -30 L16 -36 L19 -31 L22 -35 L22 -29" fill="#e23b2a" strokeWidth="1.5" />
          <path d="M22 -25 L28 -23 L22 -21 Z" fill="#f2a524" strokeWidth="1.5" />
          <circle cx="18" cy="-26" r="1.3" fill={OUT} stroke="none" />
          <path d="M-14 -16 L-22 -22 L-18 -12 Z" fill="#e8dcc8" />
          <path d="M0 0 V6 M6 0 V6" stroke="#f2a524" />
        </g>
      </g>
    </g>
  );
}

function Lizard() {
  return (
    <g className="lizard-run">
      <g transform="translate(-60 580)" stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <path d="M-34 0 C-20 -2 -10 -6 0 -5 C10 -6 18 -4 22 -2 C18 0 10 2 0 2 C-10 4 -20 2 -34 0 Z" fill="#8f7a4a" />
        <path d="M-8 -4 L-12 -10 M-8 2 L-12 8 M10 -4 L14 -10 M10 2 L14 8" strokeWidth="2.5" />
        <circle cx="17" cy="-3" r="1" fill={OUT} />
      </g>
    </g>
  );
}

function Bird() {
  return (
    <g className="bird-glide">
      <g transform="translate(-80 90)" stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <g className="bird-flap">
          <path d="M-26 -2 C-14 -12 -6 -8 0 0 C6 -8 14 -12 26 -2 C14 -4 6 -2 0 4 C-6 -2 -14 -4 -26 -2 Z" fill="#5a3b28" />
        </g>
      </g>
    </g>
  );
}

function Cloud({ x, y, s, cls }: { x: number; y: number; s: number; cls: string }) {
  return (
    <g className={cls}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity=".9">
        <ellipse cx="0" cy="0" rx="40" ry="16" /><ellipse cx="-20" cy="-10" rx="22" ry="16" /><ellipse cx="16" cy="-14" rx="26" ry="18" />
      </g>
    </g>
  );
}

/** Serras no horizonte. Passam das bordas para a tela cheia mostrar mais serra dos lados. */
const RIDGE = (() => {
  const side = (from: number) => Array.from({ length: 30 }, (_, i) => {
    const x = from + i * 100;
    return `L${x} ${Math.round(190 + 26 * Math.sin(x / 137) + 10 * Math.cos(x / 53))}`;
  }).join(' ');
  return `M-3000 200 ${side(-3000)} L0 216 L70 176 L150 200 L250 152 L350 196 L460 164 L560 204 L680 142 L790 190 L880 162 L1000 200 ${side(1100)}`;
})();

/** Quanto o horizonte sobe em relação ao desenho original dos morros. */
const HORIZON_UP = 72;

function Sky({ hour, lush }: { hour: number; lush: number }) {
  const phase = phaseOf(hour);
  const [top, bottom] = SKY[phase];
  const night = phase === 'noite';
  // Sol das 5h às 19h, lua das 19h às 5h, num arco.
  const p = night ? ((hour - 19 + 24) % 24) / 10 : (hour - 5) / 14;
  const cx = 90 + p * 820;
  const cy = 190 - HORIZON_UP - Math.sin(p * Math.PI) * 75;
  return (
    <>
      <defs>
        <linearGradient id="sertao-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} />
        </linearGradient>
        <linearGradient id="sertao-plain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix('#b3d468', '#8cd656', lush)} /><stop offset="1" stopColor={mix('#a3c463', '#7fcb55', lush)} />
        </linearGradient>
      </defs>
      <rect x="-3000" y="-3000" width="7000" height="3240" fill={top} />
      <rect width="1000" height="240" fill="url(#sertao-sky)" />
      <rect x="-3000" width="3000" height="240" fill="url(#sertao-sky)" /><rect x="1000" width="3000" height="240" fill="url(#sertao-sky)" />
      {night && (
        <g className="stars" fill="#fff">
          {[[60, 40], [140, 90], [230, 30], [320, 70], [420, 24], [520, 60], [610, 34], [700, 84], [790, 30], [880, 64], [950, 26], [180, 140], [660, 130]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 1.6 : 2.4} style={{ animationDelay: `${(i % 5) * 0.6}s` }} />
          ))}
        </g>
      )}
      {[0, FIELD_DX].map((dx) => (
        <g key={dx} transform={`translate(${dx} 0)`}>
      {night
        ? <g stroke={OUT} strokeWidth="3"><circle cx={cx} cy={cy} r="22" fill="#f4f1d0" /><circle cx={cx - 7} cy={cy - 5} r="4" fill="#d9d5ae" strokeWidth="0" /></g>
        : (
          <g transform={`translate(${cx} ${cy})`}>
            <g className="sun-rays" stroke="#ffcf3a" strokeWidth="4" strokeLinecap="round">
              {Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 -38 V-48" transform={`rotate(${i * 36})`} />)}
            </g>
            <circle r="28" fill={phase === 'dia' ? '#ffd84a' : '#ffb347'} stroke={OUT} strokeWidth="3" />
          </g>
        )}
      <Cloud x={160} y={70} s={1} cls="cloud c1" />
      <Cloud x={520} y={46} s={0.8} cls="cloud c2" />
      <Cloud x={820} y={100} s={1.1} cls="cloud c3" />
        </g>
      ))}
      {!night && <Bird />}
      {/* O horizonte fica acima da casa, da cerca e das árvores: tudo o que está no chão pisa no gramado, não no morro. */}
      <g transform={`translate(0 ${-HORIZON_UP})`}>
        <path d={`${RIDGE} V260 H-3000 Z`} fill={mix('#8f9c5c', '#62a65c', lush)} />
        <path d={RIDGE} fill="none" stroke={OUT} strokeWidth="3" strokeLinejoin="round" />
        <path d="M-3000 230 L0 232 L120 214 L260 226 L420 208 L600 228 L760 212 L1000 230 L4000 230 V250 H-3000 Z" fill={mix('#aebb68', '#8fd066', lush)} />
        <FarTrees from={-600} to={3000} y={228} back={mix('#6c9154', '#3f9650', lush)} front={mix('#86a85e', '#58b058', lush)} />
      </g>
      <rect x="-3000" y={232 - HORIZON_UP} width="7000" height={368 + HORIZON_UP} fill="url(#sertao-plain)" />
      <rect x="-3000" y="599" width="7000" height="3000" fill={mix('#a3c463', '#7fcb55', lush)} />
    </>
  );
}

// Cantos do tabuleiro de terra (um pouco maior que os canteiros).
const GRID_TOP: [number, number] = [OX, OY - TILE_H / 2];
const GRID_RIGHT: [number, number] = [OX + (5 * TILE_W) / 2 + TILE_W / 2, OY + (5 * TILE_H) / 2];
const GRID_BOTTOM: [number, number] = [OX + (3 * TILE_W) / 2, OY + (7 * TILE_H) / 2 + TILE_H / 2];
const GRID_LEFT: [number, number] = [OX - (2 * TILE_W) / 2 - TILE_W / 2, OY + (2 * TILE_H) / 2];
const CENTER: [number, number] = [(GRID_TOP[0] + GRID_BOTTOM[0] + GRID_LEFT[0] + GRID_RIGHT[0]) / 4, (GRID_TOP[1] + GRID_BOTTOM[1] + GRID_LEFT[1] + GRID_RIGHT[1]) / 4];
const grow = ([x, y]: [number, number], k = 1.13): [number, number] => [CENTER[0] + (x - CENTER[0]) * k, CENTER[1] + (y - CENTER[1]) * k];
const [PT, PR, PB, PL] = [grow(GRID_TOP), grow(GRID_RIGHT), grow(GRID_BOTTOM), grow(GRID_LEFT)];
/**
 * Gramado: o chão verde em volta de tudo (casa, canteiros, galinheiro, curral). Manchas claras e escuras,
 * em elipses 2:1, dão volume sem textura. Não tem borda: o verde é o mesmo do campo em volta (a cor vem do céu/chão em Sky).
 */
const LAWN_SPOTS: readonly [number, number, number, boolean][] = [
  [90, 470, 70, true], [300, 620, 90, false], [700, 610, 80, true], [960, 440, 60, false], [-10, 360, 50, false],
  [520, 640, 60, true], [930, 300, 70, true], [180, 560, 50, false], [820, 520, 44, false],
];
function Lawn({ dx = 0 }: { dx?: number }) {
  return (
    <g aria-hidden="true" transform={`translate(${dx} 0)`}>
      {LAWN_SPOTS.map(([x, y, r, light], i) => <ellipse key={i} cx={x} cy={y} rx={r} ry={r / 2} fill={light ? '#f4ffb0' : '#1f6a22'} opacity={light ? 0.16 : 0.09} />)}
    </g>
  );
}

/** Terreiro de chão batido: uma faixa de terra em volta dos canteiros, na mesma grade 2:1. */
function DirtBand({ corners }: { corners: readonly (readonly [number, number])[] }) {
  const pts = corners.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <g aria-hidden="true" strokeLinejoin="round">
      <polygon points={pts} fill="#b98550" stroke="#b98550" strokeWidth="62" />
      <polygon points={pts} fill="#e2b578" stroke="#e2b578" strokeWidth="56" />
      <polygon points={pts} fill="none" stroke="#d6a466" strokeWidth="2" strokeDasharray="3 14" strokeLinecap="round" transform="translate(0 16)" />
    </g>
  );
}

/** Chão da horta: gramado, terreiro em volta dos canteiros e o pátio de terra na frente da casa. */
function Yard() {
  return (
    <g aria-hidden="true">
      <Lawn />
      <ellipse cx="262" cy="322" rx="172" ry="60" fill="#e2b578" stroke="#b98550" strokeWidth="3" />
      <DirtBand corners={[PT, PR, PB, PL]} />
      <ellipse cx="262" cy="322" rx="169" ry="57" fill="#e2b578" />
    </g>
  );
}

/** Árvores do fundo e das beiradas: ficam atrás da casa e da cerca, sem cobrir canteiro nem botão. */
function Grove() {
  return (
    <g>
      <Tree x={-80} y={300} s={1.25} kind="wide" tone="deep" />
      <Tree x={20} y={262} s={1.05} kind="round" tone="lime" fruit="#ff9a2e" />
      <Tree x={500} y={212} s={0.85} kind="tall" tone="deep" />
      <Tree x={830} y={252} s={1.25} kind="wide" tone="leaf" />
      <Tree x={1060} y={300} s={1.2} kind="round" tone="deep" flip />
      <Tree x={1130} y={430} s={1.3} kind="wide" tone="leaf" />
      <Tree x={-120} y={470} s={1.3} kind="round" tone="leaf" flip />
    </g>
  );
}

const PATCHES: readonly [number, number, readonly string[], 'leaf' | 'deep' | 'lime'][] = [
  [200, 508, ['#ff6fa3', '#fff3d6'], 'leaf'], [30, 466, ['#fff3d6', '#ffd23f'], 'lime'],
  [470, 596, ['#ff8a3a', '#ff6fa3'], 'leaf'], [-24, 384, ['#e23b2a', '#fff3d6'], 'leaf'],
];
/** Arbustos e canteirinhos de flores da frente. As flores aumentam conforme a terra melhora. */
function Undergrowth({ lush }: { lush: number }) {
  return (
    <g>
      <Bush x={1010} y={372} tone="lime" bloom="#fff3d6" />
      <Bush x={-36} y={540} s={1.2} tone="deep" bloom="#ff6fa3" />
      <Bush x={300} y={636} s={1.2} tone="leaf" />
      <Bush x={560} y={640} s={1.1} tone="lime" bloom="#ffd23f" />
      <Bush x={760} y={640} s={1.2} tone="deep" />
      {PATCHES.slice(0, 3 + Math.round(lush * 3)).map(([x, y, colors, tone]) => <FlowerPatch key={`${x}${y}`} x={x} y={y} colors={colors} tone={tone} />)}
    </g>
  );
}

/** Os canteiros ficam rente ao chão do terreiro, com uma beirada de pedras em vez de um bloco levantado. */
function Plateau({ corners = [PT, PR, PB, PL] }: { corners?: readonly [number, number][] }) {
  const [T, R, B, L] = corners as [[number, number], [number, number], [number, number], [number, number]];
  const pts = (list: [number, number][]) => list.map(([x, y]) => `${x},${y}`).join(' ');
  const edge = [L, B, R] as const;
  const stones: [number, number][] = [];
  for (let s = 0; s < 2; s++) {
    const [a, b] = [edge[s]!, edge[s + 1]!];
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 22);
    for (let i = 0; i <= n; i++) stones.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n + 3]);
  }
  return (
    <g stroke={OUT} strokeLinejoin="round">
      <polygon points={pts([T, R, B, L])} fill="#c06532" strokeWidth="3" />
      <polygon points={pts([T, R, B, L])} fill="url(#sertao-dots)" stroke="none" />
      <g fill="#b9a58c" strokeWidth="1.5">
        {stones.map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={i % 3 ? 9 : 11} ry={i % 3 ? 5 : 6} fill={i % 2 ? '#b9a58c' : '#a89580'} />)}
      </g>
    </g>
  );
}

/** Cantos do roçado (um pouco maior que os canteiros), na mesma grade 2:1 da horta. */
const ROCADO_CORNERS = (() => {
  const o: [number, number] = [RX, RY];
  const [W, H, C, R] = [TILE_W, TILE_H, R_COLS, R_ROWS];
  const top: [number, number] = [o[0], o[1] - H / 2];
  const right: [number, number] = [o[0] + ((C - 1) * W) / 2 + W / 2, o[1] + ((C - 1) * H) / 2];
  const bottom: [number, number] = [o[0] + ((C - R) * W) / 2, o[1] + ((C + R - 2) * H) / 2 + H / 2];
  const left: [number, number] = [o[0] - ((R - 1) * W) / 2 - W / 2, o[1] + ((R - 1) * H) / 2];
  const c: [number, number] = [(top[0] + bottom[0] + left[0] + right[0]) / 4, (top[1] + bottom[1] + left[1] + right[1]) / 4];
  const g = ([x, y]: [number, number]): [number, number] => [c[0] + (x - c[0]) * 1.13, c[1] + (y - c[1]) * 1.13];
  return [g(top), g(right), g(bottom), g(left)] as const;
})();

/**
 * O roçado: chão batido próprio, cerca no fundo, uma palhoça de descanso, umbuzeiro e mandacarus.
 * Sem compra, a terra aparece bruta e a placa diz o preço.
 */
function Rocado({ owned, sign }: { owned: boolean; sign?: string }) {
  const [T, R, B, L] = ROCADO_CORNERS;
  const d = FIELD_DX;
  return (
    <g>
      <Lawn dx={d} />
      <Tree x={d + 120} y={272} s={1.2} kind="wide" tone="deep" />
      <Tree x={d + 300} y={236} s={0.95} kind="round" tone="lime" fruit="#ff9a2e" />
      <Tree x={d + 720} y={238} s={0.9} kind="tall" tone="deep" />
      <Tree x={d + 1040} y={330} s={1.25} kind="round" tone="leaf" flip />
      <DirtBand corners={[T, R, B, L]} />
      <Fence from={[T[0], T[1] - 6]} to={[R[0] + 6, R[1]]} posts={6} />
      <Fence from={[L[0] - 6, L[1]]} to={[T[0], T[1] - 6]} posts={4} />
      {/* palhoça: quatro esteios e telhado de palha, na grade 2:1 */}
      <g transform={`translate(${d + 70} 470)`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
        <polygon points="0,0 60,-30 120,0 60,30" fill="#d9a563" />
        {([[6, -2], [60, -28], [114, -2], [60, 26]] as const).map(([x, y]) => <rect key={`${x}${y}`} x={x - 3} y={y - 52} width="6" height="52" fill="#8a5a2e" />)}
        <polygon points="-14,-50 60,-90 134,-50 60,-12" fill="#e8c46a" />
        <path d="M-14 -50 L60 -12 L134 -50" fill="none" />
        <path d="M10 -52 L60 -78 M30 -44 L80 -70 M50 -36 L100 -62" stroke="#c9a24e" strokeWidth="2" fill="none" />
        <g transform="translate(40 18)"><ellipse rx="14" ry="7" fill="#9b8466" /><ellipse cy="-6" rx="14" ry="7" fill="#b89a74" /></g>
      </g>
      {/* rolos de feno e cocho d'água: o roçado é lugar de trabalho, não fica pelado */}
      <g transform={`translate(${d + 250} 330)`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
        <ellipse cx="14" cy="6" rx="50" ry="25" fill="#000" opacity=".12" stroke="none" />
        {([[-16, 0], [22, 8], [4, -22]] as const).map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M-20 -22 H14 A8 12 0 0 1 14 2 H-20 A8 12 0 0 1 -20 -22 Z" fill="#e8c35a" />
            <ellipse cx="14" cy="-10" rx="8" ry="12" fill="#f0d98a" />
            <path d="M14 -10 m-4 0 a4 6 0 1 0 8 0 a4 6 0 1 0 -8 0 M-12 -22 a8 12 0 0 0 0 24 M-2 -22 a8 12 0 0 0 0 24" fill="none" stroke="#c9a03a" strokeWidth="1.8" />
          </g>
        ))}
      </g>
      <g transform={`translate(${d + 860} 506)`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
        <ellipse cx="4" cy="6" rx="46" ry="23" fill="#000" opacity=".12" stroke="none" />
        <polygon points="-36,-6 0,-24 36,-6 0,12" fill="#a06a36" />
        <polygon points="-36,-6 0,12 0,22 -36,4" fill="#8a5a2e" /><polygon points="36,-6 0,12 0,22 36,4" fill="#6e4426" />
        <polygon points="-28,-6 0,-20 28,-6 0,8" fill="#6fc0e0" />
        <path d="M-12 -6 h10 M2 -2 h12" stroke="#e8f8ff" strokeWidth="2" strokeLinecap="round" className="ripple" />
      </g>
      <Fence from={[R[0] + 6, R[1]]} to={[R[0] - 96, R[1] + 54]} posts={2} />
      <Mandacaru x={d + 965} y={585} s={1} />
      <Mandacaru x={d + 40} y={600} s={0.85} />
      <Tree x={d + 880} y={300} s={1.2} kind="wide" tone="leaf" />
      <Bush x={d + 250} y={610} s={1.2} tone="deep" bloom="#ff6fa3" />
      <Bush x={d + 960} y={440} tone="lime" />
      <Bush x={d + 700} y={640} s={1.1} tone="leaf" bloom="#ffd23f" />
      <FlowerPatch x={d + 250} y={420} colors={['#ffd23f', '#fff3d6']} tone="lime" />
      <FlowerPatch x={d + 820} y={560} colors={['#b26ae0', '#ff6fa3']} tone="deep" />
      <FlowerPatch x={d + 520} y={650} colors={['#ff8a3a', '#fff3d6']} />
      <Plateau corners={[T, R, B, L]} />
      <g transform={`translate(${T[0] + 80} ${T[1] - 4})`} stroke={OUT} strokeWidth="2.5">
        <rect x="-4" y="-6" width="8" height="40" fill="#8a5a2e" />
        <rect x="-74" y="-44" width="148" height="38" rx="6" fill="#e0b27a" />
        <text y="-19" textAnchor="middle" className="sign-text" fill={OUT} stroke="none">{sign ?? (owned ? 'Roçado' : `Roçado · nível ${ROCADO.level}`)}</text>
      </g>
    </g>
  );
}

function Sparkles() {
  return (
    <g className="sparkles" fill="#fff6b0" stroke={OUT} strokeWidth="1.2">
      {([[-34, -50], [30, -64], [36, -24]] as const).map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2} Z`} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
    </g>
  );
}

const timeLeft = (ms: number) => {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 60) return `${s}s`;
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h}h${String(min % 60).padStart(2, '0')}` : `${h}h`;
};

function Pill({ text, y, tone = 'cream', k = 1 }: { text: string; y: number; tone?: 'cream' | 'green' | 'yellow'; k?: number }) {
  const w = Math.max(40, text.length * 8 + 14);
  const fill = tone === 'green' ? '#4f8f3a' : tone === 'yellow' ? '#ffc233' : '#fff6e0';
  return (
    <g transform={`translate(0 ${y}) scale(${k})`} className="pill">
      <rect x={-w / 2} y="-10" width={w} height="20" rx="10" fill={fill} stroke={OUT} strokeWidth="2" />
      <text y="5" textAnchor="middle" fill={tone === 'green' ? '#fff' : OUT}>{text}</text>
    </g>
  );
}

function ProgressRing({ value, y, k = 1 }: { value: number; y: number; k?: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <g transform={`translate(0 ${y}) scale(${k})`} className="grow-ring">
      <circle r="10" fill="#fff6e0" stroke={OUT} strokeWidth="2" />
      <circle r="6" fill="none" stroke="#e3d3b0" strokeWidth="4" />
      <circle r="6" fill="none" stroke="#5c9e40" strokeWidth="4" pathLength={100} strokeDasharray={`${v * 100} 100`} transform="rotate(-90)" />
    </g>
  );
}

/** Os efeitos de uma ação, no lugar do canteiro. */
/** Marcas da terra melhorada: palha da terra adubada; no massapê, palha e um brilho úmido. */
function SoilMarks({ tier }: { tier: number }) {
  const straw: [number, number, number][] = [[-38, -2, 20], [-10, -14, -30], [22, 4, 10], [40, -8, -20], [-20, 12, 35], [6, 18, -10]];
  return (
    <g pointerEvents="none">
      <g stroke="#e8c46a" strokeWidth="2.2" strokeLinecap="round" opacity=".85">
        {straw.map(([x, y, r]) => <path key={`${x}${y}`} d="M-5 0 H5" transform={`translate(${x} ${y}) rotate(${r})`} />)}
      </g>
      {tier >= 2 && (
        <g fill="#fff" opacity=".18" stroke="none">
          <ellipse cx="-24" cy="-8" rx="14" ry="5" /><ellipse cx="26" cy="10" rx="12" ry="4" />
        </g>
      )}
    </g>
  );
}

function EffectArt({ kind }: { kind: EffectKind }) {
  switch (kind) {
    case 'plant':
      return <g className="fx-fall" fill="#f4d7a1" stroke={OUT} strokeWidth="1.5">{[-10, 0, 10].map((x, i) => <ellipse key={x} cx={x} cy={-4} rx="3" ry="4" style={{ animationDelay: `${i * 0.08}s` }} />)}</g>;
    case 'water':
      return (
        <g>
          <g transform="translate(-46 -86)"><g className="fx-can"><image href={WATER_CAN} width="44" height="44" /></g></g>
          <g className="fx-drops" fill="#8fd4f5" stroke="#2f7fa8" strokeWidth="1">{[-14, -4, 6, 16].map((x, i) => <path key={x} d={`M${x} -40 c-3 5 -4 7 -4 9 a4 4 0 0 0 8 0 c0 -2 -1 -4 -4 -9 Z`} style={{ animationDelay: `${i * 0.1}s` }} />)}</g>
        </g>
      );
    case 'hoe':
      return <g className="fx-scatter" fill="#9a9a2a" stroke={OUT} strokeWidth="1.5">{[-1, 1, -0.5, 0.6].map((d, i) => <path key={i} d="M-3 0 L0 -14 L3 0 Z" style={{ '--dx': `${d * 50}px`, animationDelay: `${i * 0.05}s` } as CSSProperties} />)}</g>;
    case 'pick':
      return <g className="fx-up" stroke={OUT} strokeWidth="1.5">{[0, 1, 2].map((i) => <circle key={i} cx={-6 + i * 6} cy={-30 - (i % 2) * 2} r="4" fill="#8bd24a" />)}</g>;
    case 'harvest':
    case 'pinch':
    case 'buy':
    case 'help':
      return (
        <g className="fx-burst" fill={kind === 'help' ? '#ff8aa0' : '#ffe15a'} stroke={OUT} strokeWidth="1.5">
          {Array.from({ length: 8 }, (_, i) => <circle key={i} r="4" style={{ '--a': `${i * 45}deg` } as CSSProperties} />)}
        </g>
      );
    case 'bounty':
      return (
        <g>
          <circle className="fx-ring" r="30" fill="none" stroke="#ffd23a" strokeWidth="6" />
          <g className="fx-burst big" fill="#ffd23a" stroke={OUT} strokeWidth="1.5">
            {Array.from({ length: 14 }, (_, i) => <circle key={i} r={i % 2 ? 4 : 6} style={{ '--a': `${i * (360 / 14)}deg` } as CSSProperties} />)}
          </g>
        </g>
      );
    case 'rare':
      return (
        <g className="fx-stars" fill="#fff6a8" stroke="#c98a00" strokeWidth="1.5" strokeLinejoin="round">
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d="M0 -9 L2.6 -2.6 L9 0 L2.6 2.6 L0 9 L-2.6 2.6 L-9 0 L-2.6 -2.6 Z" style={{ '--a': `${i * (360 / 7)}deg`, animationDelay: `${i * 0.05}s` } as CSSProperties} />
          ))}
        </g>
      );
    default:
      return null;
  }
}

const WATER_CAN = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g stroke="#3a120d" stroke-width="2" stroke-linejoin="round"><path fill="#4fa3c7" d="M7 13 H21 L20 27 H8 Z"/><path fill="none" d="M10 13 C10 7 18 7 18 13"/><path fill="#4fa3c7" d="M21 16 L29 9 L30 11 L22 21 Z"/></g></svg>')}`;

/**
 * A noite: um véu azul leve sobre o fundo e dois lampiões nos cantos da cerca, que deixam o
 * terreiro numa luz quente. Os canteiros vêm depois, sem véu, para mato e lagarta ficarem claros.
 */
function NightLight() {
  const mid: [number, number] = [(PT[0] + PB[0]) / 2, (PT[1] + PB[1]) / 2];
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id="sertao-lamp">
          <stop offset="0" stopColor="#ffd56a" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffd56a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="-3000" y="-3000" width="7000" height="7000" fill="#0a1638" opacity=".26" />
      <ellipse cx={mid[0]} cy={mid[1]} rx="380" ry="190" fill="url(#sertao-lamp)" opacity=".6" />
      {[[PL[0] - 14, PL[1] + 4], [PR[0] + 14, PR[1] + 4]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle cy="-66" r="60" fill="url(#sertao-lamp)" className="lamp-glow" />
          <rect x="-3" y="-56" width="6" height="56" fill="#5a3a1e" stroke={OUT} strokeWidth="2" />
          <path d="M-9 -60 h18 l-3 -18 h-12 z" fill="#ffd56a" className="window-lit" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M-11 -78 h22 l-11 -8 z" fill="#3b2414" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      ))}
    </g>
  );
}

/** A cena inteira. Os canteiros levam `data-plot` para a tela saber onde o dedo ou o mouse está. */
export function Scene({ plots, now, forSale, selected, visiting, sign, house = 0, improvements = [], lush = 0, effects, compact, viewBox, stations = [], onStation, stationHint = false, decor = [], festa = null, placing = false, onSpot, orchardReady = false, onOrchard, onActivate, svgRef, cursor, touchAction = 'pan-y', ...handlers }: SceneProps) {
  const hour = hourOf(now);
  const night = phaseOf(hour) === 'noite';
  const k = compact ? 1.5 : 1;
  const shaking = new Set(effects.filter((e) => e.kind === 'nope').map((e) => e.plot));
  const keys = (i: number) => ({
    tabIndex: 0, role: 'button',
    onKeyDown: (e: ReactKeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onActivate?.(i);
    },
  });
  return (
    <svg ref={svgRef} viewBox={viewBox ?? (compact ? "80 110 800 490" : "0 30 1000 570")} className={`scene-svg ${night ? 'is-night' : ''}`} role="group" aria-label={sign ?? 'Sua roça'}
      style={{ cursor, touchAction }} {...handlers}>
      <defs>
        <pattern id="sertao-dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.6" fill="#e39a5f" /><circle cx="15" cy="13" r="1.2" fill="#a9552a" />
        </pattern>
      </defs>
      <Sky hour={hour} lush={lush} />
      <Yard />
      <Grove />
      {DECOR_BACK.map((i) => decor[i] && <g key={i} transform={`translate(${DECOR_AT[i]![0]} ${DECOR_AT[i]![1]})`} aria-hidden="true"><DecorArt id={decor[i]!} night={night} /></g>)}
      <DirtPath />
      <BackImprovements has={improvements} millBusy={stations.some((x) => x.id === 'farinha' && x.busy)} compact={compact} orchardReady={orchardReady} onOrchard={onOrchard} />
      <House tier={house} night={night} />
      <Chicken />
      <Fence from={[PT[0], PT[1] - 6]} to={[PR[0] + 6, PR[1]]} posts={8} />
      <Plateau />
      {sign && (
        <g transform={`translate(${PT[0] + 70} ${PT[1] - 8})`} stroke={OUT} strokeWidth="2.5">
          <rect x="-4" y="-6" width="8" height="40" fill="#8a5a2e" />
          <rect x="-80" y="-44" width="160" height="38" rx="6" fill="#e0b27a" />
          <text y="-19" textAnchor="middle" className="sign-text" fill={OUT} stroke="none">{sign}</text>
        </g>
      )}
      <Greenery lush={lush} />
      <Wildflowers />
      <Undergrowth lush={lush} />
      {festa && <FestaScene id={festa} night={night} />}
      <Bunting from={[PT[0], PT[1] - 6]} to={[PR[0] + 6, PR[1]]} />
      <Lantern x={116} y={468} night={night} />
      <Sunflowers />
      <Dog x={compact ? 290 : 372} y={compact ? 528 : 588} />
      <FrontImprovements has={improvements} compact={compact} />
      {/* No computador o mandacaru fica abaixo do curral, longe da placa e da cerca. */}
      <Mandacaru x={compact ? 920 : 985} y={compact ? 470 : 578} s={1.1} />
      <Mandacaru x={70} y={520} s={0.8} />
      <g fill="#a9a29a" stroke={OUT} strokeWidth="2">
        {!improvements.includes('acude') && <ellipse cx="860" cy="545" rx="16" ry="9" />}
        <ellipse cx="180" cy="430" rx="11" ry="7" />
        {!improvements.includes('curral') && <ellipse cx="960" cy="330" rx="12" ry="7" />}
      </g>
      <Stations stations={stations} onStation={onStation} compact={compact} hint={stationHint && !!onStation} />
      {/* Enfeites da frente: depois do curral e do galinheiro, para não ficarem escondidos atrás deles. */}
      {DECOR_AT.map(([x, y], i) => !DECOR_BACK.includes(i) && decor[i] && <g key={i} transform={`translate(${x} ${y})`} aria-hidden="true"><DecorArt id={decor[i]!} night={night} /></g>)}
      <Rocado owned={plots.length > MAX_PLOTS} sign={sign && plots.length > MAX_PLOTS ? `Roçado de ${sign.replace(/^Roça de /, '')}` : undefined} />
      {night && <NightLight />}

      {/* Etiquetas por cima de todos os canteiros (o da frente não cobre a do de trás). */}
      {Array.from({ length: ALL_PLOTS }, (_, i) => {
        const { x, y } = plotCenter(i);
        const plot = plots[i];
        if (!plot) {
          const sale = !visiting && forSale && i === plots.length && i < MAX_PLOTS;
          return (
            <g key={i} transform={`translate(${x} ${y})`} data-plot={sale ? i : undefined} className={sale ? 'iso-plot for-sale' : 'iso-plot locked'}
              {...(sale ? { ...keys(i), 'aria-label': `Canteiro à venda: ${forSale.price} tostões, a partir do nível ${forSale.level}` } : { 'aria-hidden': true })}>
              <polygon points={diamond(TILE_W - 10, TILE_H - 5)} fill={sale ? '#d98a4f' : 'none'} stroke={sale ? OUT : '#a9552a'} strokeWidth={sale ? 2 : 1.5} strokeDasharray={sale ? '6 5' : '3 6'} />
              {!sale && <RoughGround seed={i} />}
              {sale && (
                <g>
                  <g transform="translate(0 -6)" stroke={OUT} strokeWidth="2">
                    <rect x="-3" y="-30" width="6" height="30" fill="#8a5a2e" />
                    <rect x="-30" y="-50" width="60" height="24" rx="4" fill={forSale.can ? '#ffe9a8' : '#e0c9a0'} />
                  </g>
                  <foreignObject x="-30" y="-56" width="60" height="24" pointerEvents="none">
                    <div className="sale-price"><CoinIcon size={13} />{forSale.price}</div>
                  </foreignObject>
                </g>
              )}
            </g>
          );
        }
        const stage = plot.crop ? stageAt(plot.plantedAt, plot.readyAt, now) : 0;
        const ripe = !!plot.crop && stage === 3;
        const dry = plot.problems.includes('seca');
        const pinch = visiting && ripe && plot.canPinch;
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g data-plot={i} data-empty={plot.crop ? undefined : ''} data-problem={!ripe && plot.problems.length ? '' : undefined} className={`iso-plot ${selected === i ? 'selected' : ''} ${ripe ? 'ripe' : ''} ${shaking.has(i) ? 'shake' : ''}`} {...keys(i)}
              aria-label={!plot.crop ? `Canteiro ${i + 1}, vazio` : `${CROP[plot.crop].name}, ${ripe ? (visiting ? (pinch ? 'madura, dá para beliscar' : 'madura') : 'madura, pronta para colher') : `pronta em ${timeLeft(plot.readyAt - now)}`}${!ripe && plot.problems.length ? `, com ${plot.problems.map((p) => PROBLEMS[p].name.toLowerCase()).join(' e ')}` : ''}`}>
              <polygon points={diamond(TILE_W - 8, TILE_H - 4)} fill={dry ? '#b8783f' : SOILS[plot.soil]?.color ?? SOILS[0]!.color} stroke="#7a3d1c" strokeWidth="2" className="soil" />
              <g stroke={dry ? '#8e5426' : plot.soil ? '#2e170e' : '#6a3214'} strokeWidth="2" strokeLinecap="round">
                {[-0.5, 0, 0.5].map((k) => <path key={k} d={`M${-TILE_W / 4 + k * 30} ${-TILE_H / 4 + k * 15 + 4} l${TILE_W / 4} ${TILE_H / 4}`} transform="translate(-6 -4)" />)}
              </g>
              <path d={`M${-(TILE_W - 8) / 2 + 8} -2 L0 ${-(TILE_H - 4) / 2 + 3} L${(TILE_W - 8) / 2 - 8} -2`} fill="none" stroke="#fff" strokeWidth="2" opacity=".16" strokeLinejoin="round" />
              {!dry && plot.soil > 0 && <SoilMarks tier={plot.soil} />}
              {/* maduro: a beirada do canteiro brilha, sem selo por cima da planta */}
              {ripe && (!visiting || pinch) && <polygon points={diamond(TILE_W - 8, TILE_H - 4)} fill="#ffe15a" fillOpacity=".12" stroke="#ffe15a" strokeWidth="3.5" strokeLinejoin="round" className="ripe-glow" />}
              {selected === i && <polygon points={diamond(TILE_W - 2, TILE_H + 2)} fill="none" stroke="#ffe15a" strokeWidth="4" className="select-ring" />}
              {plot.crop && ROW.map((spot, n) => (
                <g key={n} transform={at(spot, stage === 3 ? 0.74 : 0.7 + stage * 0.04)}>
                  <g className="sway" style={{ animationDelay: `${((i + n) % 5) * 0.35}s` }}>
                    {stage === 3 ? <RipeInField crop={plot.crop!} /> : <Growing crop={plot.crop!} stage={stage} />}
                  </g>
                </g>
              ))}
              {plot.crop && !ripe && plot.problems.length > 0 && (
                <g transform="translate(-48 -76) scale(0.96)">
                  {plot.problems.map((p) => <ProblemArt key={p} kind={p} />)}
                </g>
              )}
              {ripe && (!visiting || pinch) && <Sparkles />}
            </g>
          </g>
        );
      })}

      <g pointerEvents="none">
        {plots.map((plot, i) => {
          if (!plot.crop) return null;
          const { x, y } = plotCenter(i);
          const ripe = stageAt(plot.plantedAt, plot.readyAt, now) === 3;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              {/* Tempo só no canteiro tocado; nos outros, um anel pequeno que enche conforme cresce. */}
              {!ripe && selected === i && <Pill text={timeLeft(plot.readyAt - now)} y={TILE_H / 2 + 2} k={k} />}
              {!ripe && selected !== i && <ProgressRing value={(now - plot.plantedAt) / (plot.readyAt - plot.plantedAt)} y={TILE_H / 2 + 2} k={k} />}
              {!visiting && !ripe && plot.problems.length > 0 && <Pill text={PROBLEMS[plot.problems[0]!].name + (plot.problems.length > 1 ? ' +1' : '')} y={-96} tone="yellow" k={k} />}
              {visiting && ripe && plot.canPinch && <Pill text="Beliscar" y={-96} tone="green" k={k} />}
              {visiting && !ripe && plot.problems.length > 0 && <Pill text="Ajudar" y={-96} tone="yellow" k={k} />}
              {!visiting && ripe && selected === i && <Pill text="Colher" y={-96} tone="green" k={k} />}
            </g>
          );
        })}
      </g>

      {placing && DECOR_AT.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={`Lugar ${i + 1}${decor[i] ? ', ocupado' : ''}`} data-spot={i} style={{ cursor: 'pointer' }}
          onClick={(e) => { e.stopPropagation(); onSpot?.(i); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSpot?.(i); } }}>
          <SpotMarker taken={!!decor[i]} />
        </g>
      ))}
      <Lizard />
      {night ? <Fireflies /> : <Butterflies />}
      <g pointerEvents="none">
        {effects.map((fx) => {
          const { x, y } = plotCenter(fx.plot);
          return (
            <g key={fx.id} transform={`translate(${x} ${y})`}>
              <EffectArt kind={fx.kind} />
              {fx.text && <g className="fx-float"><text y="-84" textAnchor="middle" className={`fx-text fx-${fx.kind}`}>{fx.text}</text></g>}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
