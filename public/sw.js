/*
 * Serviço em segundo plano do Pé de Mesa (aplicativo instalado): guarda o site para abrir rápido e sem
 * depender da rede, e mostra o aviso de "tem gente procurando mesa" (E28).
 * Nunca guarda /api nem a conexão da mesa: saldo e partida vêm sempre do servidor.
 */
const CACHE = 'pedemesa-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/saude') return;

  // A página: rede primeiro (versão nova assim que publicada); sem rede, a última guardada.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put('/', fresh.clone());
        return fresh;
      } catch {
        return (await cache.match('/')) ?? Response.error();
      }
    })());
    return;
  }

  // Arquivos com nome único por versão (código, fontes) e imagens: o guardado vale para sempre.
  if (url.pathname.startsWith('/assets/') || /\.(png|svg|woff2?|webmanifest)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      const fresh = await fetch(request);
      if (fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    })());
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // aviso sem corpo legível: mostra o texto padrão
  }
  event.waitUntil(self.registration.showNotification(data.title || 'Pé de Mesa', {
    body: data.body || 'Tem gente procurando mesa.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || 'pedemesa',
    renotify: true,
    data: { url: data.url || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  // Só abre endereço do próprio jogo.
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of open) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target.href).catch(() => undefined);
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
