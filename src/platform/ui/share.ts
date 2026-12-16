/** Manda um convite pelo compartilhamento do aparelho; sem ele, copia o texto. */
export async function shareText(text: string): Promise<'shared' | 'copied' | null> {
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    // Cancelou o compartilhamento: nada a fazer.
    return null;
  }
}
