/**
 * Avisos no aparelho: liga e desliga a inscrição deste navegador e mostra o aviso de
 * "sua mesa começou" quando a aba está escondida. Tudo depende do serviço em segundo plano (`sw.js`).
 */
import type { AccountApi } from '../accounts/client';

/** 'unsupported': este navegador (ou este servidor) não tem aviso; o botão nem aparece. */
export type PushState = 'unsupported' | 'off' | 'on' | 'denied';

function supported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** `topic`: o tipo de aviso ('fila' é o das mesas); cada tela liga e desliga só o seu. */
export async function pushState(api: AccountApi, topic = 'fila'): Promise<PushState> {
  if (!supported()) return 'unsupported';
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration || !(await api.pushKey())) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return 'off';
  return (await api.pushStatus(subscription.endpoint, topic)) ? 'on' : 'off';
}

/** Pede a permissão (precisa vir de um toque) e inscreve este aparelho. */
export async function enablePush(api: AccountApi, topic = 'fila'): Promise<PushState> {
  if (!supported()) return 'unsupported';
  const key = await api.pushKey();
  const registration = await navigator.serviceWorker.getRegistration();
  if (!key || !registration) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const subscription = (await registration.pushManager.getSubscription())
    ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return 'off';
  await api.pushOn({ endpoint, p256dh: keys.p256dh, auth: keys.auth }, topic);
  return 'on';
}

/** Desliga um tipo; a inscrição do navegador só é cancelada quando nenhum tipo fica ligado. */
export async function disablePush(api: AccountApi, topic = 'fila'): Promise<PushState> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    const left = await api.pushOff(subscription.endpoint, topic).catch(() => 0);
    if (left === 0) await subscription.unsubscribe().catch(() => undefined);
  }
  return 'off';
}

/** A mesa começou e a pessoa está em outra aba: chama de volta, se os avisos estiverem permitidos. */
export async function notifyHidden(title: string, body: string): Promise<void> {
  if (!document.hidden || !supported() || Notification.permission !== 'granted') return;
  const registration = await navigator.serviceWorker.getRegistration();
  await registration?.showNotification(title, { body, icon: '/icon-192.png', tag: 'mesa' }).catch(() => undefined);
}
