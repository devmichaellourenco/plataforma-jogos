import { useEffect, useRef, useState } from 'react';

/**
 * Cronômetro da declaração e da Fase 2. Reinicia quando `key` muda; chama `onExpire` uma vez
 * ao zerar. `active=false` pausa (não é a vez do jogador).
 * Partida local: conta `limitMs` a partir de quando fica ativo.
 * Mesa online: o servidor manda o fim (`deadlineAt`, em `Date.now()`) e só mostramos quanto falta.
 */
export function useCountdown(key: string, limitMs: number, active: boolean, onExpire: () => void, deadlineAt?: number): number {
  // Guarda a chave junto: ao trocar de fase, mostra o limite novo desde o primeiro quadro.
  const [tick, setTick] = useState({ key, left: limitMs });
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });
  useEffect(() => {
    if (!active) return;
    const end = deadlineAt ?? Date.now() + limitMs;
    let fired = false;
    const update = () => {
      const remaining = Math.max(0, Math.min(limitMs, end - Date.now()));
      setTick({ key, left: remaining });
      if (remaining === 0 && !fired) {
        fired = true;
        window.clearInterval(id);
        expire.current();
      }
    };
    const id = window.setInterval(update, 250);
    const first = window.setTimeout(update, 0);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(first);
      setTick({ key, left: limitMs });
    };
  }, [key, limitMs, active, deadlineAt]);
  return tick.key === key ? Math.min(tick.left, limitMs) : limitMs;
}
