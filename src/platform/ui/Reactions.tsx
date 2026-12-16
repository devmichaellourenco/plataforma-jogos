import { useState } from 'react';
import { REACTIONS } from '../online/protocol';
import { SpeechIcon } from './Pieces';
import { play } from './sound';

/** Botão que abre as frases prontas da mesa com amigos. O jogo decide onde colocá-lo. */
export function ReactionMenu({ onReact }: { onReact: (reaction: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="react" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="react-toggle" aria-expanded={open} aria-label="Reagir" title="Reagir"
        onClick={() => { play('tap'); setOpen((o) => !o); }}>
        <SpeechIcon />
      </button>
      {open && (
        <div className="react-menu" role="menu">
          {REACTIONS.map((text, i) => (
            <button key={text} type="button" role="menuitem" onClick={() => { onReact(i); setOpen(false); }}>
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Balão com a reação de alguém, por cima do lugar dele. Some sozinho (animação de 3 s). */
export function ReactionBubble({ bubble }: { bubble: { id: number; reaction: number } }) {
  return <span key={bubble.id} className="bubble" role="status">{REACTIONS[bubble.reaction]}</span>;
}
