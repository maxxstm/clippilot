/* Service Worker nur für Erinnerungen (D-070). Er speichert bewusst nichts zwischen, damit jede Version sofort ankommt. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Unlesbare Nachricht: trotzdem etwas anzeigen, sonst entzieht der Browser die Erlaubnis
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Max Media AI', {
      body: message.body || '',
      tag: message.tag,
      icon: 'icons/icon-192.png',
      data: { url: message.url || '' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Nur Seiten innerhalb der App öffnen
  const target = new URL((event.notification.data && event.notification.data.url) || '', self.registration.scope);
  const url = target.href.startsWith(self.registration.scope) ? target.href : self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate(url).catch(() => self.clients.openWindow(url));
    }),
  );
});
