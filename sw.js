// Rede primeiro, cópia guardada quando não há rede. Assim as atualizações do GitHub aparecem logo.
const C = 'pc-v2', F = ['./', 'estilo.css', 'tema.js', 'dados.js', 'leitura.js', 'excel.js', 'exemplo.js', 'versao.js', 'leitor.js', 'app.js', 'manifest.webmanifest', 'lib/fredoka.woff2', 'lib/nunito.woff2', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'lib/jsQR.js', 'icones/icone-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(F))); self.skipWaiting() });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pc-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.search) return; const guarda = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(C).then(x => x.put(e.request, c))) } return r };
  // bibliotecas, letras e ícones não mudam: saem logo da cópia guardada
  if (/\/(lib|icones)\//.test(u.pathname)) return e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(guarda)));
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(guarda).catch(() => caches.match(e.request).then(r => r || caches.match('./')))) });
// avisos enviados pelo programa da Google, mesmo com a app fechada
self.addEventListener('push', e => { let m = {}; try { m = e.data?.json() || {} } catch {} e.waitUntil(self.registration.showNotification(String(m.titulo || 'Chegou uma fatura'), { body: String(m.texto || 'Abram a app para ver.'), icon: 'icones/icone-192.png', badge: 'icones/icone-192.png', lang: 'pt-PT' })) });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); if (c) { try { await c.focus(); return c.postMessage({ ir: 'faturas' }) } catch {} } return clients.openWindow('./#faturas') })) });
