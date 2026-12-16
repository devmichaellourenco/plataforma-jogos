import type { AccountApi } from '../accounts/client';
import type { Coins, Transaction, WalletService } from './types';

/** Carteira de quem entrou na conta: saldo e extrato vêm do servidor. */
export class HttpWalletService implements WalletService {
  constructor(private api: AccountApi) {}

  async getBalance(): Promise<Coins> {
    return (await this.api.me())?.balance ?? 0;
  }

  getTransactions(): Promise<Transaction[]> {
    return this.api.transactions();
  }
}
