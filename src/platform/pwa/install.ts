/**
 * Instalar como aplicativo: registra o serviço em segundo plano e guarda o convite de instalação
 * que o navegador oferece (Android e computador). No iPhone não há convite: a tela explica o caminho.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallState = 'unavailable' | 'ready' | 'ios' | 'installed';

let prompt: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

function standalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

function ios(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Liga tudo. Chamado uma vez, antes de desenhar o site. */
export function setupApp(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event as InstallPromptEvent;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    installed = true;
    changed();
  });
  // Só no site publicado: no desenvolvimento o serviço guardaria arquivos velhos.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
  }
}

export function installState(): InstallState {
  if (installed || standalone()) return 'installed';
  if (prompt) return 'ready';
  if (ios()) return 'ios';
  return 'unavailable';
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Mostra o convite do navegador. Devolve se a pessoa aceitou. */
export async function askInstall(): Promise<boolean> {
  if (!prompt) return false;
  const event = prompt;
  prompt = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  changed();
  return outcome === 'accepted';
}
