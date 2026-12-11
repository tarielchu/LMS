// Emofa LMS service worker: app shell + offline reading of pages you have opened.
const V = "emofa-v1";
const SHELL = ["/offline.html", "/icon-192.png", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const url = new URL(r.url);
  if (url.origin !== location.origin) return;           // Supabase, YouTube etc. go straight to network
  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|woff2?)$/.test(url.pathname)) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => {
      const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); return res;
    })));
    return;
  }
  if (r.mode === "navigate") {
    // network first; keep a copy of lesson/course pages for offline reading
    e.respondWith(fetch(r).then((res) => {
      if (res.ok && /^\/(courses|plan|library|calendar|profile)/.test(url.pathname)) {
        const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy));
      }
      return res;
    }).catch(() => caches.match(r).then((hit) => hit || caches.match("/offline.html"))));
  }
});
