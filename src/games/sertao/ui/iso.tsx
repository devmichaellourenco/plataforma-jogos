/**
 * Desenho em perspectiva isométrica, a mesma dos canteiros: casas, galpões e cercados.
 * Eixos da cena: `u` = (1, -0,5) sobe para a direita; `v` = (-1, -0,5) sobe para a esquerda.
 */
import type { ReactNode } from 'react';

const OUT = '#3a120d';

/**
 * Janela. Com `shutters`, ganha venezianas de ripas e uma floreira no peitoril (as casas melhores);
 * de dia o vidro tem um reflexo, de noite acende.
 */
export function Window({ x, y, w = 28, h = 26, night, shutters }: { x: number; y: number; w?: number; h?: number; night: boolean; shutters?: string }) {
  const blooms = ['#ff6fa3', '#ffd23f', '#fff3d6', '#e23b2a'];
  const boxes = Math.max(3, Math.round(w / 7));
  return (
    <g>
      {shutters && (
        <>
          <rect x={x - 9} y={y} width="9" height={h} fill={shutters} /><rect x={x + w} y={y} width="9" height={h} fill={shutters} />
          <g stroke="#00000040" strokeWidth="1.2">
            {[0.25, 0.5, 0.75].map((t) => <path key={t} d={`M${x - 8} ${y + h * t} h7 M${x + w + 1} ${y + h * t} h7`} />)}
          </g>
        </>
      )}
      <rect x={x} y={y} width={w} height={h} fill={night ? '#ffd56a' : '#3b2414'} className={night ? 'window-lit' : undefined} />
      {!night && <path d={`M${x + 3} ${y + h - 4} L${x + w * 0.45} ${y + 3}`} stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity=".22" />}
      <path d={`M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}`} strokeWidth="2" />
      {shutters && (
        <g>
          <rect x={x - 3} y={y + h} width={w + 6} height="7" rx="1.5" fill="#a86c34" strokeWidth="1.8" />
          <g strokeWidth="1.2">
            {Array.from({ length: boxes }, (_, i) => {
              const fx = x + 1 + (i * (w - 2)) / (boxes - 1);
              return <g key={i}><circle cx={fx} cy={y + h - 1 - (i % 2) * 2} r="3.4" fill={i % 2 ? '#41a05a' : '#58b046'} /><circle cx={fx} cy={y + h - 3 - (i % 2) * 2} r="2.2" fill={blooms[i % blooms.length]} /></g>;
            })}
          </g>
        </g>
      )}
    </g>
  );
}

/**
 * A casa é desenhada na mesma perspectiva dos canteiros (isométrica): parede da frente ao longo da roça,
 * empena do lado esquerdo e telhado de duas águas. Cada parede é desenhada reta e depois inclinada
 * para o plano dela, então porta e janelas são retângulos comuns.
 * Origem: a quina da frente, no chão. `w` vai para cima e para a direita, `d` para cima e para a esquerda.
 */
export interface HouseSpec {
  w: number; d: number; h: number; ridge: number;
  wall: string; side: string; roof: string; roofDark: string;
  /** Desenho da parede da frente (x de 0 a w, y de -h a 0). */
  front: (night: boolean) => ReactNode;
  /** Desenho da parede do lado (x de 0 a d, y de -h a 0). */
  side_?: (night: boolean) => ReactNode;
  /** Por cima do resto, já em coordenadas da cena da casa (alpendre, sino). */
  extra?: (night: boolean) => ReactNode;
  /** Galpão aberto: sem paredes, só esteios nos cantos (o de dentro vem em `inside`). */
  open?: boolean;
  /** Debaixo do telhado de um galpão aberto, desenhado antes dos esteios da frente. */
  inside?: ReactNode;
}

export const FRONT_FACE = 'matrix(1 -0.5 0 1 0 0)';
export const SIDE_FACE = 'matrix(-1 -0.5 0 1 0 0)';

export const P = (pts: [number, number][]) => pts.map(([x, y]) => `${x},${y}`).join(' ');

