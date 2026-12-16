/**
 * Envio dos avisos pelo padrão Web Push. Sem as chaves VAPID, o aviso fica desligado
 * e o site nem oferece o botão.
 *
 * Variáveis: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT (endereço https do site ou mailto:).
 */
import { sendNotification } from 'web-push';
import type { PushSender } from '../src/platform/notify/notify';

export function createPush(env: NodeJS.ProcessEnv): { publicKey: string | null; send: PushSender } {
  const publicKey = env.VAPID_PUBLIC_KEY ?? '';
  const privateKey = env.VAPID_PRIVATE_KEY ?? '';
  const subject = env.VAPID_SUBJECT ?? '';
  if (!publicKey || !privateKey || !subject) return { publicKey: null, send: async () => 'failed' };
  return {
    publicKey,
    send: async (target, message, ttlSeconds) => {
      try {
        await sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(message),
          { TTL: ttlSeconds, urgency: 'high', timeout: 10_000, vapidDetails: { subject, publicKey, privateKey } },
        );
        return 'sent';
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404 e 410: o navegador cancelou a inscrição.
        if (status === 404 || status === 410) return 'gone';
        console.error('aviso não enviado', status ?? (err as Error).message);
        return 'failed';
      }
    },
  };
}
