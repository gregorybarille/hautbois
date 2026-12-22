// Keeps the app usable offline. Pages come from the network first, so a new
// version shows at once; built files have a hash in their name, so a cached
// copy is never stale.
// shortcut: files of old versions stay cached (a few hundred kB each), clear
// them if that ever matters by renaming the cache.
const CACHE = "musicaa-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("musicaa-") && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const fetchAndStore = async (request) => {
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    try {
      const cache = await caches.open(CACHE);
      await cache.put(request, copy);
    } catch {
      // Storage is full: the page still loads, only not offline.
    }
  }
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin)
    return;
  const hashed = request.url.includes("/assets/");
  event.respondWith(
    hashed
      ? caches.match(request).then((cached) => cached || fetchAndStore(request))
      : fetchAndStore(request).catch(async () => {
          const cached = await caches.match(request);
          return cached || Response.error();
        }),
  );
});
