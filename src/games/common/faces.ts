import { AVATARS, avatarFor } from './avatars';

/**
 * Rosto de cada lugar da mesa. Dois lugares com o mesmo rosto confundem: sem perfil escolhido, quem repete
 * passa para o personagem seguinte. Igual em todas as telas: primeiro quem escolheu rosto ou tem nome de
 * personagem (a turma do bar), depois os outros na ordem dos lugares.
 */
export function seatFaces(players: readonly { id: string; name: string }[], profiles: Record<string, { avatar?: string } | undefined>): Record<string, string> {
  const faces: Record<string, string> = {};
  const own = (p: { id: string; name: string }) => !!profiles[p.id]?.avatar || AVATARS.includes(p.name.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase());
  for (const p of [...players.filter(own), ...players.filter((x) => !own(x))]) {
    let face = profiles[p.id]?.avatar || avatarFor(p.name);
    const used = new Set(Object.values(faces));
    if (!profiles[p.id]?.avatar) for (let k = 0; used.has(face) && k < AVATARS.length; k++) face = AVATARS[(AVATARS.indexOf(face) + 1) % AVATARS.length]!;
    faces[p.id] = face;
  }
  return faces;
}
