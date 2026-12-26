/* Quyuan December — Safe, Storage-Friendly Service Worker */
const CACHE_PREFIX = 'quyuan-shell-';
const CACHE_NAME = 'quyuan-shell-v1';
const MAX_CACHE_BYTES = 1536 * 1024; // 1.5 MiB hard ceiling (strictly < 2 MiB)

const PRECACHE_PATHS = [
  './',
  './manifest.webmanifest',
  './mark.svg',
  './studio.css',
  './places.js',
  './campus/map.html',
  './campus/campus.svg',
];

// Never cache heavy 3D geometry, media streams, archives, HDRs, or large 3D engine bundles.
const SKIP_EXT_RE = /\.(?:bin|glb|gltf|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|zip|tar|gz|7z|hdr|exr|ktx2|wasm)$/i;
const SKIP_BUNDLE_RE = /(?:^|\/)(?:walk|snow-game)-[a-z0-9_-]+\.js$/i;
const STATIC_SHELL_RE = /\.(?:css|svg|js|mjs|webp|png|woff2|json|webmanifest)$/i;

function isCacheableResponse(response) {
  if (!response || !response.ok || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  const cc = response.headers.get('cache-control') || '';
  if (/\bno-store\b/i.test(cc)) return false;
  const lenHeader = response.headers.get('content-length');
  if (lenHeader !== null) {
    const len = Number(lenHeader);
    if (!Number.isFinite(len) || len > MAX_CACHE_BYTES) return false;
  }
  return true;
}

async function safeCachePut(cache, request, response) {
  if (!isCacheableResponse(response)) return;
  try {
    const clone = response.clone();
    // Guard against chunked/compressed responses lacking Content-Length.
    if (response.headers.get('content-length') === null) {
      const buf = await clone.clone().arrayBuffer();
      if (buf.byteLength > MAX_CACHE_BYTES) return;
    }
    await cache.put(request, clone);
  } catch {
    // Ignore QuotaExceededError or transient cache write errors.
  }
}

function isNavigationOrHtml(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/html')) return true;
  return url.pathname.endsWith('/') || /\.html?$/i.test(url.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const base = self.registration.scope;
      await Promise.allSettled(
        PRECACHE_PATHS.map(async (rel) => {
          const url = new URL(rel, base).href;
          const res = await fetch(url, { cache: 'no-cache' });
          await safeCachePut(cache, new Request(url), res);
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only intercept GET same-origin HTTP(S) non-Range requests.
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  // Bypass Service Worker completely for large 3D/media binaries and engine bundles.
  if (SKIP_EXT_RE.test(url.pathname) || SKIP_BUNDLE_RE.test(url.pathname)) {
    return;
  }

  // Strategy 1: HTML / Navigation -> Network-First with cache fallback.
  if (isNavigationOrHtml(request, url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const netRes = await fetch(request);
        if (isCacheableResponse(netRes)) {
          event.waitUntil(safeCachePut(cache, request, netRes.clone()));
        }
        return netRes;
      } catch {
        const exact = await cache.match(request);
        if (exact) return exact;
        const loose = await cache.match(request, { ignoreSearch: true });
        if (loose) return loose;
        const home = await cache.match(new URL('./', self.registration.scope).href);
        if (home) return home;
        return new Response(
          '<!doctype html><meta charset="utf-8"><title>离线模式 · 曲园十二月</title>' +
          '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#11272e;color:#f8f3e8;font:16px/1.6 sans-serif;text-align:center;padding:24px">' +
          '<div><h1 style="margin:0 0 8px;font-size:22px;color:#ffda91">曲园十二月 · 当前处于离线状态</h1>' +
          '<p style="margin:0;opacity:.85">请检查网络连接后刷新，3D 校园场景需要联网加载。</p></div></body>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  // Strategy 2: Small static shell assets -> Stale-While-Revalidate.
  if (STATIC_SHELL_RE.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then(async (netRes) => {
          if (isCacheableResponse(netRes)) {
            await safeCachePut(cache, request, netRes.clone());
          }
          return netRes;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const fresh = await networkPromise;
      if (fresh) return fresh;
      return new Response('', { status: 504, statusText: 'Gateway Timeout' });
    })());
  }
});
