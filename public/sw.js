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

// A page can be newer than the files stored so far: it needs its own.
const storeFilesOf = async (page, cache) => {
  const html = await page.text();
  const files = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]*)"/g)].map((m) => m[1]);
  const stored = await Promise.all(files.map((file) => cache.match(file)));
  await cache.addAll(files.filter((_, i) => !stored[i]));
};

const fetchAndStore = async (request) => {
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    try {
      const cache = await caches.open(CACHE);
      if (response.headers.get("content-type")?.includes("text/html"))
        await storeFilesOf(response.clone(), cache);
      await cache.put(request, copy);
    } catch {
      // Storage is full or a file is missing: it still loads, only not offline.
    }
  }
  return response;
};

// The page is not stored here, not to delay it: once open, the app asks for it
// again (src/offline.ts).
const PATIENCE_MS = 3000;
const openPage = async (request) => {
  const network = fetch(request);
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  const response = await Promise.race([network, late]).catch(() => undefined);
  return (
    response ||
    (await caches.match(request, { ignoreSearch: true })) ||
    (await caches.match("./")) || // the only page there is
    network
  );
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin)
    return;
  if (request.mode === "navigate") {
    event.respondWith(openPage(request));
    return;
  }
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
