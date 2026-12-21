self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data;
  try { data = event.data.json(); }
  catch { data = { title: 'ChatZooo', body: event.data.text() }; }

  event.waitUntil(
    self.registration.showNotification(data.title || 'ChatZooo', {
      body: data.body || 'New message',
      icon: data.icon || '/logo.png',
      image: data.image || undefined,
      badge: '/badge.png',
      vibrate: data.vibrate || [200, 100, 200],
      tag: data.tag || 'chatzooo',
      renotify: true,
      requireInteraction: !!data.requireInteraction,
      silent: false,
      actions: data.type === 'call'
  ? [{ action: 'answer', title: 'Answer' }, { action: 'decline', title: 'Decline' }]
  : [],
data: { url: data.url || '/' },
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const urlToOpen = event.action
    ? `/?call=${event.action}`
    : (event.notification.data?.url || '/');
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(urlToOpen);
          return client.focus();
        }
      }
      return clients.openWindow(urlToOpen);
    })
  );
});