/**
 * Ferramentas da roça: o que cada uma faz num canteiro e o desenho dela
 * (o mesmo desenho serve de botão e de cursor do mouse).
 * Escolher a ação pela ferramenta é só da tela: quem decide se vale é o servidor.
 */
import type { CropId, FarmAction, PlotView, ProblemKind } from '../engine';

export type Tool = 'mao' | 'enxada' | 'regador' | 'catar' | 'colher' | 'semente' | 'adubo';

export const TOOLS: { id: Tool; name: string; hint: string }[] = [
  { id: 'mao', name: 'Mão', hint: 'Faz o que o canteiro pede: colhe, cuida ou mostra como está.' },
  { id: 'semente', name: 'Sementes', hint: 'Planta a semente escolhida nos canteiros vazios.' },
  { id: 'adubo', name: 'Adubo', hint: 'Corta pela metade o tempo que falta para a planta ficar madura.' },
  { id: 'enxada', name: 'Enxada', hint: 'Capina o mato.' },
  { id: 'regador', name: 'Regador', hint: 'Molha a terra seca.' },
  { id: 'catar', name: 'Catar', hint: 'Tira a lagarta.' },
  { id: 'colher', name: 'Cesto', hint: 'Colhe o que está maduro.' },
];

/** As que ficam sempre à vista: a Mão já resolve mato, seca, lagarta e colheita. As outras abrem em "Mais". */
export const MAIN_TOOLS: readonly Tool[] = ['mao', 'semente', 'adubo'];

/** Problema que cada ferramenta resolve. */
const FIXES: Partial<Record<Tool, ProblemKind>> = { enxada: 'mato', regador: 'seca', catar: 'praga' };

/**
 * Ação de uma ferramenta num canteiro, pelo que a tela vê agora; null se ela não serve ali.
 * `ripe` vem do relógio da tela.
 */
export function toolAction(tool: Tool, plot: PlotView, index: number, ripe: boolean, seed: CropId | null): FarmAction | null {
  if (!plot.crop) return tool === 'semente' && seed ? { type: 'plant', plot: index, crop: seed } : null;
  if (ripe) return tool === 'mao' || tool === 'colher' ? { type: 'harvest', plot: index } : null;
  if (tool === 'adubo') return { type: 'useItem', item: 'adubo', plot: index };
  const fix = FIXES[tool];
  if (fix) return plot.problems.includes(fix) ? { type: 'tend', plot: index, problem: fix } : null;
  if (tool === 'mao' && plot.problems[0]) return { type: 'tend', plot: index, problem: plot.problems[0] };
  return null;
}

/** Ferramenta que resolve um problema (para a mão mostrar o efeito certo). */
export const toolFor: Record<ProblemKind, Tool> = { mato: 'enxada', seca: 'regador', praga: 'catar' };

/** Traço comum (a espessura vem à parte: atributo repetido quebra o SVG). */
const O = 'stroke="#3a120d" stroke-linejoin="round" stroke-linecap="round"';
const W = 'stroke-width="2"';

/** Desenhos 32×32 de cada ferramenta. */
const SVG: Record<Tool, string> = {
  mao: `<path ${O} ${W} fill="#f3c08a" d="M9 29 C6 24 5 20 6 17 L8 15 L10 18 V7 a2 2 0 0 1 4 0 V14 V5 a2 2 0 0 1 4 0 V14 V6 a2 2 0 0 1 4 0 V15 V9 a2 2 0 0 1 4 0 V20 C26 25 24 28 21 29 Z"/>`,
  enxada: `<path ${O} fill="none" stroke-width="3.5" d="M6 29 L22 8"/><path stroke="#a4682e" stroke-width="2" d="M6 29 L22 8"/><path ${O} ${W} fill="#9fb1b8" d="M17 5 L28 8 L26 14 L20 10 Z"/>`,
  regador: `<path ${O} ${W} fill="#4fa3c7" d="M7 13 H21 L20 27 H8 Z"/><path ${O} ${W} fill="none" d="M10 13 C10 7 18 7 18 13"/><path ${O} ${W} fill="#4fa3c7" d="M21 16 L29 9 L30 11 L22 21 Z"/><circle cx="29" cy="16" r="1.5" fill="#8fd4f5"/><circle cx="27" cy="20" r="1.5" fill="#8fd4f5"/>`,
  catar: `<path ${O} ${W} fill="#d9eef2" d="M9 10 H23 V27 a2 2 0 0 1 -2 2 H11 a2 2 0 0 1 -2 -2 Z"/><rect ${O} ${W} x="8" y="6" width="16" height="5" rx="1.5" fill="#b0692e"/><g ${O} ${W} fill="#8bd24a"><circle cx="12" cy="22" r="2.5"/><circle cx="16" cy="21" r="2.5"/><circle cx="20" cy="22" r="2.5"/></g>`,
  colher: `<path ${O} fill="none" stroke-width="2.5" d="M9 15 C9 5 23 5 23 15"/><path ${O} ${W} fill="#d79a4a" d="M4 14 H28 L25 28 H7 Z"/><path stroke="#a8692b" stroke-width="1.5" d="M6 19 H26 M7 24 H25 M12 14 L11 28 M20 14 L21 28"/>`,
  adubo: `<path ${O} ${W} fill="#8a6a3a" d="M7 10 L25 10 L27 28 H5 Z"/><path ${O} ${W} fill="#a8854a" d="M7 10 C10 6 22 6 25 10"/><path ${O} ${W} fill="#5c9e40" d="M16 24 C12 22 11 18 13 15 C16 16 17 20 16 24 C17 20 19 17 22 16 C23 20 20 23 16 24 Z"/>`,
  semente: `<path ${O} ${W} fill="#e6c98f" d="M8 11 C8 8 11 6 16 6 C21 6 24 8 24 11 L26 26 C26 28 24 29 16 29 C8 29 6 28 6 26 Z"/><path ${O} ${W} fill="none" d="M10 10 C13 12 19 12 22 10"/><g fill="#5a3a1a"><ellipse cx="13" cy="20" rx="1.6" ry="2.2"/><ellipse cx="18" cy="18" rx="1.6" ry="2.2"/><ellipse cx="17" cy="24" rx="1.6" ry="2.2"/></g>`,
};

/** Desenho da ferramenta como endereço de imagem (botão e cursor). */
export function toolImage(tool: Tool): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">${SVG[tool]}</svg>`)}`;
}

/** Cursor do mouse com a ferramenta; a ponta fica no canto de baixo à esquerda. */
export function toolCursor(tool: Tool): string {
  return `url("${toolImage(tool)}") 4 28, pointer`;
}
