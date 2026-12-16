/**
 * Perfil público: o que os outros veem de uma conta, à mesa e no ranking.
 * Apelido, avatar, pontos e insígnias. Nunca o e-mail.
 */
import type { RatingStore } from '../rating/elo';
import { RATING } from '../rating/elo';
import type { SeasonResult } from '../rating/seasons';
import type { RecordStore } from '../records/records';
import { badgesFor } from './badges';
import type { Account } from './types';

export interface PublicProfile {
  nickname: string;
  /** Id do avatar; '' para o desenho padrão. */
  avatar: string;
  rating: number;
  badges: string[];
}

export interface ProfileDeps {
  findAccount: (id: string) => Account | null;
  records: Pick<RecordStore, 'stats'>;
  ratings: Pick<RatingStore, 'getRating'>;
  seasonResults: (accountId: string) => SeasonResult[];
}

export class Profiles {
  constructor(private deps: ProfileDeps) {}

  of(accountId: string): PublicProfile | null {
    const account = this.deps.findAccount(accountId);
    if (!account) return null;
    const rating = this.deps.ratings.getRating(accountId)?.rating ?? RATING.start;
    return {
      nickname: account.nickname,
      avatar: account.avatar,
      rating,
      badges: badgesFor({ stats: this.deps.records.stats(accountId), rating, seasons: this.deps.seasonResults(accountId) }),
    };
  }
}
