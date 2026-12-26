// Retire this app's offline worker. Leave all other applications and user storage alone.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const prefix = new URL(scope).pathname.endsWith('/ctrip/')
      ? 'ctrip-study-' : 'tide-pwa:' + scope + ':';
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(name => name.startsWith(prefix)).map(name => caches.delete(name)));
    } finally {
      await self.registration.unregister();
    }
  })());
});
