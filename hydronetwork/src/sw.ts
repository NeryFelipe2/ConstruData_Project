// ============================================================================
// Service Worker — PWA caching for ConstruData HydroNetwork
// Caches: app shell, OSM tiles, API responses, static assets
// ============================================================================

/// <reference lib="webworker" />

import { precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate, NetworkFirst } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

declare let self: ServiceWorkerGlobalScope;

// Precache app shell (injected by vite-plugin-pwa at build time)
precacheAndRoute(self.__WB_MANIFEST);

// ── Cache OpenStreetMap tiles ──
registerRoute(
  ({ url }) =>
    url.hostname.includes('tile.openstreetmap.org') ||
    url.hostname.includes('opentopomap.org') ||
    url.hostname.includes('arcgisonline.com'),
  new CacheFirst({
    cacheName: 'map-tiles',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 5000,       // ~500 MB of tiles
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
    ],
  }),
);

// ── Cache API responses ──
registerRoute(
  ({ url }) =>
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('construdata-api.onrender.com'),
  new NetworkFirst({
    cacheName: 'api-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
      }),
    ],
    networkTimeoutSeconds: 5,
  }),
);

// ── Cache static assets (fonts, images, etc.) ──
registerRoute(
  ({ request }) =>
    request.destination === 'image' ||
    request.destination === 'font' ||
    request.destination === 'style',
  new StaleWhileRevalidate({
    cacheName: 'static-assets',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  }),
);

// ── Cache Leaflet CSS + marker images ──
registerRoute(
  ({ url }) => url.hostname.includes('unpkg.com') && url.pathname.includes('leaflet'),
  new CacheFirst({
    cacheName: 'leaflet-assets',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 90 * 24 * 60 * 60, // 90 days
      }),
    ],
  }),
);

// ── Background sync for medicoes (measurements) ──
const SYNC_QUEUE_KEY = 'construdata-sync-queue';

self.addEventListener('sync', (event: any) => {
  if (event.tag === 'sync-medicoes') {
    event.waitUntil(syncMedicoesQueue());
  }
});

async function syncMedicoesQueue(): Promise<void> {
  try {
    const cache = await caches.open('sync-data');
    const queueResponse = await cache.match(SYNC_QUEUE_KEY);
    if (!queueResponse) return;

    const queue = await queueResponse.json();
    if (!queue || queue.length === 0) return;

    const API = 'https://construdata-api.onrender.com';
    const response = await fetch(`${API}/api/rdo/medicoes/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicoes: queue }),
    });

    if (response.ok) {
      // Clear the queue after successful sync
      await cache.delete(SYNC_QUEUE_KEY);
      // Notify clients
      const clients = await self.clients.matchAll();
      clients.forEach(client => {
        client.postMessage({ type: 'sync-complete', count: queue.length });
      });
    }
  } catch {
    // Will retry on next sync event
  }
}

// ── Offline detection notification to clients ──
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
