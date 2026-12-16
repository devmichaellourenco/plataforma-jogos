/** Peças comuns desenhadas em SVG: ficha, anel do cronômetro, som e balão de reação. */

/** Ficha da casa. */
export function ChipIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="chip-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#3a120d" />
      <circle cx="12" cy="12" r="9.500" fill="#f2a900" />
      <circle cx="12" cy="12" r="9.500" fill="none" stroke="#fff6e0" strokeWidth="3" strokeDasharray="4 5.950" />
      <circle cx="12" cy="12" r="5.500" fill="#d5321f" />
    </svg>
  );
}

/** Cronômetro em anel: esvazia conforme o tempo passa e fica vermelho no fim. */
export function TimerRing({ msLeft, totalMs }: { msLeft: number; totalMs: number }) {
  const r = 20;
  const length = 2 * Math.PI * r;
  const fraction = Math.max(0, Math.min(1, msLeft / totalMs));
  const seconds = Math.ceil(msLeft / 1000);
  const low = seconds <= 5;
  return (
    <div className={`timer-ring ${low ? 'low' : ''}`} data-testid="timer" role="timer" aria-label={`${seconds} segundos`}>
      <svg viewBox="0 0 48 48">
        <circle cx="24" cy="24" r={r} className="timer-track" />
        <circle cx="24" cy="24" r={r} className="timer-bar" strokeDasharray={length} strokeDashoffset={length * (1 - fraction)}
          transform="rotate(-90 24 24)" />
      </svg>
      <span>{seconds}</span>
    </div>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
    </svg>
  );
}

/** Balão de fala: abre as reações rápidas da mesa com amigos. */
export function SpeechIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h16v11H11l-5 4v-4H4z" />
      <path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" />
    </svg>
  );
}

/** Silhueta de pessoa: entrar na conta e perfil. */
export function UserIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

/** Seta descendo para dentro de uma bandeja: instalar o jogo. */
export function InstallIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

/** Sino: avisos. */
export function BellIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 8h-17c0-1 2.500-2 2.500-8" />
      <path d="M10 21a2.200 2.200 0 0 0 4 0" />
    </svg>
  );
}

/** Dois balões ligados: chamar gente para a mesa. */
export function InviteIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="8" r="3.500" />
      <path d="M2.500 20c1-3.500 3.500-5.500 6.500-5.500s5.500 2 6.500 5.500" />
      <path d="M19 7v6M16 10h6" />
    </svg>
  );
}

const BADGE_ART: Record<string, { ribbon: string; glyph: string }> = {
  estreia: { ribbon: '#1f6e46', glyph: 'M12 7.500v7M8.500 11h7' },
  'dez-vitorias': { ribbon: '#22407a', glyph: 'M8.500 11.200l2.500 2.500 4.500-5' },
  'cinquenta-vitorias': { ribbon: '#22407a', glyph: 'M7.500 11.500l2 2 3-3.500M12.500 13.500l1 1 3-3.500' },
  veterano: { ribbon: '#5b4c33', glyph: 'M8 9l4 3 4-3M8 13l4 3 4-3' },
  'jogo-limpo': { ribbon: '#1f6e46', glyph: 'M12 7.500c-2 1-3.500 1-4.500 1 0 4 1.500 6 4.500 7.500 3-1.500 4.500-3.500 4.500-7.500-1 0-2.500 0-4.500-1z' },
  mestre: { ribbon: '#b3261e', glyph: 'M12 6.800l1.500 3.200 3.500.400-2.600 2.400.700 3.500-3.100-1.800-3.100 1.800.700-3.500-2.600-2.400 3.500-.400z' },
  podio: { ribbon: '#b3261e', glyph: 'M7 15.500v-3h3.300v-3h3.400v4h3.300v2z' },
  campeao: { ribbon: '#7a1420', glyph: 'M7.500 14.500l-1-6 3 2.500 2.500-4 2.500 4 3-2.500-1 6z' },
};

/** Medalha de uma insígnia: fita na cor do tipo e um sinal gravado no disco. */
export function BadgeIcon({ id, size = 20 }: { id: string; size?: number }) {
  const art = BADGE_ART[id] ?? BADGE_ART.estreia!;
  return (
    <svg viewBox="0 0 24 28" width={size * (24 / 28)} height={size} className="badge-icon" aria-hidden="true">
      <path d="M7 16l-2.500 11 4-2 3.500 3 3.500-3 4 2L17 16z" fill={art.ribbon} stroke="#17110a" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="12" cy="11.200" r="10" fill="#b8892a" stroke="#17110a" strokeWidth="1" />
      <circle cx="12" cy="11.200" r="7.800" fill="#e3c063" />
      <path d={art.glyph} fill="none" stroke="#5a3f08" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
