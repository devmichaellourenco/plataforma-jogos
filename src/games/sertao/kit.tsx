import type { PageKit } from '../../platform/ui/game-ui';
import { SertaoCover } from './ui/art';
import { FarmPage } from './ui/FarmPage';

/** O Sertão Fértil para a plataforma: não é mesa, é uma página com a roça de cada conta. */
export const sertaoKit: PageKit = {
  id: 'sertao',
  title: 'Sertão Fértil',
  tagline: 'Sua roça no sertão: plante, cuide do mato e da lagarta, colha e venda. Visite a vizinhança para ajudar e beliscar.',
  note: 'Jogo de roça · uma por conta · com vizinhos',
  Cover: SertaoCover,
  accent: '#c4612f',
  fullscreen: true,
  ownsTopbar: true,
  Page: FarmPage,
};
