/** Câmbio do armazém, na página do Sertão Fértil. */
import { useState } from 'react';
import { ChipIcon } from '../../../platform/ui/Pieces';
import { useWallet } from '../../../platform/ui/wallet-context';
import { EXCHANGE, exchangeQuote, type ExchangeDirection, type FarmView } from '../engine';
import { farmApi } from '../client';
import { CoinIcon } from './art';

/** Câmbio do armazém: tostões viram fichas da conta e fichas viram tostões, com limite por dia. */
export function Exchange({ view, onDone, onError }: { view: FarmView; onDone: (farm: FarmView, text: string) => void; onError: (text: string) => void }) {
  const { balance, refresh } = useWallet();
  const both = EXCHANGE.coinsToChipsOpen && EXCHANGE.chipsToCoinsOpen;
  const [direction, setDirection] = useState<ExchangeDirection>(EXCHANGE.coinsToChipsOpen ? 'toChips' : 'toCoins');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const toChips = direction === 'toChips';
  const qty = Number(amount);
  let quote: { get: number } | null = null;
  let problem = '';
  if (amount) {
    try {
      quote = exchangeQuote(direction, qty);
    } catch (err) {
      problem = (err as Error).message;
    }
  }
  const left = toChips ? view.exchangeLeft.coins : view.exchangeLeft.chips;
  const n = (v: number) => v.toLocaleString('pt-BR');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!quote || busy) return;
    setBusy(true);
    try {
      const r = await farmApi.exchange(direction, qty);
      await refresh();
      setAmount('');
      onDone(r.farm, toChips ? `Trocou ${n(qty)} tostões por ${n(quote.get)} fichas.` : `Trocou ${n(qty)} fichas por ${n(quote.get)} tostões.`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="exchange" aria-label="Câmbio do armazém">
      <h2>Armazém: câmbio</h2>
      <p className="sertao-note">
        {EXCHANGE.coinsToChipsOpen && <>{EXCHANGE.coinsPerChip} tostões viram 1 ficha, até {n(EXCHANGE.coinsPerDay)} tostões por dia. </>}
        {EXCHANGE.chipsToCoinsOpen && <>1 ficha vira {EXCHANGE.coinsFromChip} tostões, até {n(EXCHANGE.chipsPerDay)} fichas por dia. </>}
        {!EXCHANGE.coinsToChipsOpen && <b>A troca de tostões por fichas está fechada por enquanto.</b>}
        {!EXCHANGE.chipsToCoinsOpen && <b> A troca de fichas por tostões está fechada por enquanto.</b>}
      </p>
      {both && (
        <div className="segmented" role="radiogroup" aria-label="Sentido do câmbio">
          <button type="button" role="radio" aria-checked={toChips} onClick={() => { setDirection('toChips'); setAmount(''); }}>Tostões → fichas</button>
          <button type="button" role="radio" aria-checked={!toChips} onClick={() => { setDirection('toCoins'); setAmount(''); }}>Fichas → tostões</button>
        </div>
      )}
      {(EXCHANGE.coinsToChipsOpen || EXCHANGE.chipsToCoinsOpen) && (<>
      <form className="exchange-form" onSubmit={(e) => void submit(e)}>
        <label>
          {toChips ? 'Tostões para trocar' : 'Fichas para trocar'}
          <input type="number" inputMode="numeric" min={toChips ? EXCHANGE.coinsPerChip : 1} step={toChips ? EXCHANGE.coinsPerChip : 1} value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder={toChips ? `você tem ${n(view.coins)}` : `você tem ${balance === null ? '...' : n(balance)}`} />
        </label>
        <button type="submit" className="primary" disabled={!quote || busy}>Trocar</button>
      </form>
      <p className="exchange-quote" aria-live="polite">
        {problem ? problem : quote ? (
          <>Você recebe {toChips ? <><ChipIcon /> {n(quote.get)} fichas</> : <><CoinIcon size={16} /> {n(quote.get)} tostões</>}</>
        ) : `Hoje ainda dá para trocar ${n(left)} ${toChips ? 'tostões' : 'fichas'}.`}
      </p>
      </>)}
    </section>
  );
}
