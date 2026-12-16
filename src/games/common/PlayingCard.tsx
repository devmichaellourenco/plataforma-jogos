/** Baralho do bar. Naipe na ordem ouros, espadas, copas, paus. */
const SHAPES = [
  'M12 1l8 11-8 11-8-11z',
  'M12 1C9 6 2 9 2 14.500a4.800 4.800 0 0 0 8.600 2.900C10.400 20 9.500 21.600 8 23h8c-1.500-1.400-2.400-3-2.600-5.600A4.800 4.800 0 0 0 22 14.500C22 9 15 6 12 1z',
  'M12 22C6 17 1.500 13 1.500 8A5.500 5.500 0 0 1 12 5.500 5.500 5.500 0 0 1 22.500 8c0 5-4.500 9-10.500 14z',
  'M12 1a5 5 0 0 0-4.300 7.500 5 5 0 1 0 2.900 8.600C10.400 19.800 9.500 21.600 8 23h8c-1.500-1.400-2.400-3.200-2.600-5.900a5 5 0 1 0 2.900-8.600A5 5 0 0 0 12 1z',
];
export const SUIT_NAMES = ['ouros', 'espadas', 'copas', 'paus'] as const;

export function SuitShape({ suit, ...rest }: { suit: number; x?: number; y?: number; width?: number; height?: number }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...rest}><path d={SHAPES[suit]} /></svg>;
}

/** Uma carta na mesa ou na mão. Sem `rank`, mostra o verso. Com `onClick`, vira botão. */
export function PlayingCard({ rank, suit = 0, className = '', disabled, onClick }: {
  rank?: string;
  suit?: number;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const label = rank ? `${rank} de ${SUIT_NAMES[suit]}` : 'Carta virada';
  const css = `pcard ${rank ? (suit % 2 ? 'black' : 'red') : 'back'} ${className}`;
  const face = rank && <><b>{rank}</b><SuitShape suit={suit} /></>;
  return onClick || disabled !== undefined
    ? <button type="button" className={css} aria-label={label} disabled={disabled} onClick={onClick}>{face}</button>
    : <span className={css} role="img" aria-label={label}>{face}</span>;
}

/** Carta desenhada dentro de outro SVG (ilustrações). */
export function DrawnCard({ rank, suit, x, y, rotate = 0, scale = 1 }: { rank: string; suit: number; x: number; y: number; rotate?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} color={suit % 2 ? '#21140f' : '#d5321f'}>
      <rect x="-25" y="-35" width="50" height="70" rx="6" fill="#fffaf0" stroke="#3a120d" strokeWidth="2" />
      <text x="-20" y="-11" fontFamily="Lilita One, sans-serif" fontSize="23" fill="currentColor">{rank}</text>
      <SuitShape suit={suit} x={-9} y={-4} width={31} height={31} />
    </g>
  );
}
