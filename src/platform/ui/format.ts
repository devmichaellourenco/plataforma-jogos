/** 1.000 fichas */
export function chips(n: number): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? 'ficha' : 'fichas'}`;
}
