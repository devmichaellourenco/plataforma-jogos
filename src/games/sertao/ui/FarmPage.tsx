/**
 * Página do Sertão Fértil: a sua roça, o celeiro, as sementes e a vizinhança.
 * A tela só mostra a visão que o servidor manda e envia ações; o relógio daqui
 * serve só para o desenho e a contagem andarem entre uma resposta e outra.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChipIcon } from '../../../platform/ui/Pieces';
import { useAccount } from '../../../platform/ui/account-context';
import { useWallet } from '../../../platform/ui/wallet-context';
import type { PageProps } from '../../../platform/ui/game-ui';
import { play, type SoundName } from '../../../platform/ui/sound';
import { CROP, CROPS, EXCHANGE, PROBLEMS, exchangeQuote, stageAt, type CropId, type ExchangeDirection, type FarmAction, type FarmView, type PlotView, type ProblemKind } from '../engine';
import { farmApi } from '../client';
import type { Neighbor, Visit } from '../service';
import { CoinIcon, CropIcon, PlotArt, SertaoCover } from './art';

/** "45 s", "12 min", "3 h 20 min". */
export function timeLeft(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

const growText = (ms: number) => timeLeft(ms).replace(' s', ' seg');

const FIXED: Record<ProblemKind, string> = { mato: 'Capinou o mato.', praga: 'Catou a lagarta.', seca: 'Regou a terra.' };

/** Relógio da tela acertado com o do servidor. */
function useClock(offset: number): number {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [offset]);
  return now;
}

/** Fase e situação de um canteiro agora, pelo relógio da tela. */
function plotNow(plot: PlotView, now: number) {
  if (!plot.crop) return { stage: 0 as const, ripe: false };
  const stage = stageAt(plot.plantedAt, plot.readyAt, now);
  return { stage, ripe: stage === 3 };
}

export function FarmPage({ onHome, onLogin }: PageProps) {
  const { me } = useAccount();
  return (
    <main className="sertao">
      <div className="sertao-head">
        <a className="back-home" href="/" onClick={(e) => { e.preventDefault(); play('tap'); onHome(); }}>&lsaquo; Todos os jogos</a>
        <h1>Sertão Fértil</h1>
      </div>
      {me === undefined ? <p className="sertao-wait">Abrindo a porteira...</p>
        : me === null ? <Intro onLogin={() => onLogin('Para ter a sua roça no Sertão Fértil')} />
        : <Farm key={me.account.id} />}
    </main>
  );
}

function Intro({ onLogin }: { onLogin: () => void }) {
  return (
    <section className="sertao-intro">
      <div className="sertao-intro-art"><SertaoCover /></div>
      <div className="ticket">
        <h2>Uma roça só sua</h2>
        <p>Plante coentro, milho, jerimum, algodão e umbu. Cuide do mato, da lagarta e da terra seca, colha e venda no celeiro. Os tostões compram sementes e canteiros novos.</p>
        <p>Visite a vizinhança: ajude a cuidar da roça dos outros e belisque um pouquinho do que já está maduro.</p>
        <p className="sertao-note">Os tostões são do jogo: não se compram, não viram fichas nem dinheiro.</p>
        <button type="button" className="primary big" onClick={() => { play('tap'); onLogin(); }}>Entrar para começar</button>
      </div>
    </section>
  );
}

type Toast = { text: string; bad?: boolean; id: number };

