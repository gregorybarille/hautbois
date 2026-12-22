import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => void vi.useRealTimers());

const ORIGIN = "https://example.org";

// The worker with a cache holding `cached` (by path), and a way to ask it files.
function worker(
  fetch: (request: { url: string }) => Promise<Response>,
  cached: Record<string, string> = {},
  put?: () => Promise<void>,
) {
  const stored: Record<string, string> = { ...cached };
  const handlers: Record<string, (event: unknown) => void> = {};
  const caches = {
    match: async (request: { url: string } | string) => {
      const body = stored[typeof request === "string" ? request : request.url.replace(ORIGIN, "")];
      return body && new Response(body);
    },
    open: async () => ({
      match: async (path: string) => stored[path],
      addAll: async (paths: string[]) => {
        const files = await Promise.all(paths.map((path) => fetch({ url: ORIGIN + path })));
        if (files.some((file) => !file.ok)) throw new TypeError("not ok");
        for (const path of paths) stored[path] = "new";
      },
      put:
        put ??
        (async ({ url }: { url: string }) => {
          stored[url.replace(ORIGIN, "")] = "new";
        }),
    }),
  };
  new Function("self", "caches", "fetch", "location", readFileSync("public/sw.js", "utf8"))(
    { addEventListener: (name: string, fn: () => void) => (handlers[name] = fn) },
    caches,
    fetch,
    { origin: ORIGIN },
  );
  const ask = (path: string, mode = "no-cors") => {
    let answer: Promise<Response> | undefined;
    handlers.fetch({
      request: { method: "GET", url: ORIGIN + path, mode },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer!;
  };
  return { ask, stored };
}

test("service worker: a full cache does not lose the page", async () => {
  const { ask } = worker(
    async () => new Response("page"),
    {},
    () => Promise.reject(new Error("QuotaExceededError")),
  );
  expect((await ask("/", "navigate")).ok).toBe(true);
  expect((await ask("/icon.png")).ok).toBe(true);
  expect((await ask("/assets/a.js")).ok).toBe(true);
});

test("service worker: a new page is not stored before its files", async () => {
  const { ask, stored } = worker(async () => new Response("new"), { "/": "old" });
  expect(await (await ask("/", "navigate")).text()).toBe("new");
  expect(stored["/"]).toBe("old");
  await ask("/"); // asked by the page itself, once loaded
  expect(stored["/"]).toBe("new");
});

test("service worker: offline, or when the network never answers, the stored page opens", async () => {
  const offline = worker(() => Promise.reject(new Error("offline")), { "/": "old" });
  expect(await (await offline.ask("/", "navigate")).text()).toBe("old");

  vi.useFakeTimers();
  const hanging = worker(() => new Promise(() => {}), { "/": "old" });
  const page = hanging.ask("/", "navigate");
  await vi.advanceTimersByTimeAsync(5000);
  expect(await (await page).text()).toBe("old");
});

test("service worker: a slow first visit waits for the network", async () => {
  vi.useFakeTimers();
  const slow = worker(
    () => new Promise((done) => setTimeout(() => done(new Response("page")), 9000)),
  );
  const page = slow.ask("/", "navigate");
  await vi.advanceTimersByTimeAsync(9000);
  expect(await (await page).text()).toBe("page");
});

test("service worker: a page met in the background is stored only with its files", async () => {
  const page = '<script src="/assets/v2.js"></script><link href="/assets/a.css">';
  const html = () => new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
  let connected = false;
  const { ask, stored } = worker(
    async ({ url }) => {
      if (!url.includes("/assets/")) return html();
      if (!connected) throw new Error("cut");
      return new Response("file");
    },
    { "/": "old", "/assets/a.css": "kept" },
  );
  expect(await (await ask("/")).text()).toBe(page);
  expect(stored).toEqual({ "/": "old", "/assets/a.css": "kept" });
  connected = true;
  await ask("/");
  expect(stored).toEqual({ "/": "new", "/assets/v2.js": "new", "/assets/a.css": "kept" });
});

test("service worker: another address of the page opens offline too", async () => {
  const { ask } = worker(() => Promise.reject(new Error("offline")), { "./": "page" });
  expect(await (await ask("/index.html", "navigate")).text()).toBe("page");
});
