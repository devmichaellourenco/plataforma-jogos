/**
 * Fichas do Pé de Mesa. São só de brincadeira: não se compram, não se vendem e não viram prêmio.
 * O saldo de cada conta mora no servidor (`ledger`); a tela só lê.
 */
export type Coins = number;

/** `exchange`: câmbio de um jogo com moeda própria (ex.: tostões do Sertão Fértil). */
export type TransactionKind = 'starter' | 'entry_fee' | 'prize' | 'refund' | 'challenge' | 'season' | 'exchange';

export interface Transaction {
  id: string;
  kind: TransactionKind;
  /** Positivo entra, negativo sai. */
  amount: Coins;
  /** Saldo depois do movimento. */
  balanceAfter: Coins;
  /** Partida ou desafio a que o movimento se refere. */
  reference: string;
  createdAt: string;
}

/** Carteira de quem entrou na conta. Só leitura: quem cobra e paga é o servidor da mesa. */
export interface WalletService {
  getBalance(): Promise<Coins>;
  getTransactions(): Promise<Transaction[]>;
}