function Farm() {
  const [view, setView] = useState<FarmView | null>(null);
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState<'roca' | 'vizinhos'>('roca');
  const [visit, setVisit] = useState<Visit | null>(null);
  const [neighbors, setNeighbors] = useState<Neighbor[] | null>(null);
  const [seed, setSeed] = useState<CropId | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [uproot, setUproot] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const busy = useRef(false);
  const now = useClock(offset);

  const say = useCallback((text: string, bad = false) => setToast({ text, bad, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  const took = useCallback((v: { now: number }) => setOffset(v.now - Date.now()), []);
  /** Pede a roça ao servidor e guarda. */
  const refresh = useCallback(() => farmApi.mine().then((v) => {
    took(v);
    setView(v);
  }, (err: Error) => say(err.message, true)), [say, took]);

  // Abre a roça e confere de tempos em tempos (problemas aparecem no servidor).
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(() => { if (!document.hidden) void refresh(); }, 20_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [refresh]);

  // Uma planta amadureceu no relógio da tela: pergunta ao servidor quanto ela dá.
  const ripening = view?.plots.some((p) => p.crop && p.amount === null && now >= p.readyAt);
  useEffect(() => {
    if (!ripening) return;
    const id = setTimeout(refresh, 300);
    return () => clearTimeout(id);
  }, [ripening, refresh]);

  /** Envia uma ação; o servidor devolve a roça nova ou o motivo da recusa. */
  async function act(action: FarmAction, done: (before: FarmView, after: FarmView) => string, sound: SoundName = 'tap') {
    if (busy.current || !view) return;
    busy.current = true;
    try {
      const after = await farmApi.act(action);
      took(after);
      say(done(view, after));
      play(sound);
      setView(after);
    } catch (err) {
      say((err as Error).message, true);
    } finally {
      busy.current = false;
    }
  }

  async function openNeighbors() {
    setTab('vizinhos');
    setVisit(null);
    try {
      setNeighbors(await farmApi.neighbors());
    } catch (err) {
      say((err as Error).message, true);
    }
  }

  async function visitAction(run: () => Promise<Visit & { rewarded?: boolean }>, text: (v: Visit & { rewarded?: boolean }) => string) {
    if (busy.current) return;
    busy.current = true;
    try {
      const v = await run();
      took(v.farm);
      setVisit(v);
      setView(v.me);
      say(text(v));
      play('tap');
    } catch (err) {
      say((err as Error).message, true);
    } finally {
      busy.current = false;
    }
  }

  if (!view) return <p className="sertao-wait">Abrindo a porteira...</p>;

  function clickPlot(i: number) {
    const plot = view!.plots[i]!;
    const { ripe } = plotNow(plot, now);
    setUproot(false);
    setSelected(i);
    if (!plot.crop) {
      if (seed) void act({ type: 'plant', plot: i, crop: seed }, () => `Plantou ${CROP[seed].name.toLowerCase()}.`);
      return;
    }
    if (ripe) {
      const crop = CROP[plot.crop];
      void act({ type: 'harvest', plot: i }, (b, a) => `Colheu ${(a.barn[crop.id] ?? 0) - (b.barn[crop.id] ?? 0)} de ${crop.name.toLowerCase()}. +${crop.xp} de experiência.`, 'flip');
      return;
    }
    const problem = plot.problems[0];
    if (problem) void act({ type: 'tend', plot: i, problem }, () => `${FIXED[problem]} +1 de experiência.`);
  }

  const levelPct = Math.min(100, ((view.xp - view.levelFrom) / (view.levelTo - view.levelFrom)) * 100);
  const barn = (Object.entries(view.barn) as [CropId, number][]).filter(([, n]) => n > 0);
  const barnValue = barn.reduce((sum, [c, n]) => sum + n * CROP[c].price, 0);
  const anyRipe = view.plots.some((p) => p.crop && plotNow(p, now).ripe && p.amount !== null);
  const sel = selected !== null ? view.plots[selected] : undefined;

  return (
    <div className="sertao-body">
      <div className="sertao-stats" aria-live="polite">
        <span className="coins" title="Tostões"><CoinIcon /> <b data-testid="coins">{view.coins.toLocaleString('pt-BR')}</b> tostões</span>
        <span className="level" title={`${view.xp} de experiência`}>
          <b>Nível {view.level}</b>
          <span className="xp-bar"><span style={{ width: `${levelPct}%` }} /></span>
          <small>{view.xp - view.levelFrom}/{view.levelTo - view.levelFrom}</small>
        </span>
      </div>
      <div className="segmented sertao-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'roca'} onClick={() => { play('tap'); setTab('roca'); setVisit(null); }}>Minha roça</button>
        <button type="button" role="tab" aria-selected={tab === 'vizinhos'} onClick={() => { play('tap'); void openNeighbors(); }}>Vizinhança</button>
      </div>

      {tab === 'roca' ? (
        <>
          <section className="field" aria-label="Canteiros">
            {view.plots.map((plot, i) => {
              const { stage, ripe } = plotNow(plot, now);
              const label = !plot.crop ? `Canteiro ${i + 1}, vazio` : `${CROP[plot.crop].name}, ${ripe ? 'madura' : `pronta em ${timeLeft(plot.readyAt - now)}`}${plot.problems.length ? `, precisa: ${plot.problems.map((p) => PROBLEMS[p].fix.toLowerCase()).join(' e ')}` : ''}`;
              return (
                <button key={i} type="button" className={`plot ${selected === i ? 'selected' : ''} ${ripe ? 'ripe' : ''} ${plot.problems.length ? 'trouble' : ''}`}
                  aria-label={label} onClick={() => clickPlot(i)}>
                  <PlotArt crop={plot.crop} stage={stage} problems={plot.problems} />
                  {plot.crop && !ripe && <span className="plot-time">{timeLeft(plot.readyAt - now)}</span>}
                  {plot.problems.length > 0 && <span className="plot-need">{PROBLEMS[plot.problems[0]!].fix}</span>}
                  {ripe && <span className="plot-need ripe">Colher</span>}
                  {!plot.crop && seed && <span className="plot-hint">Plantar</span>}
                </button>
              );
            })}
          </section>

          <div className="field-tools">
            <button type="button" className="primary" disabled={!anyRipe} onClick={() => void act({ type: 'harvestAll' }, (b, a) => {
              const got = (Object.keys(a.barn) as CropId[]).reduce((n, c) => n + (a.barn[c] ?? 0) - (b.barn[c] ?? 0), 0);
              return `Colheu ${got} de uma vez. +${a.xp - b.xp} de experiência.`;
            }, 'flip')}>Colher tudo</button>
            {view.nextPlot ? (
              <button type="button" disabled={view.level < view.nextPlot.level || view.coins < view.nextPlot.price}
                onClick={() => void act({ type: 'buyPlot' }, () => 'Canteiro novo na roça.')}>
                Comprar canteiro: <CoinIcon size={16} /> {view.nextPlot.price}{view.level < view.nextPlot.level ? ` (nível ${view.nextPlot.level})` : ''}
              </button>
            ) : <span className="sertao-note">A roça está no tamanho máximo.</span>}
          </div>

          {sel?.crop && (
            <section className="plot-info">
              <CropIcon crop={sel.crop} size={44} />
              <div>
                <b>{CROP[sel.crop].name}</b> · canteiro {selected! + 1}
                <p>{plotNow(sel, now).ripe ? `Madura: dá ${sel.amount ?? '...'}.` : `Fica pronta em ${timeLeft(sel.readyAt - now)}.`}
                  {sel.problems.length > 0 && ` Precisa: ${sel.problems.map((p) => PROBLEMS[p].name.toLowerCase()).join(' e ')}. Cada problema sem cuidado até amadurecer tira um quarto da colheita.`}</p>
              </div>
              <div className="row">
                {sel.problems.map((p) => (
                  <button key={p} type="button" className="yellow" onClick={() => void act({ type: 'tend', plot: selected!, problem: p }, () => `${FIXED[p]} +1 de experiência.`)}>{PROBLEMS[p].fix}</button>
                ))}
                {!plotNow(sel, now).ripe && (uproot
                  ? <button type="button" className="danger" onClick={() => { setUproot(false); void act({ type: 'uproot', plot: selected! }, () => 'Arrancou a planta. O canteiro está livre.'); }}>Arrancar mesmo</button>
                  : <button type="button" onClick={() => setUproot(true)}>Arrancar</button>)}
              </div>
            </section>
          )}

          <section className="seeds" aria-label="Sementes">
            <h2>Sementes</h2>
            <p className="sertao-note">{seed ? `Toque num canteiro vazio para plantar ${CROP[seed].name.toLowerCase()}.` : 'Escolha uma semente e toque nos canteiros vazios.'}</p>
            <div className="seed-list" role="radiogroup" aria-label="Semente para plantar">
              {CROPS.map((c) => {
                const locked = view.level < c.level;
                return (
                  <button key={c.id} type="button" role="radio" aria-checked={seed === c.id} disabled={locked}
                    onClick={() => { play('tap'); setSeed(seed === c.id ? null : c.id); }}>
                    <CropIcon crop={c.id} size={42} />
                    <b>{c.name}</b>
                    {locked ? <small>Nível {c.level}</small> : <small><CoinIcon size={13} /> {c.seed} · {growText(c.growMs)}</small>}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="barn" aria-label="Celeiro">
            <h2>Celeiro</h2>
            {barn.length === 0 ? <p className="sertao-note">Vazio. O que você colhe fica aqui até vender.</p> : (
              <>
                <ul>
                  {barn.map(([c, n]) => (
                    <li key={c}>
                      <CropIcon crop={c} size={36} />
                      <span><b>{n}</b> {CROP[c].name} <small>· {CROP[c].price} cada</small></span>
                      <button type="button" onClick={() => void act({ type: 'sell', crop: c, amount: n }, (b, a) => `Vendeu ${n} de ${CROP[c].name.toLowerCase()}: +${a.coins - b.coins} tostões.`, 'chip')}>Vender</button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="primary" onClick={() => void act({ type: 'sellAll' }, (b, a) => `Vendeu tudo: +${a.coins - b.coins} tostões.`, 'chip')}>
                  Vender tudo: <CoinIcon size={16} /> {barnValue}
                </button>
              </>
            )}
          </section>

          <Exchange view={view} onDone={(farm, text) => { took(farm); setView(farm); say(text); play('chip'); }} onError={(text) => say(text, true)} />
        </>
      ) : visit ? (
        <section className="visit">
          <div className="visit-head">
            <button type="button" onClick={() => void openNeighbors()}>&lsaquo; Vizinhança</button>
            <h2>Roça de {visit.nickname} <small>· nível {visit.farm.level}</small></h2>
          </div>
          <p className="sertao-note">Toque num canteiro com problema para ajudar (a ajuda ainda rende {view.helpsLeft} vezes hoje) ou num maduro para beliscar (restam {view.pinchesLeft} beliscadas hoje).</p>
          <div className="field">
            {visit.farm.plots.map((plot, i) => {
              const { stage, ripe } = plotNow(plot, now);
              const problem = ripe ? undefined : plot.problems[0];
              return (
                <button key={i} type="button" className={`plot ${problem ? 'trouble' : ''} ${ripe && plot.canPinch ? 'ripe' : ''}`}
                  aria-label={!plot.crop ? `Canteiro ${i + 1}, vazio` : `${CROP[plot.crop].name}${problem ? `, precisa ${PROBLEMS[problem].fix.toLowerCase()}` : ''}${ripe && plot.canPinch ? ', dá para beliscar' : ''}`}
                  onClick={() => {
                    if (problem) void visitAction(() => farmApi.help(visit.accountId, i, problem), (v) => (v.rewarded ? `Ajudou ${visit.nickname}: +2 de experiência e +2 tostões.` : `Ajudou ${visit.nickname}. A recompensa de hoje já acabou.`));
                    else if (ripe && plot.canPinch) void visitAction(() => farmApi.pinch(visit.accountId, i), () => `Beliscou 1 de ${CROP[plot.crop!].name.toLowerCase()}. Está no seu celeiro.`);
                  }}>
                  <PlotArt crop={plot.crop} stage={stage} problems={problem ? plot.problems : []} />
                  {problem && <span className="plot-need">{PROBLEMS[problem].fix}</span>}
                  {ripe && plot.canPinch && <span className="plot-need ripe">Beliscar</span>}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="neighbors">
          <h2>Vizinhança</h2>
          <p className="sertao-note">Quem mexeu na roça por último. Ajudar rende experiência e tostões; beliscar leva um pouquinho do que está maduro, sem deixar o dono com menos de 70%.</p>
          {neighbors === null ? <p>Chamando a vizinhança...</p> : neighbors.length === 0 ? <p>Ninguém por perto ainda. Chame os amigos para o Sertão Fértil.</p> : (
            <ul>
              {neighbors.map((n) => (
                <li key={n.accountId}>
                  <button type="button" onClick={() => void visitAction(() => farmApi.visit(n.accountId), () => `Chegou na roça de ${n.nickname}.`)}>
                    <b>{n.nickname}</b> <small>nível {n.level}</small>
                    {n.chores > 0 && <em className="need">{n.chores} para ajudar</em>}
                    {n.ripe > 0 && <em className="ripe">{n.ripe} para beliscar</em>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {toast && <p key={toast.id} className={`sertao-toast ${toast.bad ? 'bad' : ''}`} role="status">{toast.text}</p>}
      <p className="sertao-note foot">Os tostões são do Sertão Fértil: não se compram, não se vendem e não viram fichas nem dinheiro.</p>
    </div>
  );
}

/** Câmbio do armazém: tostões viram fichas da conta e fichas viram tostões, com limite por dia. */
function Exchange({ view, onDone, onError }: { view: FarmView; onDone: (farm: FarmView, text: string) => void; onError: (text: string) => void }) {
  const { balance, refresh } = useWallet();
  const [direction, setDirection] = useState<ExchangeDirection>('toChips');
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
        {EXCHANGE.coinsPerChip} tostões viram 1 ficha; 1 ficha vira {EXCHANGE.coinsFromChip} tostões.
        Por dia: até {n(EXCHANGE.coinsPerDay)} tostões viram fichas e até {n(EXCHANGE.chipsPerDay)} fichas viram tostões.
      </p>
      <div className="segmented" role="radiogroup" aria-label="Sentido do câmbio">
        <button type="button" role="radio" aria-checked={toChips} onClick={() => { setDirection('toChips'); setAmount(''); }}>Tostões → fichas</button>
        <button type="button" role="radio" aria-checked={!toChips} onClick={() => { setDirection('toCoins'); setAmount(''); }}>Fichas → tostões</button>
      </div>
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
    </section>
  );
}
