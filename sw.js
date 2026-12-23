// The game is self-contained. Only handle top-level visits to its two URLs.
const root = self.registration.scope;
const game = new URL("index.html", root).href;
const cacheName = "nova-rush-scontro-finale-v1";

// Reuse the browser's first visit if available. Never fetch the game a second
// time just to install the worker, or reload a game already in progress.
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    for (const url of [game, root]) {
      const response = await fetch(url, {mode: "same-origin", cache: "only-if-cached"}).catch(() => null);
      if (isGame(response)) {
        const cache = await caches.open(cacheName);
        await cache.put(game, response);
        return;
      }
    }
  })().catch(() => {}));
});

function isGame(response) {
  return response && response.status === 200 && !response.redirected &&
    response.headers.get("content-type")?.toLowerCase().startsWith("text/html");
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  url.hash = "";
  if (url.href !== root && url.href !== game) return;

  // Return the online version immediately. Cache writes are independent of
  // rendering and storage failures must never block the game.
  const network = fetch(request);
  event.waitUntil(network.then(response => {
    if (!isGame(response)) return;
    const copy = response.clone();
    return caches.open(cacheName).then(cache => cache.put(game, copy));
  }).catch(() => {}));
  event.respondWith(network.catch(async error => {
    const cache = await caches.open(cacheName);
    const saved = await cache.match(game);
    if (saved) return saved;
    throw error;
  }));
});
