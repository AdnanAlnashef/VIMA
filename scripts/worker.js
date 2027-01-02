// The build supplies the version and the complete local file inventory.
const base = self.registration.scope;
const prefix = "vima:" + base + ":";
const name = prefix + version;
const files = new Map(inventory.map(([file, integrity]) => [new URL(file, base).href, integrity]));

async function download(cache) {
  // addAll is atomic. An interrupted update must not replace the working copy.
  await cache.addAll(Array.from(files, ([url, integrity]) =>
    new Request(url, { integrity, cache: "reload", redirect: "error" })));
}

self.addEventListener("message", event => {
  if (event.data !== "verify" || !event.ports.length) return;
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    const saved = new Set((await cache.keys()).map(request => request.url));
    if (Array.from(files.keys()).some(url => !saved.has(url))) await download(cache);
  })().then(() => event.ports[0].postMessage(true), () => event.ports[0].postMessage(false)));
});

self.addEventListener("install", event => {
  event.waitUntil(caches.open(name).then(download));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") url.search = "";
  const key = url.href === base ? new URL("index.html", base).href : url.href;
  if (!files.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    return await cache.match(key) || fetch(request);
  })());
});
