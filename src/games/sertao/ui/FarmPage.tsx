/**
 * Página do Sertão Fértil, em tela cheia: a roça ocupa a tela, as ferramentas ficam embaixo e o resto
 * (celeiro, dia na roça, produção, metas, fazenda, vizinhança e ajuda) abre em painéis por cima da cena.
 * Tostões e joias ficam no topo do site, no espaço que a plataforma dá para a página.
 * A tela só mostra a visão que o servidor manda e envia ações. Cada efeito (semente caindo,
 * água, frutos voando para o celeiro) só aparece depois que o servidor aceitou a ação.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PlayerAvatar } from '../../../platform/ui/Avatar';
import { useAccount } from '../../../platform/ui/account-context';
import type { PageProps } from '../../../platform/ui/game-ui';
import { play, useMuted } from '../../../platform/ui/sound';
import { LegalLinks } from '../../../platform/ui/Legal';
import { ALBUM_PRIZES, CROP, CROPS, MAX_PLOTS, ROCADO, SOILS, EXCHANGE, LUCK, NEIGHBOR_GIFTS, RARES, comboXp, GOALS, HOUSES, IMPROVEMENTS, ITEMS, MEDALS, PERKS, PROBLEMS, PRODUCTS, type ProductId, gemsFor, growTime, bestSeed, profitPerHour, ripenGems, salePrice, stageAt, type CropId, type DecorId, DECOR, FESTAS, type ImprovementId, type FarmAction, type FarmView, type PlotView, type ProblemKind } from '../engine';
import { farmApi } from '../client';
import { DecorShop, FestaCard, Ranking } from './Extras';
import type { Neighbor, Visit } from '../service';
import { CoinIcon, CropIcon, SertaoCover } from './art';
import { Daily } from './Daily';
import { Goals, MedalRow, Sticker, albumReady } from './Goals';
import { Production, ProductIcon } from './Production';
import { GemIcon, GemShop } from './Gems';
import { Exchange } from './Exchange';
import { Tour, tourSeen } from './Tour';
import { FarmNotice } from './Notice';
import { House, lushOf } from './Homestead';
import { Slider } from './Slider';
import { clampCamera, COMPACT_BOX, COMPACT_CONTENT, fitBox, homeCamera, MAX_ZOOM, unitsPerPixel, viewBoxOf, WIDE_BOX, zoomAt, type Box, type Camera } from './camera';
import { FIELD_DX, Scene, type Effect, type EffectKind } from './Scene';
import type { Station, StationId } from './Stations';
import { musicSaved, saveMusic, setMusic, sfx, sfxCombo, type FarmSound } from './sfx';
import { MAIN_TOOLS, TOOLS, toolAction, toolCursor, toolImage, type Tool } from './tools';
import { captureInvite, clearInvite, pendingInvite } from './invite';
import { Neighbors } from './Neighbors';

// O convite vem no endereço; guarda já, antes que o site troque o endereço.
captureInvite();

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

/** O que o próximo nível com novidade libera (plantas, casa, melhorias, terra, roçado), para a barra de nível prometer algo. */
const UNLOCKS: readonly { level: number; name: string }[] = [
  ...CROPS.map((c) => ({ level: c.level, name: c.name })),
  ...HOUSES.map((h) => ({ level: h.level, name: h.name })),
  ...IMPROVEMENTS.map((i) => ({ level: i.level, name: i.name })),
  ...SOILS.map((t) => ({ level: t.level, name: t.name })),
  { level: ROCADO.level, name: 'Roçado' },
];
function nextUnlock(level: number): { level: number; names: string[] } | null {
  const ahead = UNLOCKS.filter((u) => u.level > level);
  if (!ahead.length) return null;
  const next = Math.min(...ahead.map((u) => u.level));
  return { level: next, names: ahead.filter((u) => u.level === next).map((u) => u.name) };
}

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

/** Saldo do topo: inteiro, ou abreviado em tela estreita ("12,3 mil"). */
const compactNumber = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const balance = (n: number, narrow: boolean) => (narrow && n >= 10_000 ? compactNumber.format(n) : n.toLocaleString('pt-BR'));

const ripeNow = (plot: PlotView, now: number) => !!plot.crop && stageAt(plot.plantedAt, plot.readyAt, now) === 3;

/** Tela cheia do navegador (onde existe: o iPhone não tem). */
function useFullscreen(): [boolean, (() => void) | null] {
  const on = useSyncExternalStore(
    (fn) => { document.addEventListener('fullscreenchange', fn); return () => document.removeEventListener('fullscreenchange', fn); },
    () => !!document.fullscreenElement,
  );
  if (typeof document === 'undefined' || !document.fullscreenEnabled) return [false, null];
  return [on, () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})];
}

export function FarmPage({ onHome, onLogin, topbarSlot }: PageProps) {
  const { me } = useAccount();
  if (me) {
    return (
      <main className="sertao full">
        <h1 className="sr-only">Sertão Fértil</h1>
        <Farm key={me.account.id} accountId={me.account.id} nickname={me.account.nickname} avatar={me.account.avatar} onHome={onHome} topbarSlot={topbarSlot ?? null} />
      </main>
    );
  }
  return (
    <main className="sertao">
      <div className="sertao-head">
        <a className="back-home" href="/" onClick={(e) => { e.preventDefault(); play('tap'); onHome(); }}>&lsaquo; Todos os jogos</a>
        <h1>Sertão Fértil</h1>
      </div>
      {me === undefined ? <p className="sertao-wait">Abrindo a porteira...</p>
        : me === null ? <Intro invited={pendingInvite() !== null} onLogin={() => onLogin('Para ter a sua roça no Sertão Fértil')} />
        : null}
    </main>
  );
}

