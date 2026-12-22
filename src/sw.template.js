// Works offline after the first visit. FILES and VERSION are filled in at build time (vite.config.ts).
const CACHE = 'loanclarity-__VERSION__'
const FILES = __FILES__
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate' && url.pathname === '/') {
    // Newest page first, but fall back to the saved one if the network fails or takes over 3 seconds.
    const saved = () => caches.match('/')
    const slow = new Promise(done => setTimeout(done, 3000)).then(saved)
    const net = fetch(e.request).then(r => r.ok ? r : saved().then(s => s || r))
    e.respondWith(Promise.race([net, slow.then(s => s || net)]).catch(() => saved().then(s => s || Response.error())))
  } else if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)))
  }
})
