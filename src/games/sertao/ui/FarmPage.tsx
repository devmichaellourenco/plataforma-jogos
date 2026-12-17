/**
 * Página do Sertão Fértil: a roça em cena, as ferramentas, o celeiro, o câmbio (quando aberto) e a vizinhança.
 * A tela só mostra a visão que o servidor manda e envia ações. Cada efeito (semente caindo,
 * água, frutos voando para o celeiro) só aparece depois que o servidor aceitou a ação.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { PlayerAvatar } from '../../../platform/ui/Avatar';
import { useAccount } from '../../../platform/ui/account-context';
import type { PageProps } from '../../../platform/ui/game-ui';
import { play, useMuted } from '../../../platform/ui/sound';
import { CROP, CROPS, EXCHANGE, HOUSES, IMPROVEMENTS, ITEMS, PERKS, PROBLEMS, gemsFor, growTime, ripenGems, salePrice, stageAt, type CropId, type ImprovementId, type FarmAction, type FarmView, type PlotView, type ProblemKind } from '../engine';
import { farmApi } from '../client';
import type { Neighbor, Visit } from '../service';
import { CoinIcon, CropIcon, SertaoCover } from './art';
import { Daily } from './Daily';
import { GemIcon, GemShop } from './Gems';
import { Exchange } from './Exchange';
import { Tour, tourSeen } from './Tour';
import { House, lushOf } from './Homestead';
import { Scene, type Effect, type EffectKind } from './Scene';
import { musicSaved, saveMusic, setMusic, sfx, type FarmSound } from './sfx';
import { TOOLS, toolAction, toolCursor, toolImage, type Tool } from './tools';

/** "45 s", "12 min", "3 h 20 min". */
export function timeLeft(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

const FIX_TEXT: Record<ProblemKind, string> = { mato: 'Capinou o mato', praga: 'Catou a lagarta', seca: 'Regou a terra' };
const FIX_FX: Record<ProblemKind, EffectKind> = { mato: 'hoe', praga: 'pick', seca: 'water' };
const FIX_SOUND: Record<ProblemKind, FarmSound> = { mato: 'hoe', praga: 'pick', seca: 'water' };
const WRONG_TOOL: Partial<Record<Tool, string>> = {
  enxada: 'A enxada é para o mato.', regador: 'O regador é para a terra seca.', catar: 'Catar é para a lagarta.',
  colher: 'O cesto é para o que já está maduro.', semente: 'A semente vai num canteiro vazio.',
};

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Relógio da tela acertado com o do servidor. */
function useClock(offset: number): number {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const tick = () => setNow(Date.now() + offset);
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [offset]);
  return now;
}

const NARROW = '(max-width: 640px)';
/** Tela estreita (celular)? */
function useNarrow(): boolean {
  return useSyncExternalStore(
    (fn) => {
      const mq = matchMedia(NARROW);
      mq.addEventListener('change', fn);
      return () => mq.removeEventListener('change', fn);
    },
    () => matchMedia(NARROW).matches,
  );
}

/** Número que corre até o valor novo (contador de tostões). */
function useTween(value: number): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = performance.now();
    const length = reducedMotion() ? 1 : 700;
    let id = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / length);
      const v = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      from.current = v;
      setShown(v);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return shown;
}

const ripeNow = (plot: PlotView, now: number) => !!plot.crop && stageAt(plot.plantedAt, plot.readyAt, now) === 3;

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
        : <Farm key={me.account.id} nickname={me.account.nickname} avatar={me.account.avatar} />}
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
        <p className="sertao-note">Os tostões são do jogo: não se compram e não viram dinheiro. Eles ficam só na roça.</p>
        <button type="button" className="primary big" onClick={() => { play('tap'); onLogin(); }}>Entrar para começar</button>
      </div>
    </section>
  );
}

type Toast = { text: string; bad?: boolean; id: number };
type Flyer = { id: number; x: number; y: number; dx: number; dy: number; crop?: CropId; delay: number };

let ids = 0;
const nextId = () => ++ids;

