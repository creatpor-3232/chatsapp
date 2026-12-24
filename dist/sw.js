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