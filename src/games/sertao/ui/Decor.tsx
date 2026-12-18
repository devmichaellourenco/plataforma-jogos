/**
 * Enfeites de festa e de quintal: bandeirinhas na cerca, lampião do caminho e girassóis.
 * Só desenho: nada aqui se toca nem muda a roça.
 */
const OUT = '#3a120d';
const FLAGS = ['#e23b2a', '#ffc233', '#2f8fd0', '#4f9f3f', '#ff7a2f'];

/** Bandeirinhas num varal entre dois mastros, ao longo da cerca do fundo. */
export function Bunting({ from, to, spans = 2, h = 62 }: { from: readonly [number, number]; to: readonly [number, number]; spans?: number; h?: number }) {
  const at = (t: number): [number, number] => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  return (
    <g aria-hidden="true" stroke={OUT} strokeLinejoin="round" pointerEvents="none">
      {Array.from({ length: spans }, (_, s) => {
        const [a, b] = [at(s / spans), at((s + 1) / spans)];
        // varal com barriga: ponto t do vão, caindo no meio
        const rope = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - h + Math.sin(t * Math.PI) * 16];
        const n = 9;
        return (
          <g key={s}>
            <path d={`M${rope(0).join(' ')} ${Array.from({ length: 12 }, (_, i) => `L${rope((i + 1) / 12).map((v) => v.toFixed(1)).join(' ')}`).join(' ')}`} fill="none" strokeWidth="1.8" />
            {Array.from({ length: n }, (_, i) => {
              const [x, y] = rope((i + 0.5) / n);
              return <path key={i} className="flag" style={{ animationDelay: `${(i % 4) * 0.2}s` }} d={`M${(x - 6).toFixed(1)} ${y.toFixed(1)} h12 l-6 13 Z`} fill={FLAGS[(i + s * 2) % FLAGS.length]} strokeWidth="1.5" />;
            })}
          </g>
        );
      })}
      {Array.from({ length: spans + 1 }, (_, s) => {
        const [x, y] = at(s / spans);
        return <g key={s}><rect x={x - 2.5} y={y - h - 4} width="5" height={h + 4} rx="2" fill="#8a5a2e" strokeWidth="2" /><circle cx={x} cy={y - h - 6} r="4" fill="#ffc233" strokeWidth="1.8" /></g>;
      })}
    </g>
  );
}

/** Lampião de poste, à beira do caminho: aceso de noite. */
export function Lantern({ x, y, night }: { x: number; y: number; night: boolean }) {
  return (
    <g aria-hidden="true" transform={`translate(${x} ${y})`} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" pointerEvents="none">
      <ellipse cx="0" cy="0" rx="14" ry="7" fill="#00000022" stroke="none" />
      {night && <circle cx="22" cy="-52" r="34" fill="#ffd56a" opacity=".28" stroke="none" className="lamp-glow" />}
      <rect x="-4" y="-78" width="8" height="78" rx="2" fill="#8a5a2e" />
      <path d="M0 -72 H24" fill="none" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 -70 V-64" fill="none" />
      <path d="M14 -64 H30 L27 -44 H17 Z" fill={night ? '#ffd56a' : '#fff3c4'} className={night ? 'window-lit' : undefined} />
      <path d="M12 -64 H32 L22 -72 Z" fill="#3b2414" />
      <path d="M16 -44 H28" strokeWidth="3" />
    </g>
  );
}

function Sunflower({ x, y, s = 1, delay = 0 }: { x: number; y: number; s?: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="flower" style={{ animationDelay: `${delay}s` }} stroke={OUT} strokeLinejoin="round">
        <path d="M0 0 V-44" stroke="#3d7a2c" strokeWidth="4" fill="none" />
        <path d="M0 -14 C-12 -18 -16 -10 -14 -6 C-8 -6 -2 -8 0 -14 Z M0 -24 C12 -28 16 -20 14 -16 C8 -16 2 -18 0 -24 Z" fill="#5c9e40" strokeWidth="1.8" />
        <g transform="translate(0 -50)" strokeWidth="1.5">
          {Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx="0" cy="-12" rx="3.6" ry="7" fill={i % 2 ? '#ffc233' : '#ffd84a'} transform={`rotate(${i * 30})`} />)}
          <circle r="7.5" fill="#7a4a1e" strokeWidth="1.8" />
          <circle r="3.5" fill="#5a3310" stroke="none" />
        </g>
      </g>
    </g>
  );
}

/** Um canteirinho de girassóis no canto da frente do terreiro. */
export function Sunflowers({ x = 30, y = 580 }: { x?: number; y?: number }) {
  return (
    <g aria-hidden="true" pointerEvents="none">
      <Sunflower x={x + 30} y={y - 14} s={0.9} delay={0.4} />
      <Sunflower x={x} y={y} s={1.05} />
      <Sunflower x={x + 54} y={y + 4} s={1} delay={0.8} />
      <Sunflower x={x + 24} y={y + 14} s={0.85} delay={1.2} />
    </g>
  );
}
