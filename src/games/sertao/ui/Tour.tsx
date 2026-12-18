/**
 * Visita guiada na primeira vez: quatro passos curtos, num cartão. Cada passo acende um anel
 * pulsando em volta do que ele explica (canteiro, ferramentas, celeiro, botões do lado), e o
 * cartão sobe para o alto da tela quando o alvo está embaixo.
 * Fica marcado no aparelho (localStorage) para não aparecer de novo.
 */
import { useEffect, useState } from 'react';
import { CROP } from '../engine';

const KEY = 'sertao-visita-guiada';

export const tourSeen = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
};

/** Cada passo aponta para o primeiro seletor que existir na tela. */
const STEPS: { title: string; text: string; target: string[] }[] = [
  { title: 'Bem-vindo à sua roça!', text: `Toque num canteiro vazio com a Mão e escolha uma semente. O coentro fica pronto em ${CROP.coentro.growMs / 60_000} minutos.`, target: ['[data-plot][data-empty]', '[data-plot]'] },
  { title: 'Cuide enquanto cresce', text: 'Se aparecer mato, lagarta ou terra seca, toque no canteiro. Cada problema sem cuidado tira um quarto da colheita.', target: ['[data-plot][data-problem]', '.farm-dock .toolbar'] },
  { title: 'Colha e venda', text: 'Quando brilhar, toque para colher. A colheita vai para o celeiro, e lá você vende por tostões.', target: ['[data-rail="celeiro"]'] },
  { title: 'Volte todo dia', text: 'Os botões de painel abrem o celeiro, o dia na roça (presente e pedidos), a produção dos bichos, as metas e a fazenda. Tostões e joias ficam no topo.', target: ['.farm-rail'] },
];

export function Tour({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const finish = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // Sem armazenamento: a visita só volta na próxima vez.
    }
    onDone();
  };
  const s = STEPS[step]!;
  const last = step === STEPS.length - 1;
  const rect = useTarget(s.target);
  const low = !!rect && rect.top + rect.height / 2 > window.innerHeight * 0.5;
  return (
    <>
    {rect && <span className="tour-ring" aria-hidden="true" style={{ left: rect.left - 8, top: rect.top - 8, width: rect.width + 16, height: rect.height + 16 }} />}
    <div className={`tour ${low ? 'top' : ''}`} role="dialog" aria-modal="false" aria-labelledby="tour-title">
      <span className="tour-step">{step + 1} de {STEPS.length}</span>
      <h2 id="tour-title">{s.title}</h2>
      <p>{s.text}</p>
      <div className="row">
        <button type="button" className="primary" autoFocus onClick={() => (last ? finish() : setStep(step + 1))}>{last ? 'Começar' : 'Próximo'}</button>
        {!last && <button type="button" onClick={finish}>Pular</button>}
      </div>
    </div>
    </>
  );
}

type Box = { left: number; top: number; width: number; height: number };

/** Onde está o alvo do passo. Acompanha zoom, painéis e giro do celular olhando de tempos em tempos. */
function useTarget(selectors: string[]): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  const key = selectors.join('|');
  useEffect(() => {
    const measure = () => {
      let el: Element | null = null;
      for (const sel of key.split('|')) if ((el = document.querySelector(sel))) break;
      const r = el?.getBoundingClientRect();
      const next = r && r.width > 0 ? { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) } : null;
      setBox((old) => (old && next && old.left === next.left && old.top === next.top && old.width === next.width && old.height === next.height ? old : next));
    };
    measure();
    const t = setInterval(measure, 300);
    window.addEventListener('resize', measure);
    return () => { clearInterval(t); window.removeEventListener('resize', measure); };
  }, [key]);
  return box;
}
