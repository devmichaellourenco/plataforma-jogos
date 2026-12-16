/** A pessoa já viu (ou dispensou) o convite para a partida guiada deste jogo? Guardado neste aparelho. */
export function tutorialSeen(gameId: string): boolean {
  return localStorage.getItem(`${gameId}.tutorial`) !== null;
}

export function markTutorialSeen(gameId: string): void {
  localStorage.setItem(`${gameId}.tutorial`, 'visto');
}