export function IsoHouse({ spec, night }: { spec: HouseSpec; night: boolean }) {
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
      {spec.open ? (
        <>
          <polygon points={P([[0, 0], [w, -w / 2], [w - d, -w / 2 - d / 2], [-d, -d / 2]])} fill={spec.wall} />
          {([[-d, -d / 2], [w - d, -w / 2 - d / 2]] as [number, number][]).map(([x, y]) => <rect key={x} x={x - 3} y={y - h} width="6" height={h} fill="#8a5a2e" />)}
          {spec.inside}
          {([[0, 0], [w, -w / 2]] as [number, number][]).map(([x, y]) => <rect key={x} x={x - 3} y={y - h} width="6" height={h} fill="#8a5a2e" />)}
          <polygon points={P([[0, -h], [-d, -d / 2 - h], r0])} fill={spec.side} />
        </>
      ) : (
        <>
          <polygon points={P([[0, 0], [-d, -d / 2], [-d, -d / 2 - h], [0, -h]])} fill={spec.side} />
          <polygon points={P([[0, -h], [-d, -d / 2 - h], r0])} fill={spec.side} />
          {spec.side_ && <g transform={SIDE_FACE}>{spec.side_(night)}</g>}
          <polygon points={P([[0, 0], [w, -w / 2], [w, -w / 2 - h], [0, -h]])} fill={spec.wall} />
          <g transform={FRONT_FACE}>{spec.front(night)}</g>
        </>
      )}
      {!spec.open && <polygon points={P([[0, -h], [w, -w / 2 - h], [w, -w / 2 - h + 9], [0, -h + 9]])} fill="#000" opacity=".16" stroke="none" />}
      <polygon points={P([f0, f1, r1, r0])} fill={spec.roof} />
      <RoofTiles f0={f0} f1={f1} r0={r0} r1={r1} dark={spec.roofDark} />
      {spec.extra?.(night)}
    </g>
  );
}

const lerp = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Telhas da água da frente: fiadas de cima a baixo, três carreiras, luz na parte alta e cumeeira. */
function RoofTiles({ f0, f1, r0, r1, dark }: { f0: [number, number]; f1: [number, number]; r0: [number, number]; r1: [number, number]; dark: string }) {
  const n = Math.max(6, Math.round(Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) / 13));
  const line = (a: [number, number], b: [number, number]) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  return (
    <g pointerEvents="none">
      <polygon points={P([lerp(f0, r0, 0.55), lerp(f1, r1, 0.55), r1, r0])} fill="#fff" opacity=".13" stroke="none" />
      <path d={Array.from({ length: n - 1 }, (_, i) => line(lerp(f0, f1, (i + 1) / n), lerp(r0, r1, (i + 1) / n))).join(' ')} stroke={dark} strokeWidth="1.6" fill="none" />
      <path d={[0.34, 0.67].map((t) => line(lerp(f0, r0, t), lerp(f1, r1, t))).join(' ')} stroke={dark} strokeWidth="2" fill="none" />
      {/* beirada ondulada: a ponta de cada telha */}
      <g fill={dark} stroke={OUT} strokeWidth="1.5">
        {Array.from({ length: n }, (_, i) => { const [x, y] = lerp(f0, f1, (i + 0.5) / n); return <circle key={i} cx={x} cy={y + 1} r="3.4" />; })}
      </g>
      <path d={line(r0, r1)} stroke={OUT} strokeWidth="8" strokeLinecap="round" />
      <path d={line(r0, r1)} stroke={dark} strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

export const Door = ({ x, w = 26, h = 46, fill }: { x: number; w?: number; h?: number; fill: string }) => <rect x={x} y={-h} width={w} height={h} fill={fill} />;


/** Ponto do chão a partir de `o`, andando `a` em `u` e `b` em `v`. */
export const iso = (o: [number, number], a: number, b: number): [number, number] => [o[0] + a - b, o[1] - a / 2 - b / 2];

/** Cerca de varas entre pontos do chão: esteios e `rails` varas na altura `h`. */
export function Rails({ pts, h = 22, rails = 2, color = '#8a5a2e', post = '#a06a36' }: { pts: [number, number][]; h?: number; rails?: number; color?: string; post?: string }) {
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  return (
    <g stroke={OUT} strokeLinejoin="round" strokeLinecap="round">
      {Array.from({ length: rails }, (_, k) => {
        const y = -h + (k * h) / rails + 2;
        return <g key={k} transform={`translate(0 ${y})`}><path d={d} fill="none" stroke={OUT} strokeWidth="6" /><path d={d} fill="none" stroke={color} strokeWidth="3.5" /></g>;
      })}
      {pts.map(([x, y], i) => <rect key={i} x={x - 3} y={y - h - 4} width="6" height={h + 6} rx="1.5" fill={post} strokeWidth="2" />)}
    </g>
  );
}
