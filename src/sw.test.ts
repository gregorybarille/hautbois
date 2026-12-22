import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";

test("service worker: a full cache does not lose the page", async () => {
  const handlers: Record<string, (event: unknown) => void> = {};
  const page = new Response("page");
  const caches = {
    match: async () => undefined,
    open: async () => ({ put: () => Promise.reject(new Error("QuotaExceededError")) }),
  };
  new Function("self", "caches", "fetch", "location", readFileSync("public/sw.js", "utf8"))(
    { addEventListener: (name: string, fn: () => void) => (handlers[name] = fn) },
    caches,
    vi.fn(async () => page),
    { origin: "https://example.org" },
  );
  for (const path of ["/", "/assets/a.js"]) {
    let answer: Promise<Response> | undefined;
    handlers.fetch({
      request: { method: "GET", url: `https://example.org${path}` },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    expect((await answer)?.ok).toBe(true);
  }
});
