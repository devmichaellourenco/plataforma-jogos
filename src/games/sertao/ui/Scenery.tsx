/**
 * Enfeites vivos em volta da roça: o caminho de terra da casa, flores do mato, o cachorro da casa,
 * borboletas de dia e vaga-lumes de noite. Só desenho: nada aqui se toca nem muda a roça.
 */
const OUT = '#3a120d';

const STEPS: readonly [number, number, number][] = [[196, 326, 11], [168, 338, 12], [140, 352, 11], [118, 374, 12], [102, 402, 11], [95, 432, 12], [96, 462, 11], [102, 494, 12], [116, 524, 11], [124, 554, 12], [118, 584, 11]];

/** Caminho de terra batida que sai da porta da casa, contorna o canto da roça e desce para a frente da cena. */
export function DirtPath() {
  const d = 'M210 318 C180 336 140 340 118 372 C96 404 92 440 96 480 C100 522 132 540 120 580 C112 612 84 636 70 664';
  return (
    <g aria-hidden="true" fill="none" strokeLinecap="round">
      <path d={d} stroke="#b98550" strokeWidth="39" />
      <path d={d} stroke="#e6bd83" strokeWidth="33" />
      <path d={d} stroke="#d9a868" strokeWidth="12" strokeDasharray="2 26" />
      {/* lajes de pedra ao longo do caminho (elipses 2:1, como tudo que deita no chão) */}
      <g fill="#cdbfa6" stroke={OUT} strokeWidth="2">
        {STEPS.map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx={r} ry={r / 2} fill={i % 2 ? '#cdbfa6' : '#bfae92'} />)}
      </g>
    </g>
  );
}

/** Touceiras com flor: amarelo de catingueira, rosa de flor de cacto e branco de bem-me-quer do mato. */
const FLOWERS: readonly [number, number, string][] = [
  [26, 404, '#ffd23f'], [190, 600, '#ff8aa0'], [470, 606, '#fff3d6'], [690, 604, '#ffd23f'],
  [905, 560, '#ff8aa0'], [985, 470, '#fff3d6'], [36, 500, '#ff8aa0'], [560, 230, '#ffd23f'],
];

export function Wildflowers() {
  return (
    <g aria-hidden="true" stroke={OUT} strokeLinejoin="round">
      {FLOWERS.map(([x, y, color], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g className="flower" style={{ animationDelay: `${(i % 4) * 0.5}s` }}>
            <path d="M-10 0 L-7 -10 L-3 -2 L0 -14 L3 -2 L7 -10 L10 0 Z" fill="#6f9a3a" strokeWidth="1.5" />
            {[[-6, -14], [1, -19], [7, -12]].map(([fx, fy], k) => (
              <g key={k} transform={`translate(${fx} ${fy})`} strokeWidth="1.2">
                {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-3" rx="2" ry="3.2" fill={color} transform={`rotate(${a})`} />)}
                <circle r="1.6" fill="#f29a1e" />
              </g>
            ))}
          </g>
        </g>
      ))}
    </g>
  );
}

/** Cachorro da casa deitado na sombra, abanando o rabo. */
export function Dog({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true" stroke={OUT} strokeWidth="2" strokeLinejoin="round">
      <ellipse cx="0" cy="4" rx="30" ry="6" fill="#000" opacity=".12" stroke="none" />
      <path className="dog-tail" d="M-22 -6 C-32 -10 -36 -20 -32 -26" fill="none" stroke="#c98a4a" strokeWidth="5" strokeLinecap="round" />
      <path d="M-24 -2 C-26 -16 -8 -20 8 -16 C18 -14 22 -8 20 0 Z" fill="#d9a066" />
      <path d="M-2 -18 C-4 -12 2 -8 8 -12" fill="none" stroke="#b97a3e" strokeWidth="2" />
      <g className="dog-head">
        <path d="M14 -10 C12 -24 30 -28 36 -18 C40 -12 38 -4 30 -2 C22 0 16 -4 14 -10 Z" fill="#e0ab72" />
        <path d="M18 -20 C14 -28 18 -32 24 -26 Z" fill="#9c6233" />
        <path d="M36 -12 C40 -12 42 -8 38 -6" fill={OUT} strokeWidth="1" />
        <path d="M26 -15 C28 -13 30 -13 31 -15" fill="none" strokeWidth="1.5" />
      </g>
      <path d="M8 0 H24 M-14 0 H-4" stroke="#b97a3e" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

/** Borboletas voando em volta dos canteiros (de dia). */
export function Butterflies() {
  const colors = ['#ffb52e', '#ffffff', '#ff8aa0'];
  return (
    <g aria-hidden="true" pointerEvents="none">
      {[[430, 300], [640, 360], [760, 420]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g className="butterfly-path" style={{ animationDelay: `${i * -2.3}s`, animationDuration: `${7 + i * 1.5}s` }}>
            <g transform="scale(1.7)"><g className="butterfly" stroke={OUT} strokeWidth="1.2" style={{ animationDelay: `${i * 0.13}s` }}>
              <path d="M0 0 C-9 -10 -11 -2 -7 2 C-10 6 -4 8 0 2 Z" fill={colors[i]} />
              <path d="M0 0 C9 -10 11 -2 7 2 C10 6 4 8 0 2 Z" fill={colors[i]} />
            </g></g>
          </g>
        </g>
      ))}
    </g>
  );
}

/** Vaga-lumes piscando em volta da roça (de noite). */
export function Fireflies() {
  const spots = [[200, 420], [330, 520], [520, 560], [700, 520], [880, 420], [940, 560], [90, 560], [600, 260]];
  return (
    <g aria-hidden="true" pointerEvents="none" className="fireflies">
      {spots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill="#fff38a" style={{ animationDelay: `${(i * 0.7) % 3}s` }} />
      ))}
    </g>
  );
}
