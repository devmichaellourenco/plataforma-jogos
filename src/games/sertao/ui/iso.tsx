/**
 * Desenho em perspectiva isométrica, a mesma dos canteiros: casas, galpões e cercados.
 * Eixos da cena: `u` = (1, -0,5) sobe para a direita; `v` = (-1, -0,5) sobe para a esquerda.
 */
import type { ReactNode } from 'react';

const OUT = '#3a120d';

export function Window({ x, y, w = 28, h = 26, night, shutters }: { x: number; y: number; w?: number; h?: number; night: boolean; shutters?: string }) {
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
      <polygon points={P([f0, f1, r1, r0])} fill={spec.roof} />
      <path d={`M${(f0[0] + r0[0]) / 2} ${(f0[1] + r0[1]) / 2} L${(f1[0] + r1[0]) / 2} ${(f1[1] + r1[1]) / 2}`} stroke={spec.roofDark} strokeWidth="2" fill="none" />
      {spec.extra?.(night)}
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
