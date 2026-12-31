/**
 * Service Worker para Rosco Pokémon
 * Permite juego offline completo, cacheo de recursos y actualizaciones
 */

const CACHE_NAME = 'rosco-pokemon-v3';
const STATIC_ASSETS = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './rosco.json',
    './manifest.json',
    './icon.svg',
    './icon-192.png',
    './icon-512.png',
    'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Outfit:wght@300;400;500;600;700&display=swap',
    'https://fonts.gstatic.com/s/pressstart2p/v15/e3t4euO8T-267oIAQAu6jDQyK3nVivM.woff2',
    'https://fonts.gstatic.com/s/outfit/v12/QGYsz_wNahGAdqQ43RhVcIgY.woff2'
];

const CACHE_STRATEGIES = {
    // Cache First: para assets estáticos que cambian poco
    static: 'cache-first',
    // Network First: para datos que pueden actualizarse (rosco.json)
    data: 'network-first',
    // Stale While Revalidate: para fuentes y recursos externos
    external: 'stale-while-revalidate'
};

// Instalación: cachear assets estáticos
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW] Cacheando assets estáticos');
                return cache.addAll(STATIC_ASSETS.map(url => new Request(url, { credentials: 'same-origin' })))
                    .catch(err => {
                        console.warn('[SW] Error cacheando algunos assets:', err);
                        // Continuar aunque fallen algunos
                        return Promise.allSettled(
                            STATIC_ASSETS.map(url => cache.add(new Request(url, { credentials: 'same-origin' })))
                        );
                    });
            })
            .then(() => self.skipWaiting())
    );
});

// Activación: limpiar caches antiguos
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => name !== CACHE_NAME)
                        .map((name) => {
                            console.log('[SW] Eliminando cache antiguo:', name);
                            return caches.delete(name);
                        })
                );
            })
            .then(() => self.clients.claim())
    );
});

// Interceptar peticiones
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Solo manejar GET
    if (request.method !== 'GET') return;

    // Ignorar peticiones a otros orígenes (excepto fonts.googleapis.com y fonts.gstatic.com)
    if (url.origin !== location.origin &&
        !url.hostname.includes('fonts.googleapis.com') &&
        !url.hostname.includes('fonts.gstatic.com')) {
        return;
    }

    // Determinar estrategia según el tipo de recurso
    let strategy = 'cache-first';

    if (url.pathname.endsWith('.json') || url.pathname.includes('rosco.json')) {
        strategy = 'network-first';
    } else if (url.hostname.includes('fonts.') || url.pathname.endsWith('.woff2')) {
        strategy = 'stale-while-revalidate';
    }

    event.respondWith(handleRequest(request, strategy));
});

// Manejo de peticiones según estrategia
async function handleRequest(request, strategy) {
    const cache = await caches.open(CACHE_NAME);

    switch (strategy) {
        case 'cache-first':
            return cacheFirst(request, cache);
        case 'network-first':
            return networkFirst(request, cache);
        case 'stale-while-revalidate':
            return staleWhileRevalidate(request, cache);
        default:
            return networkFirst(request, cache);
    }
}

// Cache First: servir de cache, fallback a red
async function cacheFirst(request, cache) {
    const cached = await cache.match(request);
    if (cached) {
        return cached;
    }

    try {
        const response = await fetch(request);
        if (response.ok) {
            cache.put(request, response.clone());
        }
        return response;
    } catch (err) {
        // Fallback offline
        return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
    }
}

// Network First: intentar red, fallback a cache
async function networkFirst(request, cache) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            cache.put(request, response.clone());
        }
        return response;
    } catch (err) {
        const cached = await cache.match(request);
        if (cached) {
            return cached;
        }
        // Para JSON, devolver array vacío en lugar de error
        if (request.url.includes('.json')) {
            return new Response(JSON.stringify({ roscos: [] }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }
        return new Response('Offline', { status: 503 });
    }
}

// Stale While Revalidate: servir cache inmediato, actualizar en background
async function staleWhileRevalidate(request, cache) {
    const cached = await cache.match(request);

    const fetchPromise = fetch(request).then((response) => {
        if (response.ok) {
            cache.put(request, response.clone());
        }
        return response;
    }).catch(() => cached);

    return cached || fetchPromise;
}

// Manejar mensajes del cliente
self.addEventListener('message', (event) => {
    if (event.data === 'skipWaiting') {
        self.skipWaiting();
    }

    if (event.data === 'getVersion') {
        event.ports[0].postMessage({ version: CACHE_NAME });
    }

    if (event.data === 'clearCache') {
        caches.delete(CACHE_NAME).then(() => {
            event.ports[0].postMessage({ success: true });
        });
    }
});

// Background Sync para cuando vuelva la conexión
self.addEventListener('sync', (event) => {
    if (event.tag === 'sync-stats') {
        event.waitUntil(syncStats());
    }
});

async function syncStats() {
    // Aquí se podrían sincronizar stats guardadas localmente cuando vuelva la conexión
    console.log('[SW] Background sync de stats');
}

// Push notifications (opcional, para recordatorio diario)
self.addEventListener('push', (event) => {
    if (!event.data) return;

    const data = event.data.json();
    const options = {
        body: data.body || '¡Tu Rosco Diario te espera!',
        icon: './icon-192.png',
        badge: './icon-72.png',
        vibrate: [200, 100, 200],
        data: data.url || './',
        actions: [
            { action: 'play', title: 'Jugar ahora' },
            { action: 'dismiss', title: 'Después' }
        ]
    };

    event.waitUntil(
        self.registration.showNotification(data.title || 'Rosco Pokémon', options)
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    if (event.action === 'play') {
        event.waitUntil(
            clients.openWindow('./index.html?mode=daily')
        );
    }
});