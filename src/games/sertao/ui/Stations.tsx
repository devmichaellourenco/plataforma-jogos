/**
 * Lugares da produção na cena: o galinheiro (todo mundo tem), o curral das cabras e a casa de farinha.
 * Antes da compra, o curral e a casa de farinha aparecem como terreno marcado com placa.
 * O que está pronto aparece no lugar (ovos no ninho, balde de leite, saco de farinha) com um balão.
 * Só desenho: tocar avisa a página, que envia a mesma ação do painel Produção.
 */
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { IsoHouse, P, Rails, iso, type HouseSpec } from './iso';

const OUT = '#3a120d';

export type StationId = 'ovo' | 'leite' | 'farinha';

export interface Station {
  id: StationId;
  /** A fazenda já tem o lugar (galinheiro sempre; curral e casa de farinha só depois da compra). */
  owned: boolean;
  /** Quantos estão prontos para recolher (0 na visita). */
  ready: number;
  /** Casa de farinha com fornada no forno. */
  busy?: boolean;
}

/** Onde fica cada lugar na cena e onde vai o balão. */
const SPOT: Record<StationId, { x: number; y: number; bubble: [number, number]; name: string; sign: string }> = {
  ovo: { x: 236, y: 525, bubble: [236, 443], name: 'Galinheiro', sign: 'Galinheiro' },
  leite: { x: 931, y: 380, bubble: [931, 300], name: 'Curral das cabras', sign: 'Curral' },
  farinha: { x: 52, y: 292, bubble: [52, 182], name: 'Casa de farinha', sign: 'Farinha' },
};

/**
 * No celular a câmera chega perto dos canteiros e corta os lados da cena; em pé, sobra chão embaixo.
 * Então, na cena compacta, o galinheiro, o curral e a casa de farinha descem para esse chão.
 */
const COMPACT_SHIFT: Record<StationId, [number, number]> = { ovo: [-36, 125], leite: [-231, 320], farinha: [378, 414] };
export const stationShift = (id: StationId, compact: boolean): [number, number] => (compact ? COMPACT_SHIFT[id] : [0, 0]);

