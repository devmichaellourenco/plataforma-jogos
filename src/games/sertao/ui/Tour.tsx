/**
 * Visita guiada na primeira vez: quatro passos curtos, num cartão embaixo da tela.
 * Fica marcado no aparelho (localStorage) para não aparecer de novo.
 */
import { useState } from 'react';
import { CROP } from '../engine';

const KEY = 'sertao-visita-guiada';

export const tourSeen = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
};

const STEPS: { title: string; text: string }[] = [
  { title: 'Bem-vindo à sua roça!', text: `Toque num canteiro vazio com a Mão e escolha uma semente. O coentro fica pronto em ${CROP.coentro.growMs / 60_000} minutos.` },
  { title: 'Cuide enquanto cresce', text: 'Se aparecer mato, lagarta ou terra seca, toque no canteiro. Cada problema sem cuidado tira um quarto da colheita.' },
  { title: 'Colha e venda', text: 'Quando brilhar, toque para colher. A colheita vai para o celeiro, e lá você vende por tostões.' },
  { title: 'Volte todo dia', text: 'Os botões do lado abrem o celeiro, o dia na roça (presente e pedidos), a produção dos bichos, as metas e a fazenda. Tostões e joias ficam no topo.' },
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
  return (
    <div className="tour" role="dialog" aria-modal="false" aria-labelledby="tour-title">
      <span className="tour-step">{step + 1} de {STEPS.length}</span>
      <h2 id="tour-title">{s.title}</h2>
      <p>{s.text}</p>
      <div className="row">
        <button type="button" className="primary" autoFocus onClick={() => (last ? finish() : setStep(step + 1))}>{last ? 'Começar' : 'Próximo'}</button>
        {!last && <button type="button" onClick={finish}>Pular</button>}
      </div>
    </div>
  );
}
