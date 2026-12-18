import type { ComponentType } from 'react';
import type { GameAction, GameModule } from '../core/game';
import type { Stake } from '../match/match';
import type { SeatProfile } from '../online/protocol';

/**
 * Contrato entre as telas da plataforma e as telas de um jogo.
 *
 * A plataforma desenha o salão (bilhete, salas, carteira, convite online),
 * a sala de espera, o topo e o abandono. O jogo entrega só o que é dele: a mesa,
 * a arte do salão e o "como se joga".
 */

/** Tudo o que a mesa de um jogo recebe, venha a partida deste aparelho ou do servidor. */
export interface TableProps<V, A> {
  view: V;
  stake: Stake | null;
  /** Prêmio já creditado (mesa paga, quando você vence). */
  prizeCredited: boolean;
  /**
   * Relógio do servidor (mesa online): quando o tempo acaba, em `Date.now()`.
   * Sem ele (undefined), a partida é contra robôs e não tem relógio.
   */
  deadlineAt?: number | null;
  /** Jogadores sem conexão agora (mesa online). */
  offline?: string[];
  /** Envia uma ação; devolve o erro, se a recusa for imediata. */
  onAct: (action: A) => string | undefined;
  onLeave: () => void;
  /** Mesa online: voltar à sala de espera com as mesmas pessoas. */
  onRematch?: () => void;
  /** Reações na tela agora (mesa online). */
  reactions?: { id: number; playerId: string; reaction: number }[];
  /** Mesa online: manda uma reação rápida (índice em `REACTIONS`). */
  onReact?: (reaction: number) => void;
  /** Perfil público de quem joga com conta, por jogador (mesa online, E30). */
  profiles?: Record<string, SeatProfile>;
}

export interface GameUI<V, A> {
  /** Logotipo; `compact` na barra do topo durante a partida. */
  Logo: ComponentType<{ compact?: boolean }>;
  /** Montado uma vez no topo do app (ex.: definições SVG das cartas). */
  Global?: ComponentType;
  /** Arte do salão, ao lado do bilhete. */
  Hero: ComponentType;
  /** "Como se joga". */
  HowToPlay: ComponentType;
  /** Desenho pequeno do jogo no cartão da página inicial. */
  Cover?: ComponentType;
  /** Uma frase sobre o jogo, no cartão da página inicial e na página do jogo. */
  tagline?: string;
  /** Cor do cartão do jogo na página inicial. */
  accent?: string;
  Table: ComponentType<TableProps<V, A>>;
  /** Desenho de um avatar e os ids que o jogador pode escolher. */
  Avatar?: ComponentType<{ id: string; size?: number }>;
  avatars?: readonly string[];
}

/** Um jogo completo para a plataforma: regras e telas. */
export interface GameKit<S, A extends GameAction, V> {
  module: GameModule<S, A, V>;
  ui: GameUI<V, A>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameKit = GameKit<any, any, any>;

/**
 * Jogo que não é mesa (ex.: a roça do Sertão Fértil): sem partida nem salão, só uma página própria
 * e um cartão na página inicial. A plataforma abre a página; o resto é do jogo.
 */
/** Uma linha da tabela "o que guardamos" da política de privacidade. */
export interface PrivacyRow {
  what: string;
  why: string;
  until: string;
}

/** O que um jogo acrescenta à política de privacidade e aos termos de uso. */
export interface LegalNotes {
  /** Dados que o jogo guarda além das mesas. */
  privacy?: PrivacyRow[];
  /** Regras próprias do jogo (moeda própria, compras, vizinhança), uma por item. */
  terms?: string[];
}

export interface PageKit {
  id: string;
  title: string;
  tagline?: string;
  Cover?: ComponentType;
  accent?: string;
  /** Linha pequena do cartão (no lugar de "2 a 4 jogadores"). */
  note?: string;
  /** A página ocupa a tela inteira abaixo do topo (sem toldo nem rolagem da página). */
  fullscreen?: boolean;
  /** A página mostra os saldos dela no topo (`PageProps.topbarSlot`), no lugar das fichas. */
  ownsTopbar?: boolean;
  legal?: LegalNotes;
  Page: ComponentType<PageProps>;
}

export interface PageProps {
  /** Volta para a página inicial. */
  onHome: () => void;
  /** Abre o "Entrar", com o motivo. */
  onLogin: (reason: string) => void;
  /** Espaço no topo, ao lado do perfil, que a página pode preencher (com createPortal). */
  topbarSlot?: HTMLElement | null;
}
