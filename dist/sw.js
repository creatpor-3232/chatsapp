self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { title: 'ChatZooo', body: event.data ? event.data.text() : 'New message' }; }

  const isCall = data.type === 'call';
  const title = data.title || 'ChatZooo';
  const body = data.body || data.message || (isCall ? 'Incoming call' : 'New message');
  const url = data.url || '/';

  const options = {
    body,
    icon: data.icon || '/logo192.png',
    badge: '/logo192.png',
    image: data.image || undefined,
    tag: data.tag || (isCall ? 'chatzooo-call' : 'chatzooo-' + title),
    renotify: true,
    timestamp: Date.now(),
    silent: false,
    vibrate: isCall
      ? [600, 200, 600, 200, 600, 200, 600, 200, 600]
      : [200, 100, 200],
    requireInteraction: isCall,
    actions: isCall
      ? [
          { action: 'answer', title: 'Answer' },
          { action: 'decline', title: 'Decline' },
        ]
      : [],
    data: { url, type: data.type || 'message' },
  };

  event.waitUntil(
    self.registration.showNotification(title, options).catch(() =>
      self.registration.showNotification(title, { body, data: { url } })
    )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'decline') return;

  const base = event.notification.data?.url || '/';
  const chat = new URL(base, self.location.origin).searchParams.get('chat');
  const isAnswer = event.action === 'answer';

  // App band hai to is URL se khulegi, chat aur call dono is mein hain
  let urlToOpen = base;
  if (isAnswer) urlToOpen += (urlToOpen.includes('?') ? '&' : '?') + 'call=answer';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const client = list.find(c => c.url.includes(self.location.origin) && 'focus' in c);
      if (client) {
        // Reload nahi, seedha wahi chat / call attend
        if (chat) client.postMessage({ type: 'OPEN_CHAT', chat });
        if (isAnswer) client.postMessage({ type: 'CALL_ACTION', action: 'answer' });
        return client.focus();
      }
      return clients.openWindow(urlToOpen);
    })
  );
});
// Voice cache: pehli dafa download, phir 24 ghante cache se foran play
// Voice cache: pehli dafa network se, phir 24 ghante cache se foran play
const VOICE_CACHE = 'chatzooo-voice-v1';
const VOICE_TTL = 24 * 60 * 60 * 1000;

const isVoiceRequest = (request) => {
  if (request.method !== 'GET') return false;
  if (request.destination === 'audio') return true;
  return /\.(mp3|m4a|webm|ogg|wav|aac)(\?|$)/i.test(request.url);
};

const cacheVoice = async (url) => {
  try {
    const cache = await caches.open(VOICE_CACHE);
    const res = await fetch(url);
    if (!res || (!res.ok && res.type !== 'opaque')) return;
    const headers = new Headers(res.headers);
    headers.set('sw-cached-at', String(Date.now()));
    const body = await res.blob();
    await cache.put(url, new Response(body, {
      status: res.status === 0 ? 200 : res.status,
      headers,
    }));
  } catch {}
};

self.addEventListener('fetch', (event) => {
  if (!isVoiceRequest(event.request)) return;
  event.respondWith((async () => {
    const cache = await caches.open(VOICE_CACHE);
    const cached = await cache.match(event.request.url);
    if (cached) {
      const at = Number(cached.headers.get('sw-cached-at') || 0);
      if (Date.now() - at < VOICE_TTL) {
        const range = event.request.headers.get('range');
        if (!range) return cached;
        // Browser tukra mang raha hai, wahi tukra do
        const buf = await cached.arrayBuffer();
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        const start = m && m[1] ? parseInt(m[1]) : 0;
        const end = m && m[2] ? Math.min(parseInt(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
        return new Response(buf.slice(start, end + 1), {
          status: 206,
          headers: {
            'Content-Type': cached.headers.get('content-type') || 'audio/mpeg',
            'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
            'Content-Length': String(end - start + 1),
            'Accept-Ranges': 'bytes',
          },
        });
      }
      await cache.delete(event.request.url);
    }
    // Cache mein nahi hai: browser ko seedha network se chalne do,
    // peeche chup chaap cache bhar do taake agli dafa foran chale
    event.waitUntil(cacheVoice(event.request.url));
    return fetch(event.request);
  })());
});