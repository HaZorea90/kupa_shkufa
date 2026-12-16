/* Service worker for Kupa Shkufa: keeps the site usable without a connection.
 *
 * - Pages and the prices file: network first, so prices are as fresh as possible;
 *   the saved copy is used only when the network fails.
 * - Everything else from this site (scripts, styles, fonts, the barcode reader):
 *   saved copy first, refreshed in the background.
 */
const CACHE = "kupa-shkufa-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
    if (saved) return saved;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => saved);
  return saved || refresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const fresh = request.mode === "navigate" || url.pathname.endsWith("/data/prices.json");
  event.respondWith(fresh ? networkFirst(request) : cacheFirst(request));
});
