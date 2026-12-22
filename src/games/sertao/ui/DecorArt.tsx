/**
 * Enfeites da roça e a decoração das festas. Só desenho: o chão de cada um é o ponto (0, 0),
 * com sombra em elipse 2:1 e luz de cima à esquerda, como o resto da cena.
 */
import type { DecorId, FestaId } from '../engine';

const OUT = '#3a120d';

/** Lugares da cena onde cabe um enfeite, na ordem dos índices guardados na roça. */
export const DECOR_AT: readonly (readonly [number, number])[] = [[176, 398], [430, 548], [552, 250], [880, 446], [715, 592], [990, 470]];
/** Lugares que ficam atrás da cerca: desenhados antes dos canteiros. */
export const DECOR_BACK: readonly number[] = [2];

const Shadow = ({ rx = 26 }: { rx?: number }) => <ellipse cx="3" cy="1" rx={rx} ry={rx / 2} fill="#000" opacity=".14" />;

function Flowers({ at, colors }: { at: readonly (readonly [number, number])[]; colors: readonly string[] }) {
  return (
    <g stroke={OUT} strokeWidth="1.2">
      {at.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="4.4" fill={colors[i % colors.length]} /><circle r="1.6" fill="#ffd23f" stroke="none" />
        </g>
      ))}
    </g>
  );
}

export function DecorArt({ id, night = false }: { id: DecorId; night?: boolean }) {
  switch (id) {
    case 'banco':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <Shadow rx={30} />
          <path d="M-22 -2 V-16 M22 -2 V-16 M-18 4 V-10 M26 4 V-10" stroke="#5a3418" strokeWidth="4" strokeLinecap="round" />
          <polygon points="-28,-16 20,-22 30,-12 -18,-6" fill="#c98a4a" />
          <path d="M-23 -11 L25 -17" stroke="#a86c34" strokeWidth="1.5" />
          <polygon points="-28,-38 20,-44 20,-28 -28,-22" fill="#b5793a" />
          <path d="M-28 -30 L20 -36" stroke="#8a5a2e" strokeWidth="1.5" />
          <path d="M-28 -38 V-16 M20 -44 V-22" stroke="#5a3418" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'vasos':
      return (
        <g stroke={OUT} strokeWidth="2.2" strokeLinejoin="round">
          <Shadow rx={30} />
          {([[-20, 0, 1], [18, 2, 0.9], [0, 6, 1.15]] as const).map(([x, y, s], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
              <path d="M-9 -16 H9 L6 0 H-6 Z" fill="#c4633a" /><path d="M-10 -19 H10 V-15 H-10 Z" fill="#d97a4c" />
              <path d="M0 -19 C-10 -26 -10 -34 -2 -36 C0 -30 0 -24 0 -19 C2 -26 6 -34 12 -32 C12 -26 6 -22 0 -19 Z" fill={i === 1 ? '#41a05a' : '#58b046'} />
            </g>
          ))}
          <Flowers at={[[-24, -34], [-14, -38], [22, -30], [14, -34], [-4, -40], [6, -42]]} colors={['#ff6fa3', '#fff3d6', '#b26ae0']} />
        </g>
      );
    case 'carrinho':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <Shadow rx={34} />
          <path d="M14 -18 L40 -28 M10 -8 L36 -18" stroke="#8a5a2e" strokeWidth="4" strokeLinecap="round" />
          <path d="M-4 -6 L8 4 M10 -8 L14 4" stroke="#5a3418" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="-30,-26 18,-30 12,-8 -22,-6" fill="#d9a05a" />
          <polygon points="-30,-26 -22,-6 -26,-4 -34,-22" fill="#b5793a" />
          <circle cx="-22" cy="-2" r="9" fill="#6e4426" /><circle cx="-22" cy="-2" r="3" fill="#c9955a" />
          <g strokeWidth="1.8">
            <circle cx="-18" cy="-32" r="9" fill="#41a05a" /><circle cx="-2" cy="-36" r="10" fill="#58b046" /><circle cx="12" cy="-34" r="8" fill="#82bb3a" />
          </g>
          <Flowers at={[[-22, -36], [-10, -42], [0, -34], [10, -40], [16, -32], [-4, -28]]} colors={['#ffd23f', '#ff6fa3', '#e23b2a', '#fff3d6']} />
        </g>
      );
    case 'espantalho':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <Shadow rx={22} />
          <path d="M0 0 V-62 M-28 -44 H28" stroke="#8a5a2e" strokeWidth="5" strokeLinecap="round" />
          <g className="sway">
            <path d="M-26 -50 L-12 -52 L12 -52 L26 -50 L24 -40 L12 -42 L10 -20 H-10 L-12 -42 L-24 -40 Z" fill="#e2574a" />
            <path d="M-4 -50 V-22 M4 -50 V-22" stroke="#ffd23f" strokeWidth="2" />
            <path d="M-30 -46 l-6 -4 M-30 -44 l-7 2 M30 -46 l6 -4 M30 -44 l7 2" stroke="#e8c35a" strokeWidth="2" strokeLinecap="round" />
            <circle cx="0" cy="-64" r="11" fill="#f0d49a" />
            <path d="M-4 -66 l3 3 M-1 -66 l-3 3 M3 -66 l3 3 M6 -66 l-3 3 M-4 -59 q4 3 8 0" fill="none" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M-20 -72 H20 L11 -76 C10 -88 -10 -88 -11 -76 Z" fill="#e8c35a" /><path d="M-11 -76 H11" stroke="#c0392b" strokeWidth="3" />
          </g>
        </g>
      );
    case 'poste':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <Shadow rx={18} />
          {night && <circle cx="0" cy="-74" r="34" fill="#ffe89a" opacity=".3" stroke="none" className="lamp-glow" />}
          <path d="M-7 0 H7 L4 -8 H-4 Z" fill="#4a4f56" />
          <path d="M0 -8 V-62" stroke="#4a4f56" strokeWidth="5" strokeLinecap="round" />
          <path d="M-9 -62 H9 L7 -84 H-7 Z" fill={night ? '#ffe89a' : '#f4f1e6'} />
          <path d="M-11 -84 H11 L0 -94 Z" fill="#4a4f56" /><path d="M-10 -62 H10" stroke="#4a4f56" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'fogueira':
      return (
        <g stroke={OUT} strokeWidth="2.2" strokeLinejoin="round">
          <Shadow rx={28} />
          <g fill="#8a5a2e">
            <path d="M-24 0 L18 -12 L21 -6 L-21 6 Z" /><path d="M24 0 L-18 -12 L-21 -6 L21 6 Z" /><path d="M-20 -12 L20 -16 L20 -10 L-20 -6 Z" fill="#a06a36" />
          </g>
          <g className="flame">
            <path d="M0 -58 C12 -44 20 -32 12 -18 C8 -12 -8 -12 -12 -18 C-20 -32 -8 -40 0 -58 Z" fill="#ff8a2a" />
            <path d="M0 -40 C7 -32 10 -26 6 -19 C3 -15 -3 -15 -6 -19 C-10 -26 -4 -30 0 -40 Z" fill="#ffd23f" strokeWidth="1.5" />
          </g>
        </g>
      );
    case 'estrela':
      return (
        <g stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <Shadow rx={16} />
          <path d="M0 0 V-58" stroke="#8a5a2e" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M-6 -50 q-10 14 -4 30 M6 -50 q10 14 4 30" fill="none" stroke="#e23b2a" strokeWidth="3" strokeLinecap="round" className="flag" />
          <g className="star-spin">
            <path d="M0 -98 L6.5 -80 L25 -80 L10 -68 L16 -50 L0 -61 L-16 -50 L-10 -68 L-25 -80 L-6.5 -80 Z" fill="#ffd23f" />
            <path d="M0 -88 L3.4 -78 L13 -78 L5 -72 L8 -62 L0 -68 L-8 -62 L-5 -72 L-13 -78 L-3.4 -78 Z" fill="#fff3b0" stroke="none" />
          </g>
        </g>
      );
  }
}

