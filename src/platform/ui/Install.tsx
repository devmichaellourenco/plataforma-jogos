import { useState, useSyncExternalStore } from 'react';
import { askInstall, installState, subscribeInstall } from '../pwa/install';
import { InstallIcon } from './Pieces';
import { play } from './sound';

/**
 * Botão do topo para pôr o jogo na tela inicial. Some quando já está instalado ou quando o
 * navegador não oferece instalação. No iPhone abre o passo a passo (lá não existe convite).
 */
export function InstallButton() {
  const state = useSyncExternalStore(subscribeInstall, installState);
  const [help, setHelp] = useState(false);
  if (state === 'unavailable' || state === 'installed') return null;
  return (
    <>
      <button type="button" className="icon-btn" data-testid="install" aria-label="Instalar o jogo" title="Instalar o jogo"
        onClick={() => { play('tap'); if (state === 'ready') void askInstall(); else setHelp(true); }}>
        <InstallIcon />
      </button>
      {help && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(e) => e.target === e.currentTarget && setHelp(false)}>
          <div className="modal install-modal">
            <h2 id="install-title">Instalar no iPhone</h2>
            <ol>
              <li>Abra o jogo no <b>Safari</b>.</li>
              <li>Toque em <b>Compartilhar</b>, o quadrado com a seta para cima.</li>
              <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
            </ol>
            <p className="profile-hint">O jogo ganha ícone, abre em tela cheia e pode avisar quando houver gente procurando mesa.</p>
            <button type="button" className="link" onClick={() => setHelp(false)}>Fechar</button>
          </div>
        </div>
      )}
    </>
  );
}
