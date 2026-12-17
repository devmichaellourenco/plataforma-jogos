/**
 * Faixa que rola para os lados sem a barra do navegador: arrasta com o dedo ou com o mouse,
 * rola com a roda do mouse, e o item que recebe foco (teclado ou toque) fica à vista.
 * A borda que ainda tem coisa escondida esmaece e mostra uma setinha. Só tela, sem regra.
 */
import { useCallback, useEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type HTMLAttributes, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

interface Props extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Classe da faixa de dentro (a que rola), ex.: "seed-list". */
  className: string;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Rola a faixa só o bastante para o item ficar inteiro à vista (com folga para a setinha). */
function show(track: HTMLElement, item: HTMLElement, smooth: boolean) {
  const pad = 40;
  const t = track.getBoundingClientRect();
  const r = item.getBoundingClientRect();
  let left = track.scrollLeft;
  if (r.left < t.left + pad) left -= t.left + pad - r.left;
  else if (r.right > t.right - pad) left += r.right - (t.right - pad);
  else return;
  track.scrollTo({ left, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
}

/** Quanto o mouse anda antes de virar arrasto (abaixo disso é clique). */
const DRAG_PX = 6;

export function Slider({ children, className, ...rest }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ left: false, right: false });
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEnds((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const first = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    return () => { cancelAnimationFrame(first); ro.disconnect(); };
  }, [measure, children]);

  // Roda do mouse (para cima e para baixo) rola de lado. Ouvinte nativo para poder segurar a rolagem da página.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      const before = el.scrollLeft;
      el.scrollLeft += e.deltaY;
      if (el.scrollLeft !== before) e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // O item escolhido (marcado) fica à vista quando a faixa aparece.
  useEffect(() => {
    const el = track.current;
    const on = el?.querySelector<HTMLElement>('[aria-checked=true], [aria-pressed=true]');
    if (el && on) show(el, on, false);
  }, []);

  const onFocus = (e: ReactFocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && e.target instanceof HTMLElement) show(e.currentTarget, e.target, true);
  };

  const nudge = (dir: -1 | 1) => {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.75, behavior: reduced() ? 'auto' : 'smooth' });
  };

  // Mouse: arrastar rola a faixa. O dedo já rola sozinho (rolagem nativa, com o embalo do aparelho).
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < DRAG_PX) return;
    if (!d.moved) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
    e.currentTarget.scrollLeft = d.left - dx;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    // Depois de arrastar, o soltar do mouse não vale como clique no botão de baixo.
    const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
    track.current?.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => track.current?.removeEventListener('click', stop, { capture: true }), 0);
  };

  return (
    <div className={`slider ${ends.left ? 'more-left' : ''} ${ends.right ? 'more-right' : ''}`}>
      <div ref={track} className={`slider-track ${className}`} {...rest}
        onScroll={measure} onFocus={onFocus} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
        {children}
      </div>
      {ends.left && <button type="button" className="slider-arrow left" tabIndex={-1} aria-label="Ver mais à esquerda" onClick={() => nudge(-1)}>‹</button>}
      {ends.right && <button type="button" className="slider-arrow right" tabIndex={-1} aria-label="Ver mais à direita" onClick={() => nudge(1)}>›</button>}
    </div>
  );
}
