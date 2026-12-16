/**
 * Insígnias: conquistas que aparecem no perfil e à mesa. São calculadas na hora a partir do
 * que o servidor já guarda (partidas, pontos e temporadas): nada a conceder, nada a perder.
 */
import type { PlayerStats } from '../records/records';

export interface Badge {
  id: string;
  title: string;
  text: string;
}

export const BADGES: readonly Badge[] = [
  { id: 'estreia', title: 'Estreia', text: 'Jogou a primeira partida online.' },
  { id: 'dez-vitorias', title: 'Dez vitórias', text: 'Venceu 10 partidas online.' },
  { id: 'cinquenta-vitorias', title: 'Cinquenta vitórias', text: 'Venceu 50 partidas online.' },
  { id: 'veterano', title: 'Veterano', text: 'Jogou 100 partidas online.' },
  { id: 'jogo-limpo', title: 'Jogo limpo', text: 'Jogou 20 partidas sem abandonar nenhuma.' },
  { id: 'mestre', title: 'Mestre', text: 'Chegou a 1.200 pontos de habilidade.' },
  { id: 'podio', title: 'Pódio', text: 'Terminou uma temporada entre os 3 primeiros.' },
  { id: 'campeao', title: 'Campeão', text: 'Venceu uma temporada.' },
];

export const MASTER_RATING = 1200;

export interface BadgeFacts {
  stats: PlayerStats;
  rating: number;
  /** Temporadas fechadas: colocação (0 = não concorreu) e pontos no fim. */
  seasons: { place: number; rating: number }[];
}

/** Ids das insígnias conquistadas, na ordem de `BADGES`. */
export function badgesFor({ stats, rating, seasons }: BadgeFacts): string[] {
  const earned: Record<string, boolean> = {
    estreia: stats.played >= 1,
    'dez-vitorias': stats.won >= 10,
    'cinquenta-vitorias': stats.won >= 50,
    veterano: stats.played >= 100,
    'jogo-limpo': stats.played >= 20 && stats.abandoned === 0,
    mestre: rating >= MASTER_RATING || seasons.some((s) => s.rating >= MASTER_RATING),
    podio: seasons.some((s) => s.place >= 1 && s.place <= 3),
    campeao: seasons.some((s) => s.place === 1),
  };
  return BADGES.filter((b) => earned[b.id]).map((b) => b.id);
}
