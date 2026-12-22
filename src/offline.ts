// Installs the service worker, and stores what this first visit already loaded:
// the worker only sees the requests made after it.
export async function enableOffline() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    // Ask the browser not to clear the saved progress when space runs low.
    // Not awaited: some browsers ask the user first.
    void navigator.storage?.persist?.();
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, {
          once: true,
        }),
      );
    await document.fonts.ready; // text can ask for its font after the load event
    const loaded = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => url.startsWith(window.location.origin));
    const urls = [
      new URL(import.meta.env.BASE_URL, window.location.origin).href,
      ...loaded,
    ];
    // Asked again through the worker, which stores them.
    await Promise.all([...new Set(urls)].map((url) => fetch(url)));
  } catch {
    // Offline use is a bonus: the app works without it.
  }
}
