/** Personagens do bar. Só os ids: o servidor confere a escolha sem precisar do desenho (`Face.tsx`). */
export const AVATARS: readonly string[] = ['tonho', 'neide', 'betao', 'cidinha', 'juarez', 'lurdes', 'dede', 'yara'];

/** O personagem com esse nome; sem um, escolhe sempre o mesmo para o mesmo texto. */
export function avatarFor(name: string): string {
  const plain = name.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
  if (AVATARS.includes(plain)) return plain;
  const n = Array.from(name).reduce((t, ch) => (t * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return AVATARS[n % AVATARS.length]!;
}