function Intro({ invited, onLogin }: { invited: boolean; onLogin: () => void }) {
  return (
    <section className="sertao-intro">
      <div className="sertao-intro-art"><SertaoCover /></div>
      <div className="ticket">
        <h2>Uma roça só sua</h2>
        {invited && <p className="invited">Um amigo chamou você para ser vizinho. Entre na conta e as duas roças ficam lado a lado.</p>}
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
/** Um "+N" que sobe do contador de tostões ou do celeiro quando algo chega lá. */
type Pop = { id: number; x: number; y: number; text: string };
const stock = (v: FarmView) => Object.values(v.barn).reduce((a, n) => a + (n ?? 0), 0) + Object.values(v.products).reduce((a, n) => a + (n ?? 0), 0);

let ids = 0;
const nextId = () => ++ids;

/** Painéis que abrem por cima da cena. */
type Panel = 'celeiro' | 'dia' | 'producao' | 'metas' | 'fazenda' | 'vizinhos' | 'ajuda';

function Farm({ accountId, nickname, avatar, onHome, topbarSlot }: { accountId: string; nickname: string; avatar: string; onHome: () => void; topbarSlot: HTMLElement | null }) {
  const [view, setView] = useState<FarmView | null>(null);
  const viewRef = useRef<FarmView | null>(null);
  const [offset, setOffset] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [giftOpen, setGiftOpen] = useState(false);
  /** Qual terreno a câmera mostra: a horta da casa ou o roçado. */
  const [area, setArea] = useState<'casa' | 'rocado'>('casa');
  const fieldShift = useTween(area === 'rocado' ? FIELD_DX : 0);
  const [neighbors, setNeighbors] = useState<Neighbor[] | null>(null);
  const [tool, setTool] = useState<Tool>('mao');
  // Enfeite esperando o jogador tocar num lugar da cena.
  const [placing, setPlacing] = useState<DecorId | null>(null);
  // Ferramentas de um serviço só (enxada, regador, catar, cesto): escondidas até a pessoa pedir.
  const [moreTools, setMoreTools] = useState(false);
  // Até a primeira recolhida, os balões do galinheiro e do curral dizem "Recolher".
  const [collectHint, setCollectHint] = useState(() => { try { return localStorage.getItem('sertao-recolheu') !== '1'; } catch { return false; } });
  const [seed, setSeed] = useState<CropId | null>(null);
  /** Canteiro vazio tocado com a mão: a semente escolhida vai para ele. */
  const [seedFor, setSeedFor] = useState<number | null>(null);
  // A dica da ferramenta aparece ao trocar de ferramenta e some sozinha depois de alguns segundos.
  const [hintGone, setHintGone] = useState<Tool | null>('mao'); // ao abrir, sem dica: a visita guiada já explica a Mão
  const hintOn = hintGone !== tool;
  useEffect(() => {
    const t = setTimeout(() => setHintGone(tool), 4500);
    return () => clearTimeout(t);
  }, [tool]);
  const [selected, setSelected] = useState<number | null>(null);
  const [uproot, setUproot] = useState(false);
  const [buying, setBuying] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [tour, setTour] = useState(() => !tourSeen());
  const [gemShop, setGemShop] = useState(false);
  /** Festa de compra: casa nova ou melhoria. */
  const [bought, setBought] = useState<{ title: string; about: string; house?: number; rare?: CropId } | null>(null);
  const [combo, setCombo] = useState<{ n: number; bonus: number; id: number } | null>(null);
  const [hover, setHover] = useState<{ plot: number; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [music, setMusicOn] = useState(musicSaved);
  const muted = useMuted();
  const narrow = useNarrow();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const svgRef = useRef<SVGSVGElement>(null);
  const coinsRef = useRef<HTMLButtonElement>(null);
  const [fullscreen, toggleFullscreen] = useFullscreen();
  const [cam, setCam] = useState<Camera>(() => homeCamera(matchMedia(NARROW).matches ? COMPACT_BOX : WIDE_BOX));
  // Celular: a base da câmera segue o formato da cena, para a roça ocupar a faixa entre os botões
  // de painel e a barra de ferramentas (com folga para Colher e Cuidar).
  const [fit, setFit] = useState<Box | null>(null);
  const hasView = view !== null;
  const camBoxRef = useRef<Box>(WIDE_BOX);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      if (!matchMedia(NARROW).matches) return;
      const r = svg.getBoundingClientRect();
      const rail = document.querySelector('.farm-hud')?.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const top = Math.max(0, (rail ? rail.bottom - r.top : 0) + 6);
      const next = fitBox(COMPACT_CONTENT, r.width, r.height, top, 62);
      setFit((old) => (old && old.every((v, i) => Math.abs(v - next[i]!) < 0.5) ? old : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, [narrow, hasView]);
  // Computador: Ctrl + roda do mouse aproxima no ponto do mouse (sem Ctrl, a roda não mexe na cena).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const box = camBoxRef.current;
      const rect = svg.getBoundingClientRect();
      setCam((c) => zoomAt(clampCamera(c, box), box, rect, e.clientX, e.clientY, c.zoom * Math.exp(-e.deltaY / 300)));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  });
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
    if (!combo) return;
    const id = setTimeout(() => setCombo(null), 1600);
    return () => clearTimeout(id);
  }, [combo]);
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

  /** Mostra "+N" saindo de um botão, depois que as moedas ou a colheita chegam voando até ele. */
  // Ganhos seguidos (Colher tudo) somam num "+N" só.
  const popSum = useRef(new Map<HTMLElement, { sum: number; timer: ReturnType<typeof setTimeout> }>());
  const pop = useCallback((el: HTMLElement | null, n: number) => {
    if (!el) return;
    const pending = popSum.current.get(el);
    if (pending) clearTimeout(pending.timer);
    const sum = (pending?.sum ?? 0) + n;
    const timer = setTimeout(() => {
      popSum.current.delete(el);
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      const item = { id: nextId(), x: r.left + r.width / 2, y: r.top + r.height, text: `+${sum.toLocaleString('pt-BR')}` };
      setPops((list) => [...list, item]);
      setTimeout(() => setPops((list) => list.filter((x) => x !== item)), 1400);
    }, reducedMotion() ? 200 : 650);
    popSum.current.set(el, { sum, timer });
  }, []);

  const show = useCallback((v: FarmView) => {
    setOffset(v.now - Date.now());
    const old = viewRef.current;
    if (old) {
      const coins = v.coins - old.coins;
      if (coins > 0) pop(coinsRef.current, coins);
      const got = stock(v) - stock(old);
      if (got > 0) pop(barnRef.current, got);
    }
    viewRef.current = v;
    setView(v);
  }, [pop]);
  const refresh = useCallback(() => farmApi.mine().then(show, (err: Error) => say(err.message, true)), [say, show]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(() => { if (!document.hidden && !drag.current) void refresh(); }, 20_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [refresh]);

  // Convite de um amigo guardado no aparelho: aceita assim que a roça abre (uma vez só).
  const inviteSent = useRef(false);
  useEffect(() => {
    const from = pendingInvite();
    if (!hasView || !from || inviteSent.current) return;
    inviteSent.current = true;
    farmApi.acceptInvite(from).then(
      (r) => { clearInvite(); say(r.added ? `Agora você e ${r.nickname} são vizinhos. Veja em Vizinhos.` : `Você e ${r.nickname} já eram vizinhos.`); },
      (err: Error) => { if (err.message !== 'Sem conexão com o servidor.') clearInvite(); say(err.message, true); },
    );
  }, [hasView, say]);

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

  /** Fecha o painel, para ver o que acabou de chegar na roça. */
  const showScene = () => setPanel(null);

  // Esc fecha o painel aberto.
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPanel(null); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [panel]);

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
            const luck = after.lastHarvest.find((h) => h.plot === action.plot);
            fly(plotRect(action.plot), barnRef.current, got, crop);
            if (luck?.bounty) {
              effect(action.plot, 'bounty', `Farta! +${got}`);
              sfx('bounty');
            } else {
              effect(action.plot, 'harvest', `+${got} ${CROP[crop].name}`);
              sfx('harvest');
            }
            setTimeout(() => effect(action.plot, 'harvest', `+${xp} XP`), 350);
            if (luck && luck.combo >= 2) {
              setCombo({ n: luck.combo, bonus: comboXp(luck.combo), id: nextId() });
              sfxCombo(luck.combo);
            }
            if (luck?.rare) {
              effect(action.plot, 'rare');
              setTimeout(() => sfx('rare'), 300);
              const first = (before.album[crop] ?? 0) === 0;
              setBought({
                title: first ? 'Figurinha nova!' : 'Achou outra rara!',
                about: first
                  ? `${RARES[crop]} foi para o seu álbum (em Metas). Veio com +${LUCK.rareExtra} de ${CROP[crop].name.toLowerCase()} e +${LUCK.rareXp} XP.`
                  : `${RARES[crop]} de novo: +${LUCK.rareExtra} de ${CROP[crop].name.toLowerCase()} e +${LUCK.rareXp} XP.`,
                rare: crop,
              });
            }
            break;
          }
          case 'claimAlbum': {
            const prize = ALBUM_PRIZES[before.albumPrizes]!;
            sfx('level');
            fly(from, coinsRef.current, 6);
            setBought({ title: 'Prêmio do álbum!', about: `${prize.at} figurinhas diferentes: +${prize.coins} tostões e +${prize.adubo} ${prize.adubo === 1 ? 'adubo' : 'adubos'}.` });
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
          case 'collect': {
            const got = (after.products[action.product] ?? 0) - (before.products[action.product] ?? 0);
            fly(from, barnRef.current, got);
            sfx('harvest');
            say(`Recolheu ${got} ${(got === 1 ? PRODUCTS[action.product].name : PRODUCTS[action.product].plural).toLowerCase()}: +${xp} XP. Está no celeiro.`);
            break;
          }
          case 'openGifts': {
            fly(from, barnRef.current, before.inbox.reduce((n, g) => n + g.amount, 0), before.inbox[0]?.crop);
            sfx('harvest');
            setTimeout(() => sfx('level'), 200);
            say(`Abriu ${giftsText(before.inbox)}. Está no celeiro.`);
            break;
          }
          case 'buyRocado':
            sfx('buy');
            setTimeout(() => sfx('level'), 200);
            setBought({ title: 'Roçado novo!', about: `${ROCADO.plots} canteiros novos esperando semente. Use os botões Horta e Roçado para ir de um terreno ao outro.` });
            break;
          case 'upgradeSoil': {
            const soil = SOILS[after.plots[action.plot]!.soil]!;
            effect(action.plot, 'bounty', soil.name);
            sfx('buy');
            setTimeout(() => sfx('level'), 200);
            say(`${soil.name} no canteiro ${action.plot + 1}: ${soil.about.split(': ')[1] ?? soil.about}`);
            break;
          }
          case 'mill':
            sfx('plant');
            say('A mandioca foi para o forno. A farinha sai na hora marcada.');
            break;
          case 'millNow':
            sfx('level');
            say('Fila adiantada: a farinha está pronta.');
            break;
          case 'claim': {
            const goal = GOALS.find((g) => g.id === action.goal)!;
            const medal = MEDALS[(after.goals.find((g) => g.id === action.goal)?.medals ?? 1) - 1]!;
            sfx('level');
            fly(from, coinsRef.current, 6);
            setBought({ title: `Medalha de ${medal.name.toLowerCase()}!`, about: `${goal.name}: +${medal.coins} tostões e +${medal.adubo} ${medal.adubo === 1 ? 'adubo' : 'adubos'}.` });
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
  function orchard(button: Element) {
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

  /** Na visita a um vizinho fixo: manda um pouco da colheita do celeiro. */
  function sendGift(crop: CropId) {
    if (!visit) return;
    setGiftOpen(false);
    queue.current = queue.current.then(async () => {
      try {
        const r = await farmApi.sendGift(visit.accountId, crop);
        setVisit(r);
        show(r.me);
        sfx('buy');
        setTimeout(() => sfx('help'), 250);
        say(`Mandou ${NEIGHBOR_GIFTS.amount} de ${CROP[crop].name.toLowerCase()} para ${visit.nickname}. O pacote fica esperando lá até ser aberto.`);
      } catch (err) {
        say((err as Error).message, true);
      }
    });
  }

  const plotAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-plot]');
    return el ? Number(el.getAttribute('data-plot')) : null;
  };

  // Câmera: dois dedos aproximam; um dedo (ou o mouse) fora dos canteiros arrasta a cena quando ela está de perto.
  const camBox: Box = narrow ? (fit ?? COMPACT_BOX) : WIDE_BOX;
  useEffect(() => { camBoxRef.current = camBox; });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: 'pan'; x: number; y: number; cam: Camera } | { kind: 'pinch'; dist: number; cam: Camera } | null>(null);
  const svgRect = () => svgRef.current?.getBoundingClientRect() ?? null;
  const pinchDist = () => { const [a, b] = [...pointers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const pinchMid = () => { const [a, b] = [...pointers.current.values()]; return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null; };

  function onDown(e: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // Segundo dedo: vira zoom e cancela o arrasto de ferramenta.
      endDrag();
      gesture.current = { kind: 'pinch', dist: pinchDist(), cam };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const i = plotAt(e.clientX, e.clientY);
    if (i === null) {
      if (cam.zoom > 1 && e.button === 0) {
        gesture.current = { kind: 'pan', x: e.clientX, y: e.clientY, cam };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }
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
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const rect = svgRect();
    if (g && rect) {
      if (g.kind === 'pinch' && pointers.current.size >= 2) {
        const mid = pinchMid()!;
        setCam(zoomAt(g.cam, camBox, rect, mid.x, mid.y, g.cam.zoom * (pinchDist() / Math.max(1, g.dist))));
      } else if (g.kind === 'pan') {
        const u = unitsPerPixel(g.cam, camBox, rect);
        setCam(clampCamera({ ...g.cam, x: g.cam.x - (e.clientX - g.x) * u, y: g.cam.y - (e.clientY - g.y) * u }, camBox));
      }
      return;
    }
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
  const endPointer = (e: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2 && gesture.current?.kind === 'pinch') gesture.current = null;
    if (pointers.current.size === 0) gesture.current = null;
    endDrag();
  };

  async function openNeighbors() {
    setPanel('vizinhos');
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
      setGiftOpen(false);
      setArea('casa');
      setVisit(v);
      show(v.me);
      setPanel(null);
      setSelected(null);
      setSeedFor(null);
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

  const nextUp = nextUnlock(view.level);
  const levelPct = Math.min(100, ((view.xp - view.levelFrom) / (view.levelTo - view.levelFrom)) * 100);
  const barn = (Object.entries(view.barn) as [CropId, number][]).filter(([, n]) => n > 0);
  const goods = (Object.entries(view.products) as [ProductId, number][]).filter(([, n]) => n > 0);
  const barnCount = barn.reduce((sum, [, n]) => sum + n, 0) + goods.reduce((sum, [, n]) => sum + n, 0);
  const barnValue = barn.reduce((sum, [c, n]) => sum + n * salePrice(view?.improvements, c), 0) + goods.reduce((sum, [p, n]) => sum + n * PRODUCTS[p].price, 0);
  const ripeCount = view.plots.filter((p) => ripeNow(p, now)).length;
  const anyRipe = ripeCount > 0;
  const careCount = view.plots.filter((p) => p.crop && !ripeNow(p, now) && p.problems.length > 0).length;
  const harvestAll = () => {
    const v = viewRef.current;
    if (!v) return;
    v.plots.forEach((p, i) => { if (ripeNow(p, Date.now() + offset)) run({ type: 'harvest', plot: i }, i); });
  };
  const careAll = () => {
    const v = viewRef.current;
    if (!v) return;
    v.plots.forEach((p, i) => { if (p.crop && !ripeNow(p, Date.now() + offset)) p.problems.forEach((problem) => run({ type: 'tend', plot: i, problem }, i)); });
  };
  const sel = selected !== null ? view.plots[selected] : undefined;
  const hovered = hover && (visit ? visit.farm.plots : view.plots)[hover.plot];
  const showSeeds = !visit && (tool === 'semente' || seedFor !== null);
  const orderReady = view.orders.some((o) => !o.done && o.items.every((x) => (view.barn[x.crop] ?? 0) >= x.amount));
  const madeReady = view.animals.some((a) => a.open && a.ready > 0) || view.mill.queue.some((t) => t <= now);
  const medalReady = view.goals.some((g) => g.claimable) || albumReady(view);
  const act = (action: FarmAction, el: HTMLElement) => run(action, null, el.getBoundingClientRect());
  // Lugares da produção na cena. Na visita, só o desenho do que o vizinho tem.
  const myStations: Station[] = [
    { id: 'ovo', owned: true, ready: view.animals.find((a) => a.product === 'ovo')?.ready ?? 0 },
    { id: 'leite', owned: view.improvements.includes('curral'), ready: view.animals.find((a) => a.product === 'leite' && a.open)?.ready ?? 0 },
    { id: 'farinha', owned: view.mill.open, ready: view.mill.queue.filter((t) => t <= now).length, busy: view.mill.queue.some((t) => t > now) },
  ];
  const stations: Station[] = visit
    ? [{ id: 'ovo', owned: true, ready: 0 }, ...(['leite', 'farinha'] as const).map((id) => ({ id, owned: visit.farm.improvements.includes(id === 'leite' ? 'curral' : 'farinha'), ready: 0 }))]
    : myStations;
  /** Toque num lugar da produção: recolhe o que está pronto; senão abre o painel com o tempo que falta. */
  const onStation = (id: StationId, el: Element) => {
    if (collectHint) { setCollectHint(false); try { localStorage.setItem('sertao-recolheu', '1'); } catch { /* sem armazenamento, a dica volta na próxima visita */ } }
    const st = myStations.find((x) => x.id === id);
    if (st?.owned && st.ready > 0) { run({ type: 'collect', product: id }, null, el.getBoundingClientRect()); return; }
    play('tap');
    setPanel('producao');
  };
  const shop = () => setGemShop(true);

  /** Botões da borda: cada um abre um painel. `alert` acende o aviso de que tem coisa para fazer lá. */
  // Festa: avisa só quando a entrega da vez já cabe no celeiro.
  const festaAsk = view.festa && FESTAS.find((f) => f.id === view.festa!.id)?.steps[view.festa.step];
  const festaReady = !!festaAsk && (view.barn[festaAsk.crop] ?? 0) >= festaAsk.amount;
  const rail: { id: Panel; name: string; icon: ReactNode; alert?: boolean; count?: number }[] = [
    { id: 'celeiro', name: 'Celeiro', icon: <BarnIcon />, count: barnCount },
    { id: 'dia', name: 'Dia', icon: <GiftIcon />, alert: view.giftReady || festaReady || orderReady },
    { id: 'producao', name: 'Produção', icon: <ProductIcon product="ovo" size={24} />, alert: madeReady },
    { id: 'metas', name: 'Metas', icon: <MedalIcon />, alert: medalReady },
    { id: 'fazenda', name: 'Fazenda', icon: <HouseIcon /> },
    { id: 'vizinhos', name: 'Vizinhos', icon: <NeighborsIcon />, alert: view.inbox.length > 0 },
    { id: 'ajuda', name: 'Ajuda', icon: <HelpIcon /> },
  ].filter((r) => !narrow || r.id !== 'ajuda') as typeof rail;
  const goArea = (to: 'casa' | 'rocado') => {
    play('tap');
    setSelected(null);
    setSeedFor(null);
    setCam(homeCamera(camBox));
    setArea(to);
  };
  const zoomBy = (k: number) => {
    const rect = svgRect();
    if (rect) setCam(zoomAt(cam, camBox, rect, rect.left + rect.width / 2, rect.top + rect.height / 2, cam.zoom * k));
  };
  const openPanel = (id: Panel) => {
    play('tap');
    if (id === 'vizinhos') { void openNeighbors(); return; }
    setPanel(panel === id ? null : id);
  };

  return (
    <div className={`sertao-body ${panel ? 'with-panel' : ''}`}>
      {topbarSlot && createPortal(
        <span className="farm-wallet">
          <button type="button" className="wallet-coins" ref={coinsRef} title="Tostões: abrir o celeiro" onClick={() => { play('tap'); setVisit(null); setPanel('celeiro'); }}>
            <CoinIcon size={20} /> <b data-testid="coins" title={`${coins.toLocaleString('pt-BR')} tostões`}>{balance(coins, narrow)}</b>
          </button>
          <button type="button" className="wallet-gems" title="Joias: abrir a loja" onClick={() => { play('tap'); setGemShop(true); }}>
            <GemIcon size={18} /> <b data-testid="gems">{balance(view.gems, narrow)}</b> <span aria-hidden="true">+</span>
          </button>
        </span>,
        topbarSlot,
      )}

      <div className={`scene-wrap ${visit ? 'visiting' : ''}`}>
        <Scene
          plots={visit ? visit.farm.plots : view.plots} now={now} visiting={!!visit} compact={narrow}
          house={visit ? visit.farm.house : view.house} improvements={visit ? visit.farm.improvements : view.improvements}
          lush={visit ? lushOf(visit.farm.level, visit.farm.improvements) : lushOf(view.level, view.improvements)}
          stations={stations} onStation={visit ? undefined : onStation} stationHint={collectHint}
          decor={visit ? visit.farm.decor : view.decor.placed} festa={visit ? visit.farm.festa : view.festa?.id ?? null}
          placing={!visit && placing !== null} onSpot={(spot) => { if (placing) { run({ type: 'placeDecor', decor: placing, spot }, null); setPlacing(null); } }}
          orchardReady={!visit && view.orchardReady} onOrchard={visit ? undefined : (el) => { if (view.orchardReady) orchard(el); else { play('tap'); say('O pomar dá cajus de novo amanhã.'); } }} viewBox={viewBoxOf(clampCamera(cam, camBox), camBox, fieldShift)}
          forSale={visit || !view.nextPlot ? null : { ...view.nextPlot, can: view.level >= view.nextPlot.level && view.coins >= view.nextPlot.price }}
          selected={visit ? null : selected} sign={visit ? `Roça de ${visit.nickname}` : undefined} effects={effects} svgRef={svgRef}
          cursor={visit ? toolCursor('mao') : toolCursor(tool)} touchAction="none"
          onActivate={(i) => (visit ? visitPlot(i) : touchPlot(i))}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endPointer} onPointerCancel={endPointer} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
        />
        {combo && !visit && (
          <p key={combo.id} className="combo-pill" role="status">Sequência ×{combo.n}{combo.bonus > 0 && <small>+{combo.bonus} XP cada</small>}</p>
        )}
        {!visit && view.inbox.length > 0 && (
          <button type="button" className="gift-parcel" onClick={(e) => run({ type: 'openGifts' }, null, e.currentTarget.getBoundingClientRect())}
            title={giftsText(view.inbox)}>
            <ParcelIcon />
            <span><b>{view.inbox.length === 1 ? `Presente de ${view.inbox[0]!.fromName}` : `${view.inbox.length} presentes de vizinhos`}</b><small>Toque para abrir</small></span>
          </button>
        )}
        {(!visit || visit.farm.plots.length > MAX_PLOTS) && (
          <button type="button" className={`area-switch ${area}`} onClick={() => goArea(area === 'casa' ? 'rocado' : 'casa')}>
            {area === 'casa' ? <>Roçado <span aria-hidden="true">›</span></> : <><span aria-hidden="true">‹</span> Horta</>}
          </button>
        )}
        <div className="zoom-ctl" role="group" aria-label="Aproximar a roça">
          <button type="button" aria-label="Aproximar" disabled={cam.zoom >= MAX_ZOOM} onClick={() => zoomBy(1.35)}>+</button>
          <button type="button" aria-label="Afastar" disabled={cam.zoom <= 1} onClick={() => zoomBy(1 / 1.35)}>−</button>
          {cam.zoom > 1 && <button type="button" className="recenter" aria-label="Ver a roça inteira" title="Ver a roça inteira" onClick={() => setCam(homeCamera(camBox))}>⤢</button>}
        </div>
      </div>

      <div className="farm-hud">
        {visit ? (
          <div className="hud-me">
            <PlayerAvatar id={visit.avatar} size={narrow ? 30 : 42} />
            <span>
              <b>{visit.nickname}</b>
              <span className="lvl" title={`Nível ${visit.farm.level}`}><span className="lvl-badge">{visit.farm.level}</span> <MedalRow medals={visit.farm.medals} /></span>
            </span>
            <button type="button" className="hud-back" onClick={() => { play('tap'); setVisit(null); }}>&lsaquo; Minha roça</button>
          </div>
        ) : (
          <div className="hud-me">
            <PlayerAvatar id={avatar} size={narrow ? 30 : 42} />
            <span>
              <b>{nickname}</b>
              <span className="lvl" title={`${view.xp} de experiência`}>
                <span className="lvl-badge">{view.level}</span>
                <span className="xp-bar"><span style={{ width: `${levelPct}%` }} /></span>
                <small className="xp-num">{view.xp - view.levelFrom}/{view.levelTo - view.levelFrom}</small>
              </span>
              {nextUp && <small className="next-unlock" title={`No nível ${nextUp.level} libera: ${nextUp.names.join(', ')}`}>Nível {nextUp.level}: {nextUp.names.slice(0, 2).join(' e ')}{nextUp.names.length > 2 ? ` +${nextUp.names.length - 2}` : ''}</small>}
            </span>
          </div>
        )}
        <div className="hud-right">
          {!narrow && <button type="button" className="hud-icon" title="Todos os jogos" aria-label="Voltar para todos os jogos" onClick={() => { play('tap'); onHome(); }}>&lsaquo;</button>}
          {narrow && <button type="button" className="hud-icon" aria-pressed={panel === 'ajuda'} title="Como se joga" aria-label="Como se joga" onClick={() => openPanel('ajuda')}><HelpIcon /></button>}
          <button type="button" className="hud-icon" aria-pressed={music} title={music ? 'Desligar a música' : 'Ligar a música'} aria-label={music ? 'Desligar a música' : 'Ligar a música'}
            onClick={() => { const on = !music; setMusicOn(on); saveMusic(on); }}>
            <MusicIcon off={!music || muted} />
          </button>
          {toggleFullscreen && (
            <button type="button" className="hud-icon" aria-pressed={fullscreen} title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} onClick={toggleFullscreen}>
              <FullscreenIcon on={fullscreen} />
            </button>
          )}
        </div>
      </div>

      {placing && !visit && (
        <div className="placing-bar" role="status">
          <span>Toque num lugar marcado para pôr: <b>{DECOR[placing].name}</b></span>
          <button type="button" onClick={() => { play('tap'); setPlacing(null); }}>Cancelar</button>
        </div>
      )}

      <nav className="farm-rail" aria-label="Painéis da roça">
        {rail.map((r) => (
          <button key={r.id} type="button" aria-pressed={panel === r.id} aria-label={r.alert ? `${r.name} (tem novidade)` : r.name} title={r.name}
            data-rail={r.id} ref={r.id === 'celeiro' ? barnRef : undefined} onClick={() => openPanel(r.id)}>
            {r.icon}
            <span>{r.name}</span>
            {r.count ? <em className="rail-count">{r.count}</em> : r.alert ? <em className="rail-dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </nav>

      <div className="farm-dock">
        {visit ? (
          <>
            <p className="visit-note">
              Toque nos canteiros com <b>Ajudar</b> para cuidar (a ajuda ainda rende {view.helpsLeft} vezes hoje) e nos com <b>Beliscar</b> para levar 1 (restam {view.pinchesLeft} hoje).
            </p>
            {visit.friend && <GiftPicker visit={visit} view={view} open={giftOpen} onOpen={setGiftOpen} onSend={sendGift} />}
          </>
        ) : (
          <>
            {area === 'rocado' && view.plots.length <= MAX_PLOTS && (
              <section className="rocado-sale">
                <div>
                  <b>Roçado à venda</b>
                  <p>Mais {ROCADO.plots} canteiros, longe da casa. Abre com a horta cheia ({view.plots.length} de {MAX_PLOTS} canteiros) e a partir do nível {ROCADO.level}.</p>
                </div>
                <button type="button" className="primary" disabled={view.plots.length < MAX_PLOTS || view.level < ROCADO.level || view.coins < ROCADO.price}
                  onClick={(e) => run({ type: 'buyRocado' }, null, e.currentTarget.getBoundingClientRect())}>
                  Comprar: <CoinIcon size={14} /> {ROCADO.price.toLocaleString('pt-BR')}
                </button>
              </section>
            )}
            {sel?.crop && (
              <section className="plot-info">
                <CropIcon crop={sel.crop} size={44} />
                <div>
                  <b>{CROP[sel.crop].name}</b> · canteiro {selected! + 1}
                  <p>{ripeNow(sel, now) ? `Madura: dá ${sel.amount ?? '...'}.` : `Fica pronta em ${timeLeft(sel.readyAt - now)}.`}
                    {sel.harvestsLeft !== undefined && (sel.harvestsLeft > 1 ? ` O pé ainda dá ${sel.harvestsLeft} colheitas.` : ' Última colheita deste pé.')}
                    {sel.problems.length > 0 && ` Precisa: ${sel.problems.map((p) => PROBLEMS[p].name.toLowerCase()).join(' e ')}. Cada problema sem cuidado até amadurecer tira um quarto da colheita.`}</p>
                </div>
                <button type="button" className="close-x" aria-label="Fechar" onClick={() => setSelected(null)}>×</button>
                <SoilRow plot={selected!} view={view} onUpgrade={(plot) => run({ type: 'upgradeSoil', plot }, plot)} />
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

            {showSeeds && (
              <section className="seeds" aria-label="Sementes">
                {seedFor !== null && <p className="seeds-for">Escolha a semente para o canteiro {seedFor + 1}.</p>}
                {seedFor !== null && <SoilRow plot={seedFor} view={view} onUpgrade={(plot) => run({ type: 'upgradeSoil', plot }, plot)} />}
                {seed && seedFor === null && view.plots.some((p) => !p.crop) && (
                  <button type="button" className="primary plant-all" onClick={() => {
                    const v = viewRef.current;
                    if (!v) return;
                    v.plots.forEach((p, i) => { if (!p.crop) run({ type: 'plant', plot: i, crop: seed }, i); });
                  }}>Plantar {CROP[seed].name.toLowerCase()} em todos os vazios ({view.plots.filter((p) => !p.crop).length})</button>
                )}
                <Slider className="seed-list" role="radiogroup" aria-label="Semente para plantar">
                  {CROPS.map((c) => {
                    const locked = view.level < c.level;
                    const best = !locked && c.id === bestSeed(view.improvements, view.level);
                    return (
                      <button key={c.id} type="button" role="radio" aria-checked={seed === c.id} disabled={locked} onClick={() => pickSeed(c.id)}
                        className={best ? 'best' : undefined} title={best ? 'A que mais rende por hora no seu nível' : undefined}>
                        {best && <em className="best-tag">Rende mais</em>}
                        {!best && c.regrow && <em className="best-tag regrow-tag">{c.regrow.harvests} colheitas</em>}
                        <CropIcon crop={c.id} size={narrow ? 30 : 38} />
                        <b>{c.name}</b>
                        {locked ? <small>Nível {c.level}</small> : (
                          <>
                            <small><CoinIcon size={12} /> {c.seed} · {timeLeft(growTime(view.improvements, c.id))}</small>
                            <small className="profit">+{profitPerHour(view.improvements, c.id)}/h</small>
                          </>
                        )}
                      </button>
                    );
                  })}
                </Slider>
              </section>
            )}

            {narrow && !showSeeds && !sel?.crop && (ripeCount > 0 || careCount > 0) && (
              <div className="quick-acts">
                {careCount > 0 && <button type="button" className="care-all" onClick={careAll}>Cuidar {careCount}</button>}
                {ripeCount > 0 && <button type="button" className="harvest-all" onClick={harvestAll}>Colher {ripeCount}</button>}
              </div>
            )}
            {!showSeeds && !sel?.crop && (
              <p className={`tool-hint ${hintOn ? '' : 'off'}`} role="status">{TOOLS.find((t) => t.id === tool)!.hint}{tool !== 'mao' && ' Arraste por cima dos canteiros para fazer vários de uma vez.'}</p>
            )}
            <Slider className="toolbar" role="toolbar" aria-label="Ferramentas">
              {TOOLS.filter((t) => moreTools || MAIN_TOOLS.includes(t.id) || t.id === tool).map((t) => (
                <button key={t.id} type="button" aria-pressed={tool === t.id} title={t.hint}
                  onClick={() => { sfx('tool'); setTool(t.id); setSelected(null); setSeedFor(null); }}>
                  {t.id === 'semente' && seed ? <CropIcon crop={seed} size={32} /> : <img src={toolImage(t.id)} alt="" width="32" height="32" />}
                  {t.id === 'adubo' && <em className="tool-count">{view.items.adubo ?? 0}</em>}
                  <span>{t.id === 'semente' && seed ? CROP[seed].name : t.name}</span>
                </button>
              ))}
              <button type="button" className="more-tools" aria-expanded={moreTools} title={moreTools ? 'Guardar a enxada, o regador, o catar e o cesto' : 'Enxada, regador, catar e cesto'}
                onClick={() => { sfx('tool'); setMoreTools(!moreTools); if (moreTools && !MAIN_TOOLS.includes(tool)) setTool('mao'); }}>
                <b aria-hidden="true">{moreTools ? '‹' : '···'}</b><span>{moreTools ? 'Menos' : 'Mais'}</span>
              </button>
              {!narrow && <button type="button" className="harvest-all" disabled={!anyRipe} onClick={harvestAll}>Colher tudo</button>}
              {!narrow && careCount > 0 && <button type="button" className="care-all" onClick={careAll}>Cuidar de tudo</button>}
              {view.orchardReady && (
                <button type="button" className="orchard" onClick={(e) => orchard(e.currentTarget)}>
                  <CropIcon crop={PERKS.pomarCrop} size={26} /> Colher o pomar
                </button>
              )}
            </Slider>
          </>
        )}
      </div>

      {panel && (
        <aside className="farm-panel" aria-labelledby="panel-title">
          <header>
            <h2 id="panel-title">{PANEL_TITLE[panel]}</h2>
            <button type="button" className="close-x" autoFocus aria-label="Fechar o painel" onClick={() => { play('tap'); setPanel(null); }}>×</button>
          </header>
          <div className="panel-body">
            {panel === 'celeiro' && (
              <section className="barn" id="celeiro" aria-label="Celeiro">
                {barn.length + goods.length === 0 ? <p className="sertao-note">Vazio. O que você colhe e recolhe fica aqui até vender.</p> : (
                  <>
                    <ul className="stock">
                      {barn.map(([c, n]) => (
                        <li key={c}>
                          <span className="stock-icon"><CropIcon crop={c} size={48} /><em className="qty">{n}</em></span>
                          <span className="stock-name">{CROP[c].name}<small><CoinIcon size={12} /> {salePrice(view.improvements, c)} cada</small></span>
                          <button type="button" aria-label={`Vender ${n} ${CROP[c].name}`} onClick={(e) => sell({ type: 'sell', crop: c, amount: n }, e.currentTarget)}>Vender</button>
                        </li>
                      ))}
                      {goods.map(([p, n]) => (
                        <li key={p}>
                          <span className="stock-icon"><ProductIcon product={p} size={48} /><em className="qty">{n}</em></span>
                          <span className="stock-name">{n === 1 ? PRODUCTS[p].name : PRODUCTS[p].plural}<small><CoinIcon size={12} /> {PRODUCTS[p].price} cada</small></span>
                          <button type="button" aria-label={`Vender ${n} ${n === 1 ? PRODUCTS[p].name : PRODUCTS[p].plural}`} onClick={(e) => sell({ type: 'sellProduct', product: p, amount: n }, e.currentTarget)}>Vender</button>
                        </li>
                      ))}
                    </ul>
                    <button type="button" className="primary" onClick={(e) => sell({ type: 'sellAll' }, e.currentTarget)}>
                      Vender tudo: <CoinIcon size={16} /> {barnValue}
                    </button>
                  </>
                )}
                <p className="sertao-note">Os tostões são do Sertão Fértil: não se compram e não viram dinheiro. Eles ficam só na roça.</p>
              </section>
            )}
            {panel === 'dia' && <FarmNotice onError={(text) => say(text, true)} />}
            {panel === 'dia' && <FestaCard view={view} now={now} onAct={act} />}
            {panel === 'dia' && <Daily view={view} now={now} onAct={act} onShop={shop} />}
            {panel === 'producao' && <Production view={view} now={now} onAct={act} onShop={shop} timeLeft={timeLeft} />}
            {panel === 'metas' && <Goals view={view} onAct={act} />}
            {panel === 'fazenda' && (
              <>
                {(view.house > 0 || view.improvements.length > 0) && (
                  <ul className="perk-chips" aria-label="Ajudas da sua fazenda">
                    {view.house > 0 && <li title={housePerk(view.house)}>{HOUSES[view.house]!.name}: +{Math.round(HOUSES[view.house]!.xpBonus * 100)}% XP, +{HOUSES[view.house]!.extraHelps} ajudas</li>}
                    {IMPROVEMENTS.filter((x) => view.improvements.includes(x.id)).map((x) => <li key={x.id} title={x.perk}><ImprovementIcon id={x.id} size={20} /> {x.perk}</li>)}
                  </ul>
                )}
                <Fazenda view={view} onBuy={(action) => run(action, null)} onShop={shop} />
                <DecorShop view={view} onBuy={(action) => run(action, null)} onShop={shop} onPlace={(decor) => { play('tap'); setPlacing(decor); setPanel(null); }} />
                {(EXCHANGE.coinsToChipsOpen || EXCHANGE.chipsToCoinsOpen) && <Exchange view={view} onDone={(farm, text) => { show(farm); say(text); sfx('coin'); }} onError={(text) => { sfx('nope'); say(text, true); }} />}
              </>
            )}
            {panel === 'vizinhos' && (
              <Ranking refresh={neighbors} />
            )}
            {panel === 'vizinhos' && (
              <Neighbors accountId={accountId} neighbors={neighbors} onVisit={(n) => void goVisit(n)} onChange={setNeighbors} onError={(text) => say(text, true)} />
            )}
            {panel === 'ajuda' && (
              <section className="help">
                <ul>
                  <li><b>Plantar:</b> toque num canteiro vazio com a Mão e escolha a semente, ou pegue a ferramenta Semente e arraste por cima dos canteiros.</li>
                  <li><b>Cuidar:</b> mato, lagarta e terra seca tiram um quarto da colheita cada. Use a enxada, a mão de catar e o regador, ou "Cuidar de tudo".</li>
                  <li><b>Colher e vender:</b> o que brilha está maduro. A colheita vai para o celeiro, e lá vira tostões.</li>
                  <li><b>Todo dia:</b> presente do dia, pedidos do atravessador (pagam mais que o celeiro) e os bichos da Produção.</li>
                  <li><b>Metas:</b> cada meta dá medalhas de bronze, prata e ouro, com tostões e adubo.</li>
                  <li><b>Vizinhos:</b> visite roças para ajudar (rende experiência e tostões) e beliscar um pouquinho do que está maduro. Em Vizinhos, "Mandar convite" faz de um amigo seu vizinho fixo.</li>
                  <li><b>Roçado:</b> com a horta cheia e nível {ROCADO.level}, compre o roçado: mais {ROCADO.plots} canteiros num terreno à parte. O botão Roçado / Horta, no canto da cena, leva de um ao outro.</li>
                  <li><b>Terra:</b> toque num canteiro com a Mão para ver a terra dele. Terra adubada e terra de massapê fazem crescer mais rápido e dar mais, para sempre naquele canteiro.</li>
                  <li><b>Pés que rebrotam:</b> caju e umbu dão 3 colheitas. Depois de colher, o pé fica e dá de novo em menos tempo.</li>
                  <li><b>Colheita caprichada:</b> às vezes um canteiro sai farto e dá o dobro. Colher um atrás do outro faz sequência e rende experiência a mais. E de vez em quando sai uma colheita rara, que vira figurinha no álbum (em Metas), com prêmio a cada tanto de figurinhas.</li>
                  <li><b>Presentes:</b> na roça de um vizinho fixo, "Mandar presente" leva {NEIGHBOR_GIFTS.amount} de uma colheita do seu celeiro, um por vizinho a cada dia. O que você ganha aparece como um pacote na sua roça: toque para abrir.</li>
                  <li><b>Joias:</b> só adiantam o caminho. Tudo também se consegue com tostões e tempo.</li>
                </ul>
                <button type="button" onClick={() => { setPanel(null); setTour(true); }}>Rever a visita guiada</button>
                <p className="sertao-note">Os tostões são do Sertão Fértil: não se compram e não viram dinheiro. As joias só valem na roça.</p>
                <p className="sertao-note"><LegalLinks /></p>
              </section>
            )}
          </div>
        </aside>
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

      <div className="pops" aria-hidden="true">
        {pops.map((x) => <span key={x.id} className="pop" style={{ left: x.x, top: x.y }}>{x.text}</span>)}
      </div>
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

      {tour && !visit && <Tour onDone={() => setTour(false)} />}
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
            {bought.rare && <Sticker crop={bought.rare} on />}
            {bought.house !== undefined && (
              <svg viewBox="70 10 340 330" width="170" height="165" aria-hidden="true"><House tier={bought.house} night={false} /></svg>
            )}
            <h2>{bought.title}</h2>
            <p>{bought.about}</p>
            <small>Toque para continuar</small>
          </div>
        </div>
      )}

      {toast && <p key={toast.id} className={`sertao-toast ${toast.bad ? 'bad' : ''}`} role="status">{toast.text}</p>}
    </div>
  );
}

const PANEL_TITLE: Record<Panel, string> = {
  celeiro: 'Celeiro', dia: 'Dia na roça', producao: 'Produção', metas: 'Metas e álbum', fazenda: 'Fazenda', vizinhos: 'Vizinhança', ajuda: 'Como se joga',
};

/** Ícones da borda, no mesmo traço da roça. */
function RailSvg({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><g stroke="#3a120d" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">{children}</g></svg>;
}
const GiftIcon = () => <RailSvg><rect x="5" y="13" width="22" height="15" fill="#e0703a" /><rect x="3" y="9" width="26" height="6" fill="#f2a524" /><path d="M16 9 V28" fill="none" /><path d="M16 9 C12 3 7 5 10 9 Z M16 9 C20 3 25 5 22 9 Z" fill="#ffc233" /></RailSvg>;
const MedalIcon = () => <RailSvg><path d="M10 2 L16 12 L22 2" fill="#d5321f" /><circle cx="16" cy="20" r="10" fill="#ffcf3a" /></RailSvg>;
const HouseIcon = () => <RailSvg><path d="M4 15 L16 5 L28 15" fill="none" /><path d="M7 13 V28 H25 V13" fill="#f4d9a6" /><rect x="13" y="19" width="6" height="9" fill="#8a5a2e" /></RailSvg>;
const NeighborsIcon = () => <RailSvg><circle cx="11" cy="11" r="5" fill="#d9a06b" /><circle cx="22" cy="12" r="4.5" fill="#c4612f" /><path d="M3 28 C3 19 19 19 19 28 Z" fill="#4f8f3a" /><path d="M15 28 C15 21 29 21 29 28 Z" fill="#0d6b70" /></RailSvg>;
const HelpIcon = () => <RailSvg><circle cx="16" cy="16" r="12" fill="#fff6e0" /><path d="M12 12 C12 7 20 7 20 12 C20 15 16 15 16 19" fill="none" strokeWidth="2.5" /><circle cx="16" cy="24" r="1" fill="#3a120d" /></RailSvg>;

function FullscreenIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={on ? 'M9 3 V9 H3 M15 3 V9 H21 M9 21 V15 H3 M15 21 V15 H21' : 'M3 9 V3 H9 M21 9 V3 H15 M3 15 V21 H9 M21 15 V21 H15'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
      <p className="sertao-note">Casas e melhorias deixam a terra mais verde e ajudam a roça. Vale a casa atual e todas as melhorias que você tem.</p>
      <div className="house-row">
        <svg viewBox="70 10 340 330" width="96" height="93" aria-hidden="true"><House tier={view.house} night={false} /></svg>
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

/** "3 de milho de Zé e 3 de feijão de Ana" */
function giftsText(gifts: FarmView['inbox']): string {
  const parts = gifts.map((g) => `${g.amount} de ${CROP[g.crop].name.toLowerCase()} de ${g.fromName}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0] ?? '';
}

/** Na roça de um vizinho fixo: escolher o que mandar de presente (do seu celeiro). */
function GiftPicker({ visit, view, open, onOpen, onSend }: { visit: Visit; view: FarmView; open: boolean; onOpen: (open: boolean) => void; onSend: (crop: CropId) => void }) {
  const { amount } = NEIGHBOR_GIFTS;
  if (visit.giftSent) return <p className="gift-row done"><ParcelIcon /> Você já mandou presente para {visit.nickname} hoje. Amanhã dá de novo.</p>;
  if (view.giftsLeft === 0) return <p className="gift-row done"><ParcelIcon /> Seus presentes de hoje acabaram. Amanhã dá de novo.</p>;
  const crops = CROPS.filter((c) => (view.barn[c.id] ?? 0) >= amount);
  if (!open) {
    return (
      <div className="gift-row">
        <button type="button" className="primary gift-open" onClick={() => { play('tap'); onOpen(true); }}><ParcelIcon /> Mandar presente</button>
        <small>{amount} de uma colheita do seu celeiro, uma vez por dia. Ainda dá para mandar {view.giftsLeft} hoje.</small>
      </div>
    );
  }
  return (
    <section className="gift-pick" aria-label={`Presente para ${visit.nickname}`}>
      <header>
        <b>O que mandar para {visit.nickname}?</b>
        <button type="button" className="close-x" aria-label="Fechar" onClick={() => onOpen(false)}>×</button>
      </header>
      {crops.length === 0 ? (
        <p>Precisa de pelo menos {amount} de uma colheita no celeiro. Colha e volte aqui.</p>
      ) : (
        <Slider className="gift-list" aria-label="Colheitas para mandar">
          {crops.map((c) => (
            <button key={c.id} type="button" onClick={() => onSend(c.id)} title={`Mandar ${amount} de ${c.name.toLowerCase()}`}>
              <CropIcon crop={c.id} size={34} />
              <b>{amount} {c.name.toLowerCase()}</b>
              <small>tem {view.barn[c.id]}</small>
            </button>
          ))}
        </Slider>
      )}
    </section>
  );
}

const ParcelIcon = () => (
  <svg className="parcel-icon" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <path d="M4 12 L16 7 L28 12 L16 17 Z" fill="#f2c46b" stroke="#3a120d" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M4 12 V24 L16 29 V17 Z" fill="#c98a3c" stroke="#3a120d" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M28 12 V24 L16 29 V17 Z" fill="#a86a2a" stroke="#3a120d" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M10 9.5 L22 14.5 V20 M22 14.5" fill="none" stroke="#d6402f" strokeWidth="2.4" />
    <path d="M16 7 C13 2 9 4 12 7.5 M16 7 C19 2 23 4 20 7.5" fill="#d6402f" stroke="#3a120d" strokeWidth="1.2" />
  </svg>
);

/** A terra de um canteiro e o botão de melhorar para a próxima. */
function SoilRow({ plot, view, onUpgrade }: { plot: number; view: FarmView; onUpgrade: (plot: number) => void }) {
  const tier = view.plots[plot]?.soil ?? 0;
  const soil = SOILS[tier]!;
  const next = SOILS[tier + 1];
  return (
    <div className="soil-row">
      <span className="soil-chip" style={{ background: soil.color }} aria-hidden="true" />
      <span><b>{soil.name}</b>{tier > 0 && <small> · {soil.about.split(': ')[1] ?? soil.about}</small>}</span>
      {next && (view.level < next.level
        ? <small className="soil-next">{next.name} no nível {next.level}</small>
        : <button type="button" disabled={view.coins < next.price} onClick={() => onUpgrade(plot)} title={next.about}>
            Virar {next.name.toLowerCase()}: <CoinIcon size={13} /> {next.price}
          </button>)}
    </div>
  );
}
