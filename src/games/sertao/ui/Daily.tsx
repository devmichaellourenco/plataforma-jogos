/**
 * O dia na roça: presente do dia, pedidos do atravessador e o armazém de itens (adubo e ajudante).
 * Só mostra a visão e envia ações; quem confere preço, limite e celeiro é o servidor.
 */
import { CROP, DAILY, ITEMS, type FarmAction, type FarmView, type ItemId } from '../engine';
import { CoinIcon, CropIcon } from './art';
import { GemIcon } from './Gems';
import { toolImage } from './tools';

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

function HelperIcon({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <g stroke="#3a120d" strokeWidth="2" strokeLinejoin="round">
        <path d="M5 12 C5 7 27 7 27 12 L23 12 C23 8 9 8 9 12 Z" fill="#b5793a" />
        <circle cx="16" cy="15" r="6" fill="#d9a06b" />
        <path d="M8 30 C8 23 24 23 24 30 Z" fill="#4f8f3a" />
      </g>
    </svg>
  );
}

interface Props {
  view: FarmView;
  now: number;
  onAct: (action: FarmAction, from: HTMLElement) => void;
  /** Abre a loja de joias (quando faltam joias). */
  onShop: () => void;
}

export function Daily({ view, now, onAct, onShop }: Props) {
  const giftCoins = DAILY.giftCoins * view.level * Math.min(view.streak, DAILY.giftMaxStreak);
  const helperOn = view.helperUntil > now;
  return (
    <section className="daily" id="dia" aria-label="Dia na roça">

      <div className={`gift ${view.giftReady ? 'ready' : ''}`}>
        <svg viewBox="0 0 32 32" width="44" height="44" aria-hidden="true" className="gift-box">
          <g stroke="#3a120d" strokeWidth="2" strokeLinejoin="round">
            <rect x="5" y="13" width="22" height="15" fill="#e0703a" /><rect x="3" y="9" width="26" height="6" fill="#f2a524" />
            <path d="M16 9 V28" stroke="#ffc233" strokeWidth="4" /><path d="M16 9 V28" fill="none" />
            <path d="M16 9 C12 3 7 5 10 9 Z M16 9 C20 3 25 5 22 9 Z" fill="#ffc233" />
          </g>
        </svg>
        <div>
          <b>Presente do dia</b>
          <small>
            {view.giftReady ? `${view.streak}º dia seguido: ` : `Pego hoje (${view.streak}º dia seguido). `}
            {view.giftReady ? <>+{giftCoins} tostões</> : 'Volte amanhã para não perder a sequência.'}
            {view.giftReady && view.streak % DAILY.giftBonusEvery === 0 && ` + ${DAILY.giftBonusAdubo} adubos`}
          </small>
          <span className="streak" aria-label={`${view.streak} de ${DAILY.giftBonusEvery} dias`}>
            {Array.from({ length: DAILY.giftBonusEvery }, (_, i) => <i key={i} className={i < (view.streak - 1) % DAILY.giftBonusEvery + (view.giftReady ? 0 : 1) ? 'on' : ''} />)}
          </span>
        </div>
        <button type="button" className="primary" disabled={!view.giftReady} onClick={(e) => onAct({ type: 'gift' }, e.currentTarget)}>
          {view.giftReady ? 'Pegar' : 'Pego'}
        </button>
      </div>

      <h3>Pedidos do atravessador</h3>
      <ul className="orders">
        {view.orders.map((o, i) => {
          const ok = o.items.every((x) => (view.barn[x.crop] ?? 0) >= x.amount);
          const missing = (items: typeof o.items) => items.filter((x) => (view.barn[x.crop] ?? 0) < x.amount).map((x) => `${x.amount - (view.barn[x.crop] ?? 0)} ${CROP[x.crop].name.toLowerCase()}`);
          return (
            <li key={i} className={o.done ? 'done' : ok ? 'ready' : ''}>
              <div className="order-items">
                {o.items.map((x) => {
                  const have = view.barn[x.crop] ?? 0;
                  return (
                    <span key={x.crop} className={`stock-icon ${have >= x.amount || o.done ? 'got' : ''}`} title={`${CROP[x.crop].name}: tem ${have} de ${x.amount}`}>
                      <CropIcon crop={x.crop} size={40} /><em className="qty">{x.amount}</em>
                    </span>
                  );
                })}
              </div>
              {!o.done && <span className={`order-need ${ok ? 'ok' : ''}`}>{ok ? 'Tem tudo no celeiro' : `Falta: ${missing(o.items).join(', ')}`}</span>}
              <span className="order-pay"><CoinIcon size={15} /> {o.coins} · +{o.xp} XP</span>
              {o.done ? <span className="owned-tag">Entregue</span> : (
                <button type="button" disabled={!ok} onClick={(e) => onAct({ type: 'deliver', order: i }, e.currentTarget)}>Entregar</button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="sertao-note">Pedidos novos todo dia à meia-noite. Pagam {Math.round((DAILY.orderCoins - 1) * 100)}% a mais que o celeiro, com XP.</p>

      <h3>Armazém de itens</h3>
      <ul className="items">
        {(Object.keys(ITEMS) as ItemId[]).map((id) => {
          const item = ITEMS[id];
          const shop = view.shop[id];
          const have = view.items[id] ?? 0;
          return (
            <li key={id}>
              {id === 'adubo' ? <img src={toolImage('adubo')} alt="" width="36" height="36" /> : <HelperIcon />}
              <span>
                <span><b>{item.name}</b> <small>· você tem {have}</small></span>
                <small>{item.about}</small>
                {id === 'ajudante' && helperOn && <small className="perk">Trabalhando até {hhmm(view.helperUntil)}.</small>}
                {id === 'adubo' && have > 0 && <small className="perk">Para usar, escolha a ferramenta Adubo e toque no canteiro.</small>}
              </span>
              <div className="item-buy">
                <button type="button" disabled={shop.left === 0 || view.coins < shop.coins} onClick={(e) => onAct({ type: 'buyItem', item: id, pay: 'coins' }, e.currentTarget)}
                  title={shop.left === 0 ? 'Com tostões, acabou por hoje' : `Ainda dá para comprar ${shop.left} hoje com tostões`}>
                  <CoinIcon size={14} /> {shop.coins}{shop.left === 0 && <small> · amanhã</small>}
                </button>
                <button type="button" className="gem-btn" title={`Sem limite por dia: ${shop.gems} ${shop.gems === 1 ? 'joia' : 'joias'}`}
                  onClick={(e) => (view.gems < shop.gems ? onShop() : onAct({ type: 'buyItem', item: id, pay: 'gems' }, e.currentTarget))}>
                  <GemIcon size={15} /> {shop.gems}
                </button>
                {id === 'ajudante' && have > 0 && (
                  <button type="button" className="primary" onClick={(e) => onAct({ type: 'useItem', item: 'ajudante' }, e.currentTarget)}>Chamar</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="sertao-note">Com tostões, cada item tem limite por dia. Com <GemIcon size={14} /> joias não tem limite.</p>
    </section>
  );
}
