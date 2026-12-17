import { useEffect, useState } from 'react';
import type { Transaction, TransactionKind } from '../wallet';
import { chips } from './format';
import { ChipIcon } from './Pieces';
import { useOpenWallet } from './wallet-context';

const KIND_TEXT: Record<TransactionKind, string> = {
  starter: 'Boas-vindas',
  entry_fee: 'Entrada na mesa',
  prize: 'Prêmio de partida',
  refund: 'Entrada devolvida',
  challenge: 'Desafio da semana',
  season: 'Prêmio da temporada',
  exchange: 'Câmbio',
};

/** Saldo e extrato de fichas. */
export function WalletPanel({ onClose }: { onClose: () => void }) {
  const { wallet, balance } = useOpenWallet();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  useEffect(() => {
    let alive = true;
    wallet.getTransactions().then((t) => alive && setTransactions(t)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [wallet]);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Suas fichas">
      <div className="modal">
        <h2>Suas fichas</h2>
        <p className="big-balance"><ChipIcon size={30} /> <b data-testid="wallet-balance">{balance === null ? '...' : chips(balance)}</b></p>
        <p className="profile-hint">Fichas são só de brincadeira: não se compram, não se vendem e não viram dinheiro.</p>
        <ul className="statement">
          {transactions.length === 0 && <li>Nenhuma movimentação ainda.</li>}
          {transactions.map((tx) => (
            <li key={tx.id}>
              <div>
                <strong>{KIND_TEXT[tx.kind]}</strong>
                <small>{new Date(tx.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small>
              </div>
              <b className={tx.amount >= 0 ? 'in' : 'out'}>{tx.amount >= 0 ? '+' : '−'} {Math.abs(tx.amount).toLocaleString('pt-BR')}</b>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
}
