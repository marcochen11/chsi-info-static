importScripts("./pwa-assets.js");

const scope = new URL(self.registration.scope);
const prefix = `tide-pwa:${scope.href}:`;
const staticCache = `${prefix}static-${PWA_BUILD}`;
const imageCache = `${prefix}images-${PWA_BUILD}`;
const url = path => new URL(path, scope).href;
const files = new Set(PWA_ASSETS.map(url));
const entry = url("index.html");
const localImages = url("images/");
const imageLimit = 80;
let imageWrites = Promise.resolve();

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(staticCache);
        await cache.addAll([...files].map(href => new Request(href, {cache: "reload"})));
        // Earlier releases could remain in "waiting" for as long as a Tide tab was open.
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter(name =>
            name.startsWith(prefix) && name !== staticCache && name !== imageCache
        ).map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET" || request.headers.has("Range")) return;

    const target = new URL(request.url);
    if (target.origin !== scope.origin || !target.pathname.startsWith(scope.pathname)) return;

    const canonical = target.origin + target.pathname;
    if (canonical === scope.href || files.has(canonical)) {
        event.respondWith((async () => {
            const cache = await caches.open(staticCache);
            return await cache.match(canonical === scope.href ? entry : canonical) ?? fetch(request);
        })());
        return;
    }

    if (request.destination !== "image" || !canonical.startsWith(localImages)) return;

    const network = loadImage(request, canonical);
    event.respondWith(network.then(result => result.response));
    event.waitUntil(network.then(result => result.saved).catch(() => {}));
});

async function loadImage(request, canonical) {
    const cache = await caches.open(imageCache);
    const cached = await cache.match(canonical);
    if (cached) return {response: cached};

    const response = await fetch(request);
    const type = response.headers.get("Content-Type") ?? "";
    if (!response.ok || response.redirected || !type.startsWith("image/")) return {response};

    const copy = response.clone();
    imageWrites = imageWrites.catch(() => {}).then(async () => {
        await cache.put(canonical, copy);
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - imageLimit)).map(key => cache.delete(key)));
    });
    return {response, saved: imageWrites};
}
