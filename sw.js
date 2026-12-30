// Offline cache: the app shell and puzzles. Bump VERSION when files change.
const VERSION = "kc-a11a339082";
// "reload": ask the server, not the browser's 10-minute cache. Without it, someone who visited just before
// an update keeps the old files until the next one.
const FILES = ["./", "index.html", "style.css", "core.js", "app.js", "puzzles.json", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
