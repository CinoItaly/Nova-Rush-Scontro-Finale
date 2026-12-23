// Only the game, its install page and that page's icon need offline handling.
const root = self.registration.scope;
const game = new URL("index.html", root).href;
const installPage = new URL("pwa.html", root).href;
const icon = new URL("icons/icon-192.png", root).href;
const cacheName = "nova-rush-scontro-finale-v1";

function canStore(key, response) {
  const type = key === icon ? "image/png" : "text/html";
  return response && response.status === 200 && !response.redirected &&
    response.headers.get("content-type")?.toLowerCase().startsWith(type);
}

// Reuse the browser's first visit. Never download the game a second time
// just to install the worker, or reload a game already in progress.
async function reuseCached(key, urls) {
  for (const url of urls) {
    const response = await fetch(url, {mode: "same-origin", cache: "only-if-cached"}).catch(() => null);
    if (!canStore(key, response)) continue;
    const cache = await caches.open(cacheName);
    await cache.put(key, response);
    return;
  }
}

self.addEventListener("install", event => {
  event.waitUntil(Promise.allSettled([
    reuseCached(game, [game, root]),
    reuseCached(installPage, [installPage]),
    reuseCached(icon, [icon])
  ]));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = "";
  const key = url.href === root ? game : url.href;
  if (key === icon) {
    if (request.destination !== "image") return;
  } else if (request.mode !== "navigate" || (key !== game && key !== installPage)) return;

  // Return the online version immediately. Cache writes are independent of
  // rendering and storage failures must never block the game.
  const network = fetch(request);
  event.waitUntil(network.then(response => {
    if (!canStore(key, response)) return;
    const copy = response.clone();
    return caches.open(cacheName).then(cache => cache.put(key, copy));
  }).catch(() => {}));
  event.respondWith(network.catch(async error => {
    const cache = await caches.open(cacheName);
    const saved = await cache.match(key);
    if (saved) return saved;
    throw error;
  }));
});
