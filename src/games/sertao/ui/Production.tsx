/**
 * Produção da fazenda: galinhas, cabras do curral e casa de farinha.
 * Só mostra a visão e envia ações; quem conta o tempo e confere o celeiro é o servidor.
 */
import { ANIMALS, CROP, IMPROVEMENTS, MILL, PRODUCTS, ripenGems, type FarmAction, type FarmView, type ProductId } from '../engine';
import { CropIcon } from './art';
import { GemIcon } from './Gems';

/** Ovo, jarro de leite e saco de farinha. */
export function ProductIcon({ product, size = 36 }: { product: ProductId; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="product-icon">
      <g stroke="#3a120d" strokeWidth="2" strokeLinejoin="round">
        {product === 'ovo' && <><ellipse cx="16" cy="18" rx="9" ry="11" fill="#fff4dc" /><path d="M11 13 C12 10 14 9 15 9" fill="none" stroke="#fff" strokeWidth="2" /></>}
        {product === 'leite' && <><path d="M10 9 H22 L24 28 H8 Z" fill="#fdfdf6" /><path d="M10 9 L12 4 H20 L22 9" fill="#c99a5a" /><path d="M9 17 H23" fill="none" stroke="#9fd0ea" strokeWidth="3" /></>}
        {product === 'farinha' && <><path d="M7 28 C5 20 7 12 10 8 H22 C25 12 27 20 25 28 Z" fill="#f1e3c0" /><path d="M10 8 C13 5 19 5 22 8" fill="#e6cf98" /><path d="M11 18 H21 M12 22 H20" fill="none" strokeWidth="1.5" /></>}
      </g>
    </svg>
  );
}

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

interface Props {
  view: FarmView;
  now: number;
  onAct: (action: FarmAction, from: HTMLElement) => void;
  onShop: () => void;
  /** Tempo restante em texto ("12 min"). */
  timeLeft: (ms: number) => string;
}

export function Production({ view, now, onAct, onShop, timeLeft }: Props) {
  const mandioca = view.barn.mandioca ?? 0;
  const queue = view.mill.queue;
  const done = queue.filter((t) => t <= now).length;
  const waiting = queue.length > done ? queue[queue.length - 1]! - now : 0;
  const farinha = IMPROVEMENTS.find((x) => x.id === 'farinha')!;
  return (
    <div className="production">
      <p className="sertao-note">Os bichos produzem sozinhos até encher. Volte, recolha e venda no celeiro (ou guarde).</p>
      <ul className="animals">
        {view.animals.map((a) => {
          const info = ANIMALS[a.product];
          const need = info.needs && IMPROVEMENTS.find((x) => x.id === info.needs)!;
          return (
            <li key={a.product} className={a.ready > 0 ? 'ready' : ''}>
              <ProductIcon product={a.product} size={42} />
              <span>
                <b>{info.who}</b>
                {!a.open && need ? <small>Chegam com {need.name.toLowerCase()} (nível {need.level}).</small> : (
                  <>
                    <span className="fill" aria-label={`${a.ready} de ${a.cap}`}>{Array.from({ length: a.cap }, (_, i) => <i key={i} className={i < a.ready ? 'on' : ''} />)}</span>
                    <small>{a.ready >= a.cap ? 'Cheio: recolha para voltar a produzir.' : a.nextAt ? `Próximo em ${timeLeft(a.nextAt - now)}.` : ''} {PRODUCTS[a.product].price} tostões cada.</small>
                  </>
                )}
              </span>
              {a.open && (
                <button type="button" className="primary" disabled={a.ready === 0} onClick={(e) => onAct({ type: 'collect', product: a.product }, e.currentTarget)}>
                  Recolher{a.ready > 0 ? ` ${a.ready}` : ''}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mill">
        <h3>Casa de farinha</h3>
        {!view.mill.open ? (
          <p className="sertao-note">Com a casa de farinha (nível {farinha.level}, na Fazenda), {MILL.mandioca} mandiocas viram um saco de farinha em {timeLeft(MILL.makeMs)}. O saco vale {PRODUCTS.farinha.price} tostões.</p>
        ) : (
          <>
            <p className="sertao-note">{MILL.mandioca} mandiocas viram um saco de farinha ({PRODUCTS.farinha.price} tostões) em {timeLeft(MILL.makeMs)}. Cabem {MILL.slots} fornadas na fila.</p>
            <ol className="mill-queue">
              {Array.from({ length: MILL.slots }, (_, i) => {
                const t = queue[i];
                return (
                  <li key={i} className={t === undefined ? 'empty' : t <= now ? 'done' : 'busy'}>
                    {t === undefined ? <small>Vazia</small> : <><ProductIcon product="farinha" size={30} /><small>{t <= now ? 'Pronta' : `${timeLeft(t - now)} (${hhmm(t)})`}</small></>}
                  </li>
                );
              })}
            </ol>
            <div className="row">
              <button type="button" disabled={mandioca < MILL.mandioca || queue.length >= MILL.slots} onClick={(e) => onAct({ type: 'mill' }, e.currentTarget)}>
                Fazer farinha: <CropIcon crop="mandioca" size={18} /> {MILL.mandioca} <small>(tem {mandioca})</small>
              </button>
              <button type="button" className="primary" disabled={done === 0} onClick={(e) => onAct({ type: 'collect', product: 'farinha' }, e.currentTarget)}>
                Recolher{done > 0 ? ` ${done}` : ''}
              </button>
              {waiting > 0 && (
                <button type="button" className="gem-btn" onClick={(e) => (view.gems < ripenGems(waiting) ? onShop() : onAct({ type: 'millNow' }, e.currentTarget))}>
                  Tudo pronto agora: <GemIcon size={15} /> {ripenGems(waiting)}
                </button>
              )}
            </div>
            {mandioca < MILL.mandioca && <p className="sertao-note">Plante {CROP.mandioca.name.toLowerCase()} para encher a fila.</p>}
          </>
        )}
      </div>
    </div>
  );
}