/** Anel no chão que marca um lugar de enfeite enquanto o jogador escolhe. */
export function SpotMarker({ taken }: { taken: boolean }) {
  return (
    <g className="decor-spot">
      <ellipse rx="34" ry="17" fill="#ffe15a" fillOpacity=".35" stroke="#ffe15a" strokeWidth="4" strokeDasharray="10 6" />
      <ellipse rx="34" ry="17" fill="none" stroke={OUT} strokeWidth="1.5" strokeDasharray="10 6" opacity=".5" />
      <text y="6" textAnchor="middle" className="decor-spot-text" fill={OUT}>{taken ? 'trocar' : 'aqui'}</text>
      {/* área de toque maior que o anel */}
      <ellipse rx="46" ry="30" fill="transparent" />
    </g>
  );
}

/** Decoração da festa no gramado da frente: fogueira e balão no São João, estrelas na Festa de Reis. */
export function FestaScene({ id, night }: { id: FestaId; night: boolean }) {
  if (id === 'saojoao') {
    return (
      <g aria-hidden="true">
        <g transform="translate(548 592) scale(1.1)"><DecorArt id="fogueira" /></g>
        <g transform="translate(560 120)" className="balloon" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M0 -34 C20 -34 26 -8 12 8 L8 14 H-8 L-12 8 C-26 -8 -20 -34 0 -34 Z" fill="#e23b2a" />
          <path d="M0 -34 C8 -20 8 -4 6 14 M0 -34 C-8 -20 -8 -4 -6 14" fill="none" stroke="#ffd23f" strokeWidth="2.5" />
          <path d="M-8 14 H8 L6 22 H-6 Z" fill={night ? '#ffe89a' : '#ffd23f'} />
        </g>
      </g>
    );
  }
  return (
    <g aria-hidden="true">
      <g transform="translate(548 590)"><DecorArt id="estrela" /></g>
      <g transform="translate(590 598) scale(0.7)"><DecorArt id="estrela" /></g>
      <g transform="translate(508 598) scale(0.7)"><DecorArt id="estrela" /></g>
    </g>
  );
}
