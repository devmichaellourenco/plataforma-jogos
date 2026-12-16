import { AccountApi } from '../platform/accounts/client';
import { HttpWalletService } from '../platform/wallet/http';
import type { WalletService } from '../platform/wallet';

/** Raiz de composição do site: o único lugar que escolhe implementações concretas. */
export interface Services {
  api: AccountApi;
}

export function createServices(): Services {
  return { api: new AccountApi() };
}

/** Sem conta não há carteira. */
export function walletFor(services: Services, accountId: string | null): WalletService | null {
  return accountId ? new HttpWalletService(services.api) : null;
}
