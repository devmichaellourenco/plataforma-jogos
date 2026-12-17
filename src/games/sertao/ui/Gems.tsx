/**
 * Joias: o ícone e a loja. A compra hoje é simulada: nada é cobrado, nenhum dado de pagamento é pedido.
 * Quem credita é o servidor, pelo mesmo caminho que um pagamento de verdade vai usar.
 */
import { useEffect, useState } from 'react';
import type { FarmView } from '../engine';
import { farmApi } from '../client';

export function GemIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="gem-icon">
      <g stroke="#3a120d" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M6 3 H18 L22 9 L12 22 L2 9 Z" fill="#3fc1a5" />
        <path d="M2 9 H22 M6 3 L9 9 L12 3 L15 9 L18 3 M9 9 L12 22 L15 9" fill="none" />
      </g>
      <path d="M7 5 L8.5 8" stroke="#e8fff8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

type Store = Awaited<ReturnType<typeof farmApi.gemStore>>;

/** Loja de joias, num diálogo: escolher o pacote e confirmar a compra de teste. */
export function GemShop({ onClose, onBought, onError }: { onClose: () => void; onBought: (farm: FarmView, gems: number) => void; onError: (text: string) => void }) {
  const [store, setStore] = useState<Store | null>(null);
  const [pick, setPick] = useState<Store['packs'][number] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    farmApi.gemStore().then((s) => { if (alive) setStore(s); }, (err: Error) => onError(err.message));
    return () => { alive = false; };
  }, [onError]);

  async function confirm() {
    if (!pick || busy) return;
    setBusy(true);
    try {
      const farm = await farmApi.buyGems(pick.id);
      onBought(farm, pick.gems);
    } catch (err) {
      onError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gems-title" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal gem-shop">
        <h2 id="gems-title"><GemIcon size={26} /> Loja de joias</h2>
        <p className="test-banner">Compra de teste: nada é cobrado. Nenhum dado de pagamento é pedido.</p>
        {!store ? <p>Abrindo a loja...</p> : store.mode === 'off' ? <p>A loja de joias está fechada.</p> : pick ? (
          <>
            <p>Você vai receber <b>{pick.gems} joias</b> ({pick.name}). Preço de exemplo: {pick.price}, que <b>não</b> será cobrado.</p>
            <div className="row">
              <button type="button" className="primary" autoFocus disabled={busy} onClick={() => void confirm()}>Confirmar compra de teste</button>
              <button type="button" onClick={() => setPick(null)}>Voltar</button>
            </div>
          </>
        ) : (
          <>
            <p className="sertao-note">Joias deixam canteiros prontos na hora, compram adubo e ajudante sem limite e pagam canteiros, casas e melhorias. Só valem na roça: não viram tostões nem fichas.</p>
            <ul className="gem-packs">
              {store.packs.map((p) => (
                <li key={p.id}>
                  <button type="button" disabled={store.left === 0} onClick={() => setPick(p)}>
                    <GemIcon size={34} />
                    <b>{p.gems} joias</b>
                    <small>{p.name}</small>
                    <span className="gem-price">{p.price}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="sertao-note">{store.left > 0 ? `Compras de teste que restam hoje: ${store.left}.` : 'As compras de teste de hoje acabaram. Volte amanhã.'}</p>
          </>
        )}
        {!pick && <div className="row"><button type="button" onClick={onClose}>Fechar</button></div>}
      </div>
    </div>
  );
}
