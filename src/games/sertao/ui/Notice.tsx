/**
 * Chave do aviso no celular: avisa quando a roça fica pronta (colheita madura, bichos cheios,
 * farinha pronta). É um tipo de aviso próprio ('roca'), separado do aviso de fila das mesas.
 * Some quando o navegador ou o servidor não têm aviso.
 */
import { useEffect, useState } from 'react';
import { useAccount } from '../../../platform/ui/account-context';
import { play } from '../../../platform/ui/sound';
import { disablePush, enablePush, pushState, type PushState } from '../../../platform/pwa/push';
import { FARM_NOTICE } from '../engine';

const TOPIC = 'roca';

export function FarmNotice({ onError }: { onError: (text: string) => void }) {
  const { api } = useAccount();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    pushState(api, TOPIC).then((s) => alive && setState(s), () => alive && setState('unsupported'));
    return () => {
      alive = false;
    };
  }, [api]);
  if (state === null || state === 'unsupported') return null;
  async function toggle() {
    play('tap');
    setBusy(true);
    try {
      setState(state === 'on' ? await disablePush(api, TOPIC) : await enablePush(api, TOPIC));
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  const on = state === 'on';
  return (
    <div className="farm-notice">
      <div>
        <b>Aviso no celular</b>
        <p>
          {state === 'denied'
            ? 'Os avisos deste site estão bloqueados no navegador. Libere nas configurações do site para ligar.'
            : `Quando a colheita amadurecer, os bichos encherem ou a farinha ficar pronta. No máximo um aviso a cada ${FARM_NOTICE.gapMs / 3_600_000} horas.`}
        </p>
      </div>
      {state !== 'denied' && (
        <button type="button" role="switch" aria-checked={on} className={on ? 'on' : ''} disabled={busy} onClick={() => void toggle()}>
          {on ? 'Ligado' : 'Ligar'}
        </button>
      )}
    </div>
  );
}
