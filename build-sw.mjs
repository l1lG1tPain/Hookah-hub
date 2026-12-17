// Генерирует dist/sw.js: офлайн-оболочка приложения + кэш картинок.
// Данные каталога идут напрямую в Supabase и здесь не кэшируются (всегда свежие).
// 1.1: страница (HTML) — network-first: новая версия видна сразу, без ожидания обновления SW.
// JS/CSS у Vite с хешем в имени — их precache не устаревает. index.html в precache остаётся офлайн-запасом.
// Push-обработчики — в public/push-sw.js (importScripts), их не трогаем.
import { generateSW } from 'workbox-build';

await generateSW({
    globDirectory: 'dist',
    globPatterns: ['**/*.{html,js,css,woff2,png,webp,svg,webmanifest}'],
    globIgnores: ['**/*-{vietnamese,greek,latin-ext}-*.woff2', 'sw.js', 'workbox-*.js', 'push-sw.js',
        // крупные рендеры нужны не всем: их подхватит hh-images-other при первом показе
        'looks/hero.webp', 'looks/party.webp', 'icons/icon-*.png', 'icons/maskable-*.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/hub-*512.png', 'looks/coals.webp'],
    swDest: 'dist/sw.js',
    importScripts: ['/push-sw.js'],
    clientsClaim: true,
    skipWaiting: true,
    cleanupOutdatedCaches: true,
    // '/' не отдаём из precache (иначе cache-first) — навигации идут в NetworkFirst ниже
    directoryIndex: '__no-index__',
    runtimeCaching: [
        {
            // те же исключения, что были у navigateFallbackDenylist: share-превью, политики, функции
            urlPattern: ({ request, url }) => request.mode === 'navigate'
                && !/^\/(m|t|p|api|\.netlify)\/|^\/(privacy|terms)\.html/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
                cacheName: 'hh-pages',
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 10 },
                precacheFallback: { fallbackURL: '/index.html' },
            },
        },
        {
            urlPattern: ({ url, request }) => request.destination === 'image' && url.pathname.includes('/storage/v1/object/public/'),
            handler: 'CacheFirst',
            options: { cacheName: 'hh-images', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 } },
        },
        {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'hh-images-other', expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 } },
        },
    ],
});
