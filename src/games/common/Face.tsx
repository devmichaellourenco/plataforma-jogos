import { useId, type ReactNode } from 'react';
import { AVATARS } from './avatars';

interface Person { bg: string; skin: string; hair: string; hairColor: string; shirt: string; extra: string }
const p = (bg: string, skin: string, hair: string, hairColor: string, shirt: string, extra = ''): Person => ({ bg, skin, hair, hairColor, shirt, extra });
const PEOPLE: Record<string, Person> = {
  tonho: p('#1f7fc4', '#c98a5b', 'bone', '#d5321f', '#fff6e0', 'bigode'),
  neide: p('#e2587a', '#8a5433', 'afro', '#2a1510', '#ffc233', 'brinco'),
  betao: p('#f2a900', '#f0bd92', 'careca', '#5b3a22', '#1f7fc4', 'barba'),
  cidinha: p('#0d8a80', '#e8ae80', 'coque', '#c9c3bd', '#d5321f', 'oculos'),
  juarez: p('#7a3fa0', '#70412a', 'curto', '#1d100c', '#f2a900', 'bigode'),
  lurdes: p('#d5321f', '#f3c8a4', 'longo', '#a8401c', '#0d8a80', 'brinco'),
  dede: p('#3f8f3a', '#a9683f', 'palha', '#e8bf62', '#fff6e0'),
  yara: p('#e8752a', '#b87546', 'longo', '#1d100c', '#7a3fa0'),
};
const INK = '#3a120d';
const line = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: 'round' } as const;

/** Busto do personagem num quadro de 64 × 66, para usar dentro de outro SVG. */
export function Bust({ id }: { id: string }) {
  const { skin, hair, hairColor: hc, shirt, extra } = PEOPLE[id] ?? PEOPLE[AVATARS[0]!]!;
  const behind: Record<string, ReactNode> = {
    afro: <circle cx="32" cy="24" r="19" fill={hc} {...line} />,
    longo: <path d="M15 26C13 6 51 6 49 26l3 24H12z" fill={hc} {...line} />,
    coque: <circle cx="32" cy="8" r="7" fill={hc} {...line} />,
  };
  const top: Record<string, ReactNode> = {
    afro: <path d="M20 24c4-9 20-9 24 0 0-14-24-14-24 0z" fill={hc} />,
    longo: <path d="M19 28c1-8 9-8 14-13 3 5 10 6 12 13C48 8 16 8 19 28z" fill={hc} />,
    coque: <path d="M18 28C16 8 48 8 46 28c-3-10-25-10-28 0z" fill={hc} {...line} />,
    curto: <path d="M18 27C15 7 49 7 46 27c-2-7-4-9-14-9s-12 2-14 9z" fill={hc} {...line} />,
    bone: <><path d="M17 23C16 6 48 6 47 23z" fill={hc} {...line} /><path d="M16 23c10-4 30-4 40 1-3 4-30 1-40-1z" fill="#8f1d12" {...line} /></>,
    palha: <><path d="M20 20C21 5 43 5 44 20z" fill={hc} {...line} /><ellipse cx="32" cy="20.5" rx="23" ry="4.5" fill={hc} {...line} /><path d="M20 18c8 2 16 2 24 0" stroke="#d5321f" strokeWidth="3" fill="none" /></>,
  };
  const extras: Record<string, ReactNode> = {
    bigode: <path d="M23 39c4-5 7-3 9-1 2-2 5-4 9 1-5 2-7 1-9-1-2 2-4 3-9 1z" fill="#2a1510" />,
    barba: <><path d="M18 31c0 20 28 20 28 0-2 6-7 5-14 5s-12 1-14-5z" fill={hc} /><path d="M27 40q5 3.500 10 0" stroke="#fff" strokeWidth="2.200" fill="none" strokeLinecap="round" /></>,
    oculos: <g fill="#ffffff88" stroke={INK} strokeWidth="1.800"><circle cx="25.500" cy="30" r="5" /><circle cx="38.500" cy="30" r="5" /><path d="M30.500 30h3" /></g>,
    brinco: <g fill="#ffc233" stroke={INK}><circle cx="17.500" cy="38" r="2.600" /><circle cx="46.500" cy="38" r="2.600" /></g>,
  };
  return (
    <>
      {behind[hair]}
      <path d="M8 66c0-14 12-17 24-17s24 3 24 17z" fill={shirt} {...line} />
      <path d="M26 42h12v8q-6 6-12 0z" fill={skin} {...line} />
      <circle cx="17.500" cy="31" r="3.500" fill={skin} {...line} /><circle cx="46.500" cy="31" r="3.500" fill={skin} {...line} />
      <path d="M18 26c0-18 28-18 28 0v5c0 18-28 18-28 0z" fill={skin} {...line} />
      <path d="M32 30.500q3 4 0 4.500" stroke={INK} strokeWidth="1.500" fill="none" />
      <path d="M22 25.500q3-2 6 0M36 25.500q3-2 6 0" stroke={INK} strokeWidth="1.700" fill="none" strokeLinecap="round" />
      {extra !== 'bigode' && extra !== 'barba' && <path d="M26 38q6 6 12 0z" fill="#fff" stroke={INK} strokeWidth="1.500" strokeLinejoin="round" />}
      {extras[extra]}
      <circle cx="25.500" cy="30" r="1.900" fill="#21140f" /><circle cx="38.500" cy="30" r="1.900" fill="#21140f" />
      {top[hair]}
    </>
  );
}

/** Rosto redondo: avatar do perfil e lugar à mesa. */
export function Face({ id, size = 48 }: { id: string; size?: number }) {
  const clip = useId();
  return (
    <svg className="face" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <clipPath id={clip}><circle cx="32" cy="32" r="32" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M0 0h64v64H0z" fill={(PEOPLE[id] ?? PEOPLE[AVATARS[0]!]!).bg} />
        <g transform="translate(3.200 5) scale(.9)"><Bust id={id} /></g>
      </g>
    </svg>
  );
}
