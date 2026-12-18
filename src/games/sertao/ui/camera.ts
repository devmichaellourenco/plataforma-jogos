/**
 * Câmera da cena: zoom e deslocamento sobre o retângulo de base (o da tela larga ou o do celular).
 * Só tela: não mexe em nada da roça.
 */
export interface Camera {
  /** 1 é a cena inteira; até MAX_ZOOM. */
  zoom: number;
  /** Centro da vista, em unidades da cena. */
  x: number;
  y: number;
}

export type Box = readonly [number, number, number, number];

export const WIDE_BOX: Box = [0, 30, 1000, 570];
export const COMPACT_BOX: Box = [80, 110, 800, 490];
export const MAX_ZOOM = 2.5;

/**
 * Celular: o que precisa caber inteiro ao abrir (casa, canteiros, galinheiro, curral e casa de farinha,
 * já nos lugares do celular), em unidades da cena.
 */
export const COMPACT_CONTENT: Box = [88, 70, 728, 680];

/**
 * Retângulo de base do celular, no formato da tela: o conteúdo fica o maior possível na faixa livre
 * entre `top` e `bottom` pixels (da borda de cima e de baixo da cena), centrado nela.
 */
export function fitBox(content: Box, width: number, height: number, top: number, bottom: number): Box {
  const free = Math.max(1, height - top - bottom);
  const scale = Math.min(width / content[2], free / content[3]);
  const w = width / scale;
  const h = height / scale;
  const cx = content[0] + content[2] / 2;
  const cy = content[1] + content[3] / 2;
  return [cx - w / 2, cy - (top + free / 2) / scale, w, h];
}

export const homeCamera = (box: Box): Camera => ({ zoom: 1, x: box[0] + box[2] / 2, y: box[1] + box[3] / 2 });

/** Mantém o zoom entre 1 e o máximo e a vista dentro da cena. */
export function clampCamera(cam: Camera, box: Box): Camera {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, cam.zoom));
  const w = box[2] / zoom;
  const h = box[3] / zoom;
  const x = Math.min(box[0] + box[2] - w / 2, Math.max(box[0] + w / 2, cam.x));
  const y = Math.min(box[1] + box[3] - h / 2, Math.max(box[1] + h / 2, cam.y));
  return { zoom, x, y };
}

/** `dx` desloca a vista para o lado (o roçado fica à direita da horta). */
export function viewBoxOf(cam: Camera, box: Box, dx = 0): string {
  const w = box[2] / cam.zoom;
  const h = box[3] / cam.zoom;
  return `${(cam.x - w / 2 + dx).toFixed(1)} ${(cam.y - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
}

/** Quantas unidades da cena cabem em 1 pixel da tela (o SVG usa "meet": vale o lado mais apertado). */
export function unitsPerPixel(cam: Camera, box: Box, rect: { width: number; height: number }): number {
  return Math.max(box[2] / cam.zoom / rect.width, box[3] / cam.zoom / rect.height);
}

/** Zoom mantendo parado o ponto da cena que está sob (px, py) da tela. */
export function zoomAt(cam: Camera, box: Box, rect: { left: number; top: number; width: number; height: number }, px: number, py: number, zoom: number): Camera {
  const u = unitsPerPixel(cam, box, rect);
  const sx = cam.x + (px - (rect.left + rect.width / 2)) * u;
  const sy = cam.y + (py - (rect.top + rect.height / 2)) * u;
  const next = { ...cam, zoom: Math.min(MAX_ZOOM, Math.max(1, zoom)) };
  const u2 = unitsPerPixel(next, box, rect);
  return clampCamera({ zoom: next.zoom, x: sx - (px - (rect.left + rect.width / 2)) * u2, y: sy - (py - (rect.top + rect.height / 2)) * u2 }, box);
}
