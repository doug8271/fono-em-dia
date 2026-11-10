/* Service worker — deixa o app abrir sem internet.
   Estratégia: rede primeiro (sempre a versão mais nova), cache como reserva. */
const CACHE = 'fono-em-dia-v2';
const CORE = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/main.js', 'js/store.js', 'js/domain.js', 'js/ui.js', 'js/dialogs.js', 'js/whatsapp.js', 'js/auto.js',
  'js/views/hoje.js', 'js/views/agenda.js', 'js/views/pacientes.js', 'js/views/paciente.js',
  'js/views/financeiro.js', 'js/views/plano.js', 'js/views/ajustes.js',
  'data/area-1-fala.js', 'data/area-2-escrita.js', 'data/area-3-mecanica.js', 'data/area-4-sindromes.js', 'data/objetivos.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // dados do Firebase/Google nunca passam pelo cache
  if (/googleapis\.com$|firebaseio\.com$|firebaseapp\.com$/.test(url.hostname) && !url.hostname.startsWith('fonts.')) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok && (url.origin === location.origin || /gstatic\.com$|fonts\.googleapis\.com$/.test(url.hostname))) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
