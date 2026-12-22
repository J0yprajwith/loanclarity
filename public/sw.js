// Works offline after the first visit. Pages are always fetched fresh when online;
// files in /assets have content hashes in their names, so they can be cached for good.
const CACHE = 'loanclarity-v2'
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.add('/')).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const keep = r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request.mode === 'navigate' ? '/' : e.request, copy))) } return r }
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(keep).catch(() => caches.match('/')))
  else if (url.pathname.startsWith('/assets/')) e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(keep)))
})