function Farm({ nickname, avatar }: { nickname: string; avatar: string }) {
  const [view, setView] = useState<FarmView | null>(null);
  const viewRef = useRef<FarmView | null>(null);
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState<'roca' | 'vizinhos'>('roca');
  const [visit, setVisit] = useState<Visit | null>(null);
  const [neighbors, setNeighbors] = useState<Neighbor[] | null>(null);
  const [tool, setTool] = useState<Tool>('mao');
  const [seed, setSeed] = useState<CropId | null>(null);
  /** Canteiro vazio tocado com a mão: a semente escolhida vai para ele. */
  const [seedFor, setSeedFor] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [uproot, setUproot] = useState(false);
  const [buying, setBuying] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [tour, setTour] = useState(() => !tourSeen());
  const [gemShop, setGemShop] = useState(false);
  /** Festa de compra: casa nova ou melhoria. */
  const [bought, setBought] = useState<{ title: string; about: string; house?: number } | null>(null);
  const [hover, setHover] = useState<{ plot: number; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [music, setMusicOn] = useState(musicSaved);
  const muted = useMuted();
  const narrow = useNarrow();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const svgRef = useRef<SVGSVGElement>(null);
  const coinsRef = useRef<HTMLSpanElement>(null);
  const barnRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<Set<number> | null>(null);
  const now = useClock(offset);
  const coins = useTween(view?.coins ?? 0);

  const say = useCallback((text: string, bad = false) => setToast({ text, bad, id: nextId() }), []);
  const gemError = useCallback((text: string) => { sfx('nope'); setToast({ text, bad: true, id: nextId() }); }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (levelUp === null) return;
    const id = setTimeout(() => setLevelUp(null), 4500);
    return () => clearTimeout(id);
  }, [levelUp]);
  useEffect(() => {
    if (!bought) return;
    const id = setTimeout(() => setBought(null), 4500);
    return () => clearTimeout(id);
  }, [bought]);

  // Música de fundo: só com ela ligada e fora do mudo; para ao sair da página.
  useEffect(() => {
    setMusic(music && !muted);
    return () => setMusic(false);
  }, [music, muted]);

  const show = useCallback((v: FarmView) => {
    setOffset(v.now - Date.now());
    viewRef.current = v;
    setView(v);
  }, []);
  const refresh = useCallback(() => farmApi.mine().then(show, (err: Error) => say(err.message, true)), [say, show]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(() => { if (!document.hidden && !drag.current) void refresh(); }, 20_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [refresh]);

  // Uma planta amadureceu no relógio da tela: pergunta ao servidor quanto ela dá.
  const ripening = view?.plots.some((p) => p.crop && p.amount === null && now >= p.readyAt);
  useEffect(() => {
    if (!ripening) return;
    const id = setTimeout(refresh, 300);
    return () => clearTimeout(id);
  }, [ripening, refresh]);

  /** Efeito na cena, por pouco mais de um segundo. */
  const effect = useCallback((plot: number, kind: EffectKind, text?: string) => {
    const fx = { id: nextId(), plot, kind, text };
    setEffects((list) => [...list, fx]);
    setTimeout(() => setEffects((list) => list.filter((e) => e !== fx)), kind === 'nope' ? 450 : 1300);
  }, []);

  /** Coisas voando de um ponto da tela até o contador (tostões) ou o celeiro (colheita). */
  const fly = useCallback((from: DOMRect | null, to: HTMLElement | null, count: number, crop?: CropId) => {
    if (!from || !to || reducedMotion()) return;
    const target = to.getBoundingClientRect();
    const x = from.left + from.width / 2;
    const y = from.top + from.height / 3;
    const items: Flyer[] = Array.from({ length: Math.min(count, 6) }, (_, i) => ({
      id: nextId(), x: x + (i - 2) * 6, y, dx: target.left + target.width / 2 - x, dy: target.top + target.height / 2 - y, crop, delay: i * 70,
    }));
    setFlyers((list) => [...list, ...items]);
    setTimeout(() => setFlyers((list) => list.filter((f) => !items.includes(f))), 1200 + items.length * 70);
  }, []);

  const plotRect = (plot: number) => svgRef.current?.querySelector(`[data-plot="${plot}"]`)?.getBoundingClientRect() ?? null;

  /** Rola a página até a cena, para ver o que acabou de chegar na roça. */
  const showScene = () => svgRef.current?.closest('.scene-wrap')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });

  /** Envia uma ação, uma de cada vez, e mostra o resultado com efeito e som. */
  function run(action: FarmAction, plot: number | null, from: DOMRect | null = null) {
    queue.current = queue.current.then(async () => {
      const before = viewRef.current;
      if (!before) return;
      try {
        const after = await farmApi.act(action);
        show(after);
        const xp = after.xp - before.xp;
        switch (action.type) {
          case 'plant':
            effect(action.plot, 'plant', `−${CROP[action.crop].seed}`);
            sfx('plant');
            break;
          case 'tend':
            effect(action.plot, FIX_FX[action.problem], '+1 XP');
            sfx(FIX_SOUND[action.problem]);
            say(`${FIX_TEXT[action.problem]}.`);
            break;
          case 'harvest': {
            const crop = before.plots[action.plot]!.crop!;
            const got = (after.barn[crop] ?? 0) - (before.barn[crop] ?? 0);
            effect(action.plot, 'harvest', `+${got} ${CROP[crop].name}`);
            fly(plotRect(action.plot), barnRef.current, got, crop);
            sfx('harvest');
            setTimeout(() => effect(action.plot, 'harvest', `+${xp} XP`), 350);
            break;
          }
          case 'buyPlot':
            effect(after.plots.length - 1, 'buy', 'Canteiro novo!');
            sfx('buy');
            break;
          case 'ripen':
            effect(action.plot, 'harvest', 'Pronto!');
            sfx('level');
            say('Pronto na hora: já dá para colher.');
            break;
          case 'deliver':
            fly(from, coinsRef.current, 6);
            sfx('coin');
            setTimeout(() => sfx('level'), 200);
            say(`Pedido entregue: +${after.coins - before.coins} tostões e +${after.xp - before.xp} XP.`);
            break;
          case 'gift':
            fly(from, coinsRef.current, 6);
            sfx('level');
            say(`Presente do ${after.streak}º dia: +${after.coins - before.coins} tostões${(after.items.adubo ?? 0) > (before.items.adubo ?? 0) ? ' e adubos de brinde' : ''}.`);
            break;
          case 'buyItem':
            sfx('buy');
            say(`Comprou ${ITEMS[action.item].name.toLowerCase()}. ${action.item === 'adubo' ? 'Use com a ferramenta Adubo.' : 'Toque em Chamar quando quiser.'}`);
            break;
          case 'useItem':
            if (action.item === 'adubo' && plot !== null) {
              effect(plot, 'water', 'Adubo: −50%');
              sfx('plant');
            } else {
              sfx('help');
              say('O ajudante chegou: cuida do mato, da lagarta e da terra seca por 24 horas.');
            }
            break;
          case 'buyHouse': {
            const h = HOUSES[after.house]!;
            sfx('level');
            setBought({ title: `${h.name}!`, about: housePerk(after.house), house: after.house });
            showScene();
            break;
          }
          case 'buyImprovement': {
            const item = IMPROVEMENTS.find((x) => x.id === action.id)!;
            sfx('buy');
            setTimeout(() => sfx('level'), 200);
            setBought({ title: `${item.name}!`, about: item.perk });
            showScene();
            break;
          }
          case 'uproot':
            if (plot !== null) effect(plot, 'hoe');
            sfx('hoe');
            say('Arrancou a planta. O canteiro está livre.');
            break;
          default:
            break;
        }
        if (after.level > before.level) {
          setTimeout(() => sfx('level'), 500);
          setLevelUp(after.level);
        }
      } catch (err) {
        if (plot !== null) effect(plot, 'nope');
        sfx('nope');
        say((err as Error).message, true);
      }
    });
  }

  /** Pomar: os cajus do dia voam do botão para o celeiro. */
  function orchard(button: HTMLElement) {
    const from = button.getBoundingClientRect();
    queue.current = queue.current.then(async () => {
      try {
        const after = await farmApi.act({ type: 'orchard' });
        show(after);
        fly(from, barnRef.current, PERKS.pomarAmount, PERKS.pomarCrop);
        sfx('harvest');
        say(`Colheu o pomar: +${PERKS.pomarAmount} ${CROP[PERKS.pomarCrop].name.toLowerCase()}. Amanhã tem mais.`);
      } catch (err) {
        sfx('nope');
        say((err as Error).message, true);
      }
    });
  }

  /** Venda no celeiro: moedas voam do botão até o contador. */
  function sell(action: FarmAction, button: HTMLElement) {
    const from = button.getBoundingClientRect();
    queue.current = queue.current.then(async () => {
      const before = viewRef.current;
      if (!before) return;
      try {
        const after = await farmApi.act(action);
        show(after);
        const gained = after.coins - before.coins;
        fly(from, coinsRef.current, Math.ceil(gained / 20) + 2);
        sfx('coin');
        setTimeout(() => sfx('coin'), 180);
        say(`Vendeu: +${gained} tostões.`);
      } catch (err) {
        sfx('nope');
        say((err as Error).message, true);
      }
    });
  }

  const wrong = (i: number, text: string) => {
    effect(i, 'nope');
    sfx('nope');
    say(text, true);
  };

  /** O toque ou o clique num canteiro da sua roça. `quiet`: durante o arrasto, sem reclamar do que não serve. */
  function touchPlot(i: number, quiet = false) {
    const v = viewRef.current;
    if (!v) return;
    const plot = v.plots[i];
    if (!plot) {
      // Canteiro à venda.
      if (quiet || i !== v.plots.length || !v.nextPlot) return;
      if (v.level < v.nextPlot.level) return wrong(i, `O próximo canteiro só a partir do nível ${v.nextPlot.level}.`);
      if (v.coins < v.nextPlot.price && v.gems < gemsFor(v.nextPlot.price)) return wrong(i, `Faltam tostões: o canteiro custa ${v.nextPlot.price} (ou ${gemsFor(v.nextPlot.price)} joias).`);
      setBuying(true);
      return;
    }
    const ripe = ripeNow(plot, now);
    const action = toolAction(tool, plot, i, ripe, seed);
    if (action) {
      setSelected(null);
      run(action, i);
      return;
    }
    if (quiet) return;
    if (!plot.crop && (tool === 'mao' || (tool === 'semente' && !seed))) {
      setSeedFor(i);
      setSelected(i);
      return;
    }
    if (tool === 'mao') {
      setUproot(false);
      setSelected(i);
      return;
    }
    wrong(i, WRONG_TOOL[tool] ?? 'Nada para fazer aqui.');
  }

  /** Na roça do vizinho: ajudar num problema ou beliscar o maduro. */
  function visitPlot(i: number) {
    if (!visit) return;
    const plot = visit.farm.plots[i];
    if (!plot?.crop) return;
    const crop = plot.crop;
    const ripe = ripeNow(plot, now);
    const problem = ripe ? undefined : plot.problems[0];
    const rect = plotRect(i);
    if (!problem && !(ripe && plot.canPinch)) {
      wrong(i, ripe ? 'Este canteiro você já beliscou, ou já beliscaram demais.' : 'Este canteiro não precisa de ajuda agora.');
      return;
    }
    queue.current = queue.current.then(async () => {
      try {
        if (problem) {
          const r = await farmApi.help(visit.accountId, i, problem);
          setVisit(r);
          show(r.me);
          effect(i, FIX_FX[problem], r.rewarded ? '+2 XP' : undefined);
          sfx(FIX_SOUND[problem]);
          setTimeout(() => sfx('help'), 250);
          if (r.rewarded) fly(rect, coinsRef.current, 2);
          say(r.rewarded ? `Ajudou ${visit.nickname}: +2 de experiência e +2 tostões.` : `Ajudou ${visit.nickname}. A recompensa de hoje já acabou.`);
        } else {
          const r = await farmApi.pinch(visit.accountId, i);
          setVisit(r);
          show(r.me);
          effect(i, 'pinch', `+1 ${CROP[crop].name}`);
          fly(rect, barnRef.current, 1, crop);
          sfx('pinch');
          say(`Beliscou 1 de ${CROP[crop].name.toLowerCase()}. Está no seu celeiro.`);
        }
      } catch (err) {
        wrong(i, (err as Error).message);
      }
    });
  }

  const plotAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-plot]');
    return el ? Number(el.getAttribute('data-plot')) : null;
  };

  function onDown(e: ReactPointerEvent<SVGSVGElement>) {
    const i = plotAt(e.clientX, e.clientY);
    if (i === null) return;
    setHover(null);
    if (visit) { visitPlot(i); return; }
    touchPlot(i);
    // Arrastar: com o mouse sempre; no dedo, só com ferramenta (com a mão, o dedo rola a página).
    if (e.pointerType === 'mouse' || tool !== 'mao') {
      drag.current = new Set([i]);
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }

  function onMove(e: ReactPointerEvent<SVGSVGElement>) {
    const i = plotAt(e.clientX, e.clientY);
    if (drag.current) {
      if (i !== null && !drag.current.has(i)) {
        drag.current.add(i);
        touchPlot(i, true);
      }
      return;
    }
    if (e.pointerType === 'mouse') setHover(i === null ? null : { plot: i, x: e.clientX, y: e.clientY });
  }

  const endDrag = () => { drag.current = null; setDragging(false); };

  async function openNeighbors() {
    setTab('vizinhos');
    setVisit(null);
    try {
      setNeighbors(await farmApi.neighbors());
    } catch (err) {
      say((err as Error).message, true);
    }
  }

  async function goVisit(n: Neighbor) {
    try {
      const v = await farmApi.visit(n.accountId);
      setVisit(v);
      show(v.me);
      play('tap');
    } catch (err) {
      say((err as Error).message, true);
    }
  }

  function pickSeed(c: CropId) {
    sfx('tool');
    setSeed(c);
    setTool('semente');
    const target = seedFor;
    setSeedFor(null);
    setSelected(null);
    const v = viewRef.current;
    if (target !== null && v && v.plots[target] && !v.plots[target].crop) run({ type: 'plant', plot: target, crop: c }, target);
  }

  if (!view) return <p className="sertao-wait">Abrindo a porteira...</p>;

  const levelPct = Math.min(100, ((view.xp - view.levelFrom) / (view.levelTo - view.levelFrom)) * 100);
  const barn = (Object.entries(view.barn) as [CropId, number][]).filter(([, n]) => n > 0);
  const barnCount = barn.reduce((sum, [, n]) => sum + n, 0);
  const barnValue = barn.reduce((sum, [c, n]) => sum + n * salePrice(view?.improvements, c), 0);
  const anyRipe = view.plots.some((p) => ripeNow(p, now));
  const sel = selected !== null ? view.plots[selected] : undefined;
  const hovered = hover && (visit ? visit.farm.plots : view.plots)[hover.plot];
  const showSeeds = !visit && (tool === 'semente' || seedFor !== null);

  return (
    <div className="sertao-body">
      <div className="segmented sertao-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'roca'} onClick={() => { play('tap'); setTab('roca'); setVisit(null); }}>Minha roça</button>
        <button type="button" role="tab" aria-selected={tab === 'vizinhos'} onClick={() => { play('tap'); void openNeighbors(); }}>Vizinhança</button>
      </div>

      {tab === 'vizinhos' && !visit ? (
        <section className="neighbors">
          <h2>Vizinhança</h2>
          <p className="sertao-note">Quem mexeu na roça por último. Ajudar rende experiência e tostões; beliscar leva um pouquinho do que está maduro, sem deixar o dono com menos de 70%.</p>
          {neighbors === null ? <p>Chamando a vizinhança...</p> : neighbors.length === 0 ? <p>Ninguém por perto ainda. Chame os amigos para o Sertão Fértil.</p> : (
            <ul>
              {neighbors.map((n) => (
                <li key={n.accountId}>
                  <button type="button" onClick={() => void goVisit(n)}>
                    <PlayerAvatar id={n.avatar} size={48} />
                    <span className="who"><b>{n.nickname}</b><small>nível {n.level}</small></span>
                    <span className="tags">
                      {n.chores > 0 && <em className="need">{n.chores} para ajudar</em>}
                      {n.ripe > 0 && <em className="ripe">{n.ripe} para beliscar</em>}
                    </span>
                    <span className="go">Visitar</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <div className={`scene-wrap ${visit ? 'visiting' : ''}`}>
            <div className="farm-hud">
              {visit ? (
                <div className="hud-me">
                  <PlayerAvatar id={visit.avatar} size={46} />
                  <span><b>{visit.nickname}</b><span className="lvl"><span className="lvl-badge">{visit.farm.level}</span> nível</span></span>
                  <button type="button" className="hud-back" onClick={() => { play('tap'); void openNeighbors(); }}>&lsaquo; Vizinhança</button>
                </div>
              ) : (
                <div className="hud-me">
                  <PlayerAvatar id={avatar} size={46} />
                  <span>
                    <b>{nickname}</b>
                    <span className="lvl" title={`${view.xp} de experiência`}>
                      <span className="lvl-badge">{view.level}</span>
                      <span className="xp-bar"><span style={{ width: `${levelPct}%` }} /></span>
                      <small>{view.xp - view.levelFrom}/{view.levelTo - view.levelFrom}</small>
                    </span>
                  </span>
                </div>
              )}
              <div className="hud-right">
                <span className="hud-coins" ref={coinsRef} title="Tostões"><CoinIcon size={22} /> <b data-testid="coins">{coins.toLocaleString('pt-BR')}</b></span>
                {!visit && (
                  <button type="button" className="hud-gems" title="Joias: abrir a loja" onClick={() => { play('tap'); setGemShop(true); }}>
                    <GemIcon size={20} /> <b data-testid="gems">{view.gems}</b> <span aria-hidden="true">+</span>
                  </button>
                )}
                {!visit && (view.giftReady || view.orders.some((o) => !o.done && o.items.every((x) => (view.barn[x.crop] ?? 0) >= x.amount))) && (
                  <button type="button" className="hud-day" title="Presente e pedidos do dia" onClick={() => document.getElementById('dia')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' })}>
                    {view.giftReady ? 'Presente!' : 'Pedido pronto'}
                  </button>
                )}
                <button type="button" className="hud-barn" ref={barnRef} title="Celeiro" onClick={() => document.getElementById('celeiro')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' })}>
                  <BarnIcon /> <b>{barnCount}</b>
                </button>
                <button type="button" className="hud-music" aria-pressed={music} title={music ? 'Desligar a música' : 'Ligar a música'}
                  onClick={() => { const on = !music; setMusicOn(on); saveMusic(on); }}>
                  <MusicIcon off={!music || muted} />
                </button>
              </div>
            </div>
            <Scene
              plots={visit ? visit.farm.plots : view.plots} now={now} visiting={!!visit} compact={narrow}
              house={visit ? visit.farm.house : view.house} improvements={visit ? visit.farm.improvements : view.improvements}
              lush={visit ? lushOf(visit.farm.level, visit.farm.improvements) : lushOf(view.level, view.improvements)}
              forSale={visit || !view.nextPlot ? null : { ...view.nextPlot, can: view.level >= view.nextPlot.level && view.coins >= view.nextPlot.price }}
              selected={visit ? null : selected} sign={visit ? `Roça de ${visit.nickname}` : undefined} effects={effects} svgRef={svgRef}
              cursor={visit ? toolCursor('mao') : toolCursor(tool)} touchAction={visit || tool === 'mao' ? 'pan-y' : 'none'}
              onActivate={(i) => (visit ? visitPlot(i) : touchPlot(i))}
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endDrag} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
            />
          </div>

          {visit ? (
            <p className="visit-note">
              Toque nos canteiros com <b>Ajudar</b> para cuidar (a ajuda ainda rende {view.helpsLeft} vezes hoje) e nos com <b>Beliscar</b> para levar 1 (restam {view.pinchesLeft} hoje).
            </p>
          ) : (
            <>
              <div className="toolbar" role="toolbar" aria-label="Ferramentas">
                {TOOLS.map((t) => (
                  <button key={t.id} type="button" aria-pressed={tool === t.id} title={t.hint}
                    onClick={() => { sfx('tool'); setTool(t.id); setSelected(null); setSeedFor(null); }}>
                    {t.id === 'semente' && seed ? <CropIcon crop={seed} size={34} /> : <img src={toolImage(t.id)} alt="" width="34" height="34" />}
                    {t.id === 'adubo' && <em className="tool-count">{view.items.adubo ?? 0}</em>}
                    <span>{t.id === 'semente' && seed ? CROP[seed].name : t.name}</span>
                  </button>
                ))}
                <button type="button" className="harvest-all" disabled={!anyRipe} onClick={() => {
                  const v = viewRef.current;
                  if (!v) return;
                  v.plots.forEach((p, i) => { if (ripeNow(p, Date.now() + offset)) run({ type: 'harvest', plot: i }, i); });
                }}>Colher tudo</button>
                {view.plots.some((p) => p.crop && !ripeNow(p, now) && p.problems.length > 0) && (
                  <button type="button" className="care-all" onClick={() => {
                    const v = viewRef.current;
                    if (!v) return;
                    v.plots.forEach((p, i) => { if (p.crop && !ripeNow(p, Date.now() + offset)) p.problems.forEach((problem) => run({ type: 'tend', plot: i, problem }, i)); });
                  }}>Cuidar de tudo</button>
                )}
                {view.orchardReady && (
                  <button type="button" className="orchard" onClick={(e) => orchard(e.currentTarget)}>
                    <CropIcon crop={PERKS.pomarCrop} size={26} /> Colher o pomar
                  </button>
                )}
              </div>
              <p className="tool-hint">{seedFor !== null ? 'Escolha a semente para este canteiro.' : TOOLS.find((t) => t.id === tool)!.hint}{tool !== 'mao' && ' Arraste por cima dos canteiros para fazer vários de uma vez.'}</p>

              {(view.house > 0 || view.improvements.length > 0) && (
                <details className="perks" open={!narrow}>
                <summary>Ajudas da sua fazenda ({(view.house > 0 ? 1 : 0) + view.improvements.length})</summary>
                <ul className="perk-chips" aria-label="Ajudas da sua fazenda">
                  {view.house > 0 && <li title={housePerk(view.house)}>{HOUSES[view.house]!.name}: +{Math.round(HOUSES[view.house]!.xpBonus * 100)}% XP, +{HOUSES[view.house]!.extraHelps} ajudas</li>}
                  {IMPROVEMENTS.filter((x) => view.improvements.includes(x.id)).map((x) => <li key={x.id} title={x.perk}><ImprovementIcon id={x.id} size={20} /> {x.perk}</li>)}
                </ul>
                </details>
              )}

              {showSeeds && (
                <section className="seeds" aria-label="Sementes">
                  {seed && seedFor === null && view.plots.some((p) => !p.crop) && (
                    <button type="button" className="primary plant-all" onClick={() => {
                      const v = viewRef.current;
                      if (!v) return;
                      v.plots.forEach((p, i) => { if (!p.crop) run({ type: 'plant', plot: i, crop: seed }, i); });
                    }}>Plantar {CROP[seed].name.toLowerCase()} em todos os vazios ({view.plots.filter((p) => !p.crop).length})</button>
                  )}
                  <div className="seed-list" role="radiogroup" aria-label="Semente para plantar">
                    {CROPS.map((c) => {
                      const locked = view.level < c.level;
                      return (
                        <button key={c.id} type="button" role="radio" aria-checked={seed === c.id} disabled={locked} onClick={() => pickSeed(c.id)}>
                          <CropIcon crop={c.id} size={42} />
                          <b>{c.name}</b>
                          {locked ? <small>Nível {c.level}</small> : <small><CoinIcon size={13} /> {c.seed} · {timeLeft(growTime(view.improvements, c.id))}</small>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {sel?.crop && (
                <section className="plot-info">
                  <CropIcon crop={sel.crop} size={44} />
                  <div>
                    <b>{CROP[sel.crop].name}</b> · canteiro {selected! + 1}
                    <p>{ripeNow(sel, now) ? `Madura: dá ${sel.amount ?? '...'}.` : `Fica pronta em ${timeLeft(sel.readyAt - now)}.`}
                      {sel.problems.length > 0 && ` Precisa: ${sel.problems.map((p) => PROBLEMS[p].name.toLowerCase()).join(' e ')}. Cada problema sem cuidado até amadurecer tira um quarto da colheita.`}</p>
                  </div>
                  {!ripeNow(sel, now) && (
                    <div className="row">
                      <button type="button" className="gem-btn" onClick={() => {
                        const cost = ripenGems(sel.readyAt - now);
                        if (view.gems < cost) { setGemShop(true); return; }
                        const at = selected!;
                        setSelected(null);
                        run({ type: 'ripen', plot: at }, at);
                      }}>Pronto agora: <GemIcon size={15} /> {ripenGems(sel.readyAt - now)}</button>
                      {uproot
                        ? <button type="button" className="danger" onClick={() => { setUproot(false); const at = selected!; setSelected(null); run({ type: 'uproot', plot: at }, at); }}>Arrancar mesmo</button>
                        : <button type="button" onClick={() => setUproot(true)}>Arrancar</button>}
                    </div>
                  )}
                </section>
              )}

              <Daily view={view} now={now} onAct={(action, el) => run(action, null, el.getBoundingClientRect())} onShop={() => setGemShop(true)} />

              <section className="barn" id="celeiro" aria-label="Celeiro">
                <h2>Celeiro</h2>
                {barn.length === 0 ? <p className="sertao-note">Vazio. O que você colhe fica aqui até vender.</p> : (
                  <>
                    <ul>
                      {barn.map(([c, n]) => (
                        <li key={c}>
                          <CropIcon crop={c} size={40} />
                          <span><b>{n}</b> {CROP[c].name} <small>· {salePrice(view.improvements, c)} cada</small></span>
                          <button type="button" onClick={(e) => sell({ type: 'sell', crop: c, amount: n }, e.currentTarget)}>Vender</button>
                        </li>
                      ))}
                    </ul>
                    <button type="button" className="primary" onClick={(e) => sell({ type: 'sellAll' }, e.currentTarget)}>
                      Vender tudo: <CoinIcon size={16} /> {barnValue}
                    </button>
                  </>
                )}
              </section>

              <Fazenda view={view} onBuy={(action) => run(action, null)} onShop={() => setGemShop(true)} />

              {(EXCHANGE.coinsToChipsOpen || EXCHANGE.chipsToCoinsOpen) && <Exchange view={view} onDone={(farm, text) => { show(farm); say(text); sfx('coin'); }} onError={(text) => { sfx('nope'); say(text, true); }} />}
            </>
          )}
        </>
      )}

      {hover && !dragging && hovered && (
        <div className="plot-tip" style={{ left: hover.x + 16, top: hover.y + 16 }} role="tooltip">
          {!hovered.crop ? <b>Canteiro vazio</b> : (
            <>
              <b>{CROP[hovered.crop].name}</b>
              <span>{ripeNow(hovered, now) ? (visit ? (hovered.canPinch ? 'Madura: dá para beliscar' : 'Madura') : `Madura: dá ${hovered.amount ?? '...'}`) : `Pronta em ${timeLeft(hovered.readyAt - now)}`}</span>
              {!ripeNow(hovered, now) && hovered.problems.map((p) => <span key={p} className="tip-problem">{PROBLEMS[p].name}: {PROBLEMS[p].fix.toLowerCase()}</span>)}
            </>
          )}
        </div>
      )}
      {hover && !dragging && !hovered && !visit && hover.plot === view.plots.length && view.nextPlot && (
        <div className="plot-tip" style={{ left: hover.x + 16, top: hover.y + 16 }} role="tooltip">
          <b>Canteiro à venda</b><span>{view.nextPlot.price} tostões · nível {view.nextPlot.level}</span>
        </div>
      )}

      <div className="flyers" aria-hidden="true">
        {flyers.map((f) => (
          <span key={f.id} className="flyer" style={{ left: f.x, top: f.y, '--dx': `${f.dx}px`, '--dy': `${f.dy}px`, animationDelay: `${f.delay}ms` } as CSSProperties}>
            <span className="flyer-y" style={{ animationDelay: `${f.delay}ms` }}>{f.crop ? <CropIcon crop={f.crop} size={30} /> : <CoinIcon size={22} />}</span>
          </span>
        ))}
      </div>

      {buying && view.nextPlot && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="buy-title">
          <div className="modal">
            <h2 id="buy-title">Comprar canteiro?</h2>
            <p>Um canteiro novo na roça por <b>{view.nextPlot.price} tostões</b> ou <b>{gemsFor(view.nextPlot.price)} joias</b>.</p>
            <div className="row">
              <button type="button" className="primary" autoFocus disabled={view.coins < view.nextPlot.price} onClick={() => { setBuying(false); run({ type: 'buyPlot' }, null); }}>
                <CoinIcon size={15} /> {view.nextPlot.price}
              </button>
              <button type="button" className="gem-btn" onClick={() => {
                setBuying(false);
                if (view.gems < gemsFor(view.nextPlot!.price)) setGemShop(true);
                else run({ type: 'buyPlot', pay: 'gems' }, null);
              }}><GemIcon size={15} /> {gemsFor(view.nextPlot.price)}</button>
              <button type="button" onClick={() => setBuying(false)}>Agora não</button>
            </div>
          </div>
        </div>
      )}

      {tour && !visit && tab === 'roca' && <Tour onDone={() => setTour(false)} />}
      {gemShop && (
        <GemShop onClose={() => setGemShop(false)} onError={gemError}
          onBought={(farm, gems) => { setGemShop(false); show(farm); sfx('level'); setBought({ title: `+${gems} joias!`, about: 'Compra de teste: nada foi cobrado. As joias já estão na sua roça.' }); }} />
      )}

      {levelUp !== null && (
        <div className="level-up" role="status" onClick={() => setLevelUp(null)}>
          <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>
          <div className="level-card">
            <span className="lvl-badge big">{levelUp}</span>
            <h2>Subiu para o nível {levelUp}!</h2>
            {CROPS.filter((c) => c.level === levelUp).map((c) => <p key={c.id} className="unlock"><CropIcon crop={c.id} size={40} /> Semente nova: <b>{c.name}</b></p>)}
            <small>Toque para continuar</small>
          </div>
        </div>
      )}

      {bought && (
        <div className="level-up" role="status" onClick={() => setBought(null)}>
          <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>
          <div className="level-card">
            {bought.house !== undefined && (
              <svg viewBox="96 80 320 224" width="200" height="140" aria-hidden="true"><House tier={bought.house} night={false} /></svg>
            )}
            <h2>{bought.title}</h2>
            <p>{bought.about}</p>
            <small>Toque para continuar</small>
          </div>
        </div>
      )}

      {toast && <p key={toast.id} className={`sertao-toast ${toast.bad ? 'bad' : ''}`} role="status">{toast.text}</p>}
      <p className="sertao-note foot">Os tostões são do Sertão Fértil: não se compram e não viram dinheiro. Eles ficam só na roça.</p>
    </div>
  );
}

function BarnIcon() {
  return (
    <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
      <g stroke="#3a120d" strokeWidth="2" strokeLinejoin="round">
        <path d="M4 14 L16 5 L28 14 V28 H4 Z" fill="#c4512b" />
        <rect x="11" y="17" width="10" height="11" fill="#fff6e0" />
        <path d="M11 17 L21 28 M21 17 L11 28" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

function MusicIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none">
        <path d="M9 17 V5 L19 3 V15" /><circle cx="6.5" cy="17" r="2.5" fill="currentColor" /><circle cx="16.5" cy="15" r="2.5" fill="currentColor" />
        {off && <path d="M3 3 L21 21" />}
      </g>
    </svg>
  );
}

/** Loja da fazenda: a próxima casa e as melhorias da terra. Só mostra preço e nível; quem confere é o servidor. */
function Fazenda({ view, onBuy, onShop }: { view: FarmView; onBuy: (action: FarmAction) => void; onShop: () => void }) {
  /** Botão de pagar em joias: com nível, compra; sem joias bastantes, abre a loja. */
  const gemButton = (level: number, price: number, action: FarmAction) => (
    <button type="button" className="gem-btn" disabled={view.level < level} title="Pagar com joias"
      onClick={() => (view.gems < gemsFor(price) ? onShop() : onBuy(action))}>
      <GemIcon size={14} /> {gemsFor(price)}
    </button>
  );
  const next = HOUSES[view.house + 1];
  const why = (level: number, price: number) =>
    view.level < level ? `Nível ${level}` : view.coins < price ? `Faltam ${(price - view.coins).toLocaleString('pt-BR')}` : null;
  const houseWhy = next && why(next.level, next.price);
  return (
    <section className="fazenda" id="fazenda" aria-label="Fazenda">
      <h2>Fazenda</h2>
      <p className="sertao-note">Casas e melhorias deixam a terra mais verde e ajudam a roça. Vale a casa atual e todas as melhorias que você tem.</p>
      <div className="house-row">
        <svg viewBox="96 80 320 224" width="120" height="84" aria-hidden="true"><House tier={view.house} night={false} /></svg>
        <div>
          <small>Sua casa</small>
          <b>{HOUSES[view.house]!.name}</b>
          <span className="perk">{housePerk(view.house)}</span>
          {next ? (
            <button type="button" className="primary" disabled={!!houseWhy} onClick={() => onBuy({ type: 'buyHouse' })}>
              {next.name}: <CoinIcon size={15} /> {next.price.toLocaleString('pt-BR')}{houseWhy && <small> · {houseWhy}</small>}
            </button>
          ) : null}
          {next && gemButton(next.level, next.price, { type: 'buyHouse', pay: 'gems' })}
          {next ? (
            <span className="perk next">Com {next.name.toLowerCase()}: {housePerk(view.house + 1)}</span>
          ) : <p className="sertao-note">Você já tem a casa mais bonita do sertão.</p>}
        </div>
      </div>
      <ul className="improvements">
        {IMPROVEMENTS.map((item) => {
          const owned = view.improvements.includes(item.id);
          const block = why(item.level, item.price);
          return (
            <li key={item.id} className={owned ? 'owned' : ''}>
              <ImprovementIcon id={item.id} />
              <span><b>{item.name}</b><small className="perk">{item.perk}</small></span>
              {owned ? <span className="owned-tag">Já tem</span> : (
                <span className="buy-pair">
                  <button type="button" disabled={!!block} onClick={() => onBuy({ type: 'buyImprovement', id: item.id })}>
                    {block && view.level < item.level ? block : <><CoinIcon size={14} /> {item.price.toLocaleString('pt-BR')}</>}
                  </button>
                  {view.level >= item.level && gemButton(item.level, item.price, { type: 'buyImprovement', id: item.id, pay: 'gems' })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const IMPROVEMENT_ICON: Record<ImprovementId, { color: string; d: string }> = {
  cisterna: { color: '#8fd4f5', d: 'M6 12 V24 A10 4 0 0 0 26 24 V12 A10 4 0 0 0 6 12 Z' },
  jardim: { color: '#ff5f8a', d: 'M16 8 a4 4 0 1 1 0.1 0 Z M16 12 V26 M10 20 C12 16 14 18 16 20 M22 18 C20 16 18 18 16 20' },
  curral: { color: '#c99a5a', d: 'M4 14 H28 M4 22 H28 M7 10 V26 M16 10 V26 M25 10 V26' },
  pomar: { color: '#5c9e40', d: 'M16 4 a10 9 0 1 1 -0.1 0 Z M16 22 V28' },
  catavento: { color: '#e0703a', d: 'M16 14 L12 4 L20 4 Z M16 14 L26 10 L26 18 Z M16 14 L20 24 L12 24 Z M16 14 L6 18 L6 10 Z M16 14 V30' },
  acude: { color: '#4fa3c7', d: 'M3 20 a13 6 0 1 0 26 0 a13 6 0 1 0 -26 0 Z' },
  farinha: { color: '#c4512b', d: 'M3 14 L16 5 L29 14 Z M7 14 V26 M25 14 V26 M10 22 H22' },
};

function ImprovementIcon({ id, size = 40 }: { id: ImprovementId; size?: number }) {
  const { color, d } = IMPROVEMENT_ICON[id];
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path d={d} fill={color} stroke="#3a120d" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function housePerk(tier: number): string {
  const h = HOUSES[tier]!;
  return h.xpBonus ? `+${Math.round(h.xpBonus * 100)}% de XP na colheita e +${h.extraHelps} ajudas por dia que rendem.` : 'Sem ajuda ainda: troque por uma casa melhor.';
}