function Hen({ x, y, flip, delay, k = 1 }: { x: number; y: number; flip?: boolean; delay: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -k : k} ${k})`}>
      <g className="chicken" style={{ animationDelay: `${delay}s` }} stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <path d="M-14 -14 C-14 -26 4 -28 10 -20 L14 -30 C22 -32 24 -22 18 -18 C20 -6 10 0 -2 0 C-12 0 -16 -6 -14 -14 Z" fill={flip ? '#c9824a' : '#fff6e8'} />
        <path d="M-6 -14 C-2 -8 6 -8 8 -14" fill="none" stroke={flip ? '#a86434' : '#e0d2bc'} strokeWidth="2" />
        <path d="M14 -30 L16 -36 L19 -31 L22 -35 L22 -29" fill="#e23b2a" strokeWidth="1.5" />
        <path d="M22 -25 L28 -23 L22 -21 Z" fill="#f2a524" strokeWidth="1.5" />
        <circle cx="18" cy="-26" r="1.3" fill={OUT} stroke="none" />
        <path d="M0 0 V6 M6 0 V6" stroke="#f2a524" />
      </g>
    </g>
  );
}

const COOP_HOUSE: HouseSpec = {
  w: 38, d: 32, h: 28, ridge: 16, wall: '#e0b27a', side: '#c9955a', roof: '#c4512b', roofDark: '#a8401f',
  front: () => (
    <>
      <path d="M12 0 V-12 a6 6 0 0 1 12 0 V0 Z" fill="#5a3418" />
      <path d="M3 -21 H35" stroke="#b98a55" strokeWidth="2" />
    </>
  ),
  side_: () => <rect x="10" y="-20" width="11" height="8" fill="#5a3418" />,
};

/** Galinheiro: cercado de varas, casinha de taipa com rampa, ninho, cocho e as galinhas ciscando. */
function Coop({ ready }: { ready: number }) {
  const B: [number, number] = [0, 42];
  const R = iso(B, 76, 0);
  const L = iso(B, 0, 76);
  const T = iso(B, 76, 76);
  return (
    <g>
      <polygon points={P([B, R, T, L])} fill="#d9a563" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
      <g fill="#c48d4c">{[[-30, 14], [12, 30], [30, 4], [-6, -4]].map(([x, y]) => <ellipse key={`${x}`} cx={x} cy={y} rx="5" ry="2" />)}</g>
      <Rails pts={[L, T, R]} h={20} />
      <g transform="translate(-8 -14)" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
        <IsoHouse spec={COOP_HOUSE} night={false} />
        <path d="M18 -9 L32 6" stroke={OUT} strokeWidth="7" strokeLinecap="round" />
        <path d="M18 -9 L32 6" stroke="#a06a36" strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* cocho de milho e vasilha d'água */}
      <g stroke={OUT} strokeWidth="2" strokeLinejoin="round">
        <polygon points={P([[-46, 16], [-26, 6], [-20, 9], [-40, 19]])} fill="#8a5a2e" />
        <path d="M-44 15 L-26 7" stroke="#f3d36b" strokeWidth="3" />
        <ellipse cx="-4" cy="30" rx="10" ry="4" fill="#8fd4f5" />
      </g>
      {/* ninho com os ovos prontos */}
      <g transform="translate(46 12)" stroke={OUT} strokeWidth="2">
        <ellipse cx="0" cy="0" rx="17" ry="7" fill="#c9a05a" />
        <path d="M-15 -2 C-8 2 8 2 15 -2" stroke="#e6c27a" strokeWidth="2" fill="none" />
        {Array.from({ length: Math.min(ready, 4) }, (_, i) => <ellipse key={i} cx={-9 + i * 6} cy={-4 - (i % 2) * 2} rx="4" ry="5" fill="#fff4dc" strokeWidth="1.5" />)}
      </g>
      <Hen x={-44} y={34} delay={0} />
      <Hen x={-16} y={22} flip delay={1.9} />
      <Hen x={14} y={40} flip delay={0.7} />
      <Hen x={58} y={34} delay={1.3} />
      <Rails pts={[L, B, R]} h={10} rails={1} />
    </g>
  );
}

function Bucket() {
  return (
    <g stroke={OUT} strokeWidth="2" strokeLinejoin="round">
      <path d="M-9 -16 H9 L7 0 H-7 Z" fill="#b8bec4" />
      <ellipse cx="0" cy="-16" rx="9" ry="3" fill="#fdfdf6" />
      <path d="M-9 -16 C-9 -28 9 -28 9 -16" fill="none" strokeWidth="1.5" />
    </g>
  );
}

function Sack() {
  return (
    <g stroke={OUT} strokeWidth="2" strokeLinejoin="round">
      <path d="M-10 0 C-12 -8 -10 -16 -6 -20 H6 C10 -16 12 -8 10 0 Z" fill="#f1e3c0" />
      <path d="M-6 -20 C-2 -24 2 -24 6 -20" fill="#e6cf98" />
    </g>
  );
}

/** Terreno marcado, à espera da compra: estacas, corda e a placa. */
function Lot({ sign }: { sign: string }) {
  return (
    <g stroke={OUT} strokeLinejoin="round">
      <path d="M-58 0 L0 -28 L58 0 L0 28 Z" fill="#d9925a" opacity=".55" strokeDasharray="7 6" strokeWidth="2" />
      <g transform="translate(0 -6)" strokeWidth="2">
        <rect x="-3" y="-30" width="6" height="32" fill="#8a5a2e" />
        <rect x="-36" y="-50" width="72" height="24" rx="5" fill="#e0b27a" />
        <text y="-33" textAnchor="middle" className="station-sign" fill={OUT} stroke="none">{sign}</text>
      </g>
    </g>
  );
}

/** Balão de aviso: o produto e quantos estão prontos. */
function Bubble({ id, ready, hint }: { id: StationId; ready: number; hint?: boolean }) {
  return (
    <g className="station-bubble">
      {hint && (
        <g transform="translate(0 -52)">
          <rect x="-42" y="-12" width="84" height="24" rx="12" fill="#ffe15a" stroke={OUT} strokeWidth="2.5" />
          <text y="5" textAnchor="middle" className="station-hint" fill={OUT}>Recolher</text>
        </g>
      )}
      <path d="M-26 -38 H26 A10 10 0 0 1 36 -28 V-12 A10 10 0 0 1 26 -2 H6 L0 6 L-6 -2 H-26 A10 10 0 0 1 -36 -12 V-28 A10 10 0 0 1 -26 -38 Z" fill="#4f8f3a" stroke={OUT} strokeWidth="2.5" />
      <g transform="translate(-16 -10)">
        {id === 'ovo' && <ellipse cx="0" cy="-10" rx="7" ry="9" fill="#fff4dc" stroke={OUT} strokeWidth="2" />}
        {id === 'leite' && <g transform="translate(0 0) scale(0.9)"><Bucket /></g>}
        {id === 'farinha' && <g transform="scale(0.9)"><Sack /></g>}
      </g>
      <text x="10" y="-13" textAnchor="middle" className="station-count">{ready}</text>
    </g>
  );
}

interface Props {
  stations: readonly Station[];
  /** Toque num lugar; sem isto (visita), é só desenho. */
  onStation?: (id: StationId, el: Element) => void;
  /** Mostra "Recolher" em cima do balão. */
  hint?: boolean;
  compact?: boolean;
}

/** O galinheiro fica no chão; curral e casa de farinha já são desenhados pelas melhorias. Aqui vão o resto e os balões. */
export function Stations({ stations, onStation, compact = false, hint = false }: Props) {
  return (
    <g>
      {stations.map((s) => {
        const spot = SPOT[s.id];
        const [dx, dy] = stationShift(s.id, compact);
        const act = onStation && ((el: Element) => onStation(s.id, el));
        const label = !s.owned ? `${spot.name}: ainda não tem. Ver a produção` : s.ready > 0 ? `${spot.name}: recolher ${s.ready}` : `${spot.name}: ver a produção`;
        return (
          <g key={s.id} className={`station ${act ? 'tap' : ''}`} data-station={s.id}
            {...(act && {
              role: 'button', tabIndex: 0, 'aria-label': label,
              onClick: (e: { currentTarget: Element }) => act(e.currentTarget),
              onKeyDown: (e: ReactKeyboardEvent<SVGGElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(e.currentTarget); } },
            })}>
            <g transform={`translate(${spot.x + dx} ${spot.y + dy})`}>
              {s.id === 'ovo' && <Coop ready={s.ready} />}
              {s.id !== 'ovo' && !s.owned && <Lot sign={spot.sign} />}
              {s.id === 'leite' && s.owned && s.ready > 0 && <g transform="translate(-50 8)"><Bucket /></g>}
              {s.id === 'farinha' && s.owned && s.ready > 0 && <g transform="translate(78 2)"><Sack /></g>}
              {/* área de toque */}
              {act && <ellipse cx="0" cy={s.id === 'ovo' ? -10 : -20} rx="74" ry="52" fill="transparent" />}
            </g>
            {s.owned && s.ready > 0 && <g transform={`translate(${spot.bubble[0] + dx} ${spot.bubble[1] + dy})`}><Bubble id={s.id} ready={s.ready} hint={hint} /></g>}
          </g>
        );
      })}
    </g>
  );
}
