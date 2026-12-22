// AoT-PNASF Service Worker
// GitHub Pages için önbellekleme sistemi

// Sürüm, production derlemesinde vite.config.mts tarafından commit'e
// damgalanır (aot-pnasf-<commit>); buradaki 'v5' yalnızca geliştirme
// sunucusu ve damgalanamayan yedek değerdir.
const CACHE_NAME = 'aot-pnasf-v5';
const CACHE_VERSION = 'v5';

// Önbelleğe alınacak kaynaklar (derlenmiş betikler hash'li olduğu için
// çalışma zamanında, istek sırasında önbelleğe alınır).
// YOLLAR GÖRERELİDİR: site GitHub Pages'de /AoT-PNASF/ alt dizininde
// yayınlandığı için kök mutlak yollar ('/index.html') 404 veriyordu.
const STATIC_CACHE = [
  './',
  './index.html',
  './styles.css',
  './styles/main.css',
  './styles/maps.css',
  './styles/guides.css',
  './styles/tools.css',
  './data/items-data.js',
  './data/world-data.js',
  './locales/tr-official-manifest.json',
  './locales/tr.json',
  './locales/ui-i18n.json'
];

// API kaynakları için önbellekleme stratejisi
const API_HOSTS = new Set([
  'render.albiononline.com',
  'europe.albion-online-data.com',
  'west.albion-online-data.com',
  'east.albion-online-data.com'
]);

// Service Worker kurulumu
self.addEventListener('install', (event) => {
  console.log('[SW] Service Worker kuruluyor...');
  
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Statik kaynaklar önbelleğe alınıyor...');
      return cache.addAll(STATIC_CACHE.map(url => new Request(url, {cache: 'reload'})));
    }).catch((error) => {
      console.error('[SW] Önbellekleme hatası:', error);
    })
  );
  
  self.skipWaiting();
});

// Service Worker aktivasyonu
self.addEventListener('activate', (event) => {
  console.log('[SW] Service Worker aktif ediliyor...');
  
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[SW] Eski önbellek temizleniyor:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  
  self.clients.claim();
});

// Dinamik bot verileri: her zaman ağ öncelikli (eski önbellek bayat feed göstermesin).
const DYNAMIC_DATA_RE = /\/data\/(feed|pvp-feed|opportunities|search-index|sync-info|builds-library|meta-craft)\.json$|\/data\/archive\/.*\.json$/;

// Fetch isteklerini yönet
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  
  // API istekleri için Network-First stratejisi
  // (alan adı tam eşleşmeli; sorgu dizesindeki benzer metinler eşleşmesin)
  if (API_HOSTS.has(url.hostname)) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // Yalnızca başarılı GET yanıtları önbelleğe alınır
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Network hatası ise önbellekten döndür; yoksa düzgün hata yanıtı ver
          return caches.match(event.request).then((cached) => cached || Response.error());
        })
    );
    return;
  }

  // Sadece aynı kök (same-origin) isteklerini önbellek kurallarına sok
  if (url.origin !== self.location.origin) {
    return;
  }
  
  // Sürüm bildirimi her zaman ağdan okunur: yeni dağıtım hemen görünsün
  // (js/update-check.ts bu dosyaya bakarak güncelleme önerir).
  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .catch(() => caches.match(event.request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // Bot tarafından güncellenen dinamik JSON verileri için Network-First
  if (DYNAMIC_DATA_RE.test(url.pathname)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // HTML sayfaları için Network-First: yeni dağıtımlar hemen görünsün,
  // ağ yoksa önbellekteki kopya kullanılsın
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // Statik kaynaklar için Cache-First stratejisi
  const staticMatch = STATIC_CACHE.some(path => {
    const normalized = path.replace(/^\.\//, '').replace(/^\//, '');
    return normalized && url.pathname.includes(normalized);
  });
  if (staticMatch || 
      url.pathname.endsWith('.js') || 
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.json')) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          // Önbellekte varsa döndür ve arka planda sessizce güncelle
          event.waitUntil(fetchAndCache(event.request).catch(() => {}));
          return cachedResponse;
        }
        
        // Önbellekte yoksa network'ten al ve önbelleğe kaydet
        return fetchAndCache(event.request);
      })
    );
    return;
  }
  
  // Diğer istekler için network'e yönlendir
  event.respondWith(fetch(event.request));
});

// Yardımcı fonksiyon: Fetch ve Cache
async function fetchAndCache(request) {
  try {
    const response = await fetch(request);
    if (response.ok && request.method === 'GET') {
      const responseClone = response.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, responseClone);
    }
    return response;
  } catch (error) {
    console.error('[SW] Fetch hatası:', error);
    throw error;
  }
}

// Mesaj dinleme (önbellek yönetimi için)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    console.log('[SW] Önbellek temizleniyor...');
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => caches.delete(cacheName))
      );
    }).then(() => {
      if (event.ports && event.ports[0]) event.ports[0].postMessage({status: 'cleared'});
    });
  }
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
