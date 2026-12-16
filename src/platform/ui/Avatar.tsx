import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { BADGES } from '../accounts/badges';
import { BadgeIcon, UserIcon } from './Pieces';

interface AvatarKit {
  Avatar?: ComponentType<{ id: string; size?: number }>;
  avatars: readonly string[];
}

const AvatarContext = createContext<AvatarKit>({ avatars: [] });

/** Entrega às telas da plataforma os avatares que o jogo desenha. */
export function AvatarProvider({ Avatar, avatars = [], children }: { Avatar?: AvatarKit['Avatar']; avatars?: readonly string[]; children: ReactNode }) {
  return <AvatarContext.Provider value={{ Avatar, avatars }}>{children}</AvatarContext.Provider>;
}

export function useAvatars(): readonly string[] {
  return useContext(AvatarContext).avatars;
}

/** Avatar de uma conta; sem escolha (ou sem arte do jogo), a silhueta padrão. */
export function PlayerAvatar({ id, size = 32 }: { id: string; size?: number }) {
  const { Avatar, avatars } = useContext(AvatarContext);
  if (Avatar && avatars.includes(id)) return <Avatar id={id} size={size} />;
  return (
    <span className="avatar avatar-blank" style={{ width: size, height: size }} aria-hidden="true">
      <UserIcon size={Math.round(size * 0.58)} />
    </span>
  );
}

/** Fileira de insígnias conquistadas; `max` corta as que não cabem. */
export function BadgeRow({ badges, size = 18, max = 8 }: { badges: string[]; size?: number; max?: number }) {
  const known = BADGES.filter((b) => badges.includes(b.id));
  if (!known.length) return null;
  return (
    <span className="badge-row" aria-label={`Insígnias: ${known.map((b) => b.title).join(', ')}`}>
      {known.slice(-max).map((b) => (
        <span key={b.id} title={`${b.title}: ${b.text}`}><BadgeIcon id={b.id} size={size} /></span>
      ))}
    </span>
  );
}
