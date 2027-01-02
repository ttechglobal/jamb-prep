// JAMB Prep service worker. It shows reminders, keeps the app quick on a poor connection and opens it with none.
//
// What it keeps, and what it never does:
//  - Built files (/_next/static) and fonts and icons never change under the same address, so they come from the
//    device first. Opening the app on a weak network no longer waits for them.
//  - Notes (/api/read) are answered from the device at once and refreshed behind the scenes.
//  - The app's own screens are kept, to open with no internet. They hold no student's data. The network is
//    always tried first, so a new release shows as soon as there is a connection.
//  - Questions and answers are never kept here: lib/offline/bank.ts saves them, and checks them for changes.

const STATIC = "jp-static-v2";
const NOTES = "jp-notes-v1";
const PAGES = "jp-pages-v1";
// Question pictures, saved with the student's subjects by lib/offline/bank.ts.
const MEDIA = "jp-media-v1";
const KEEP = [STATIC, NOTES, PAGES, MEDIA];
const APP_PAGES = ["/practice", "/practice/subject", "/practice/timed", "/practice/mock", "/read", "/progress", "/leaderboard", "/settings", "/round", "/round/results", "/round/review", "/shorts", "/read/novel", "/read/literature"];
const NO_INTERNET = "/offline.html";
// With a copy in hand, a network that does not answer is not waited for longer than this.
const PATIENCE = 4000;
// A dev server rebuilds files under the same address, so it is left alone.
const DEV = ["localhost", "127.0.0.1"].includes(self.location.hostname);

// The novel's cover is kept from the first visit, so the Read page never waits for it.
const COVER = "/novel/wounds-to-wings.jpg";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll([COVER, NO_INTERNET, "/icons/v2/icon-192.png"])).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
);

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(NOTES);
  const hit = await cache.match(event.request);
  const refresh = fetch(event.request)
    .then((res) => {
      if (res.ok) cache.put(event.request, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(refresh);
    return hit;
  }
  return (await refresh) || Response.error();
}

const isAppPage = (path) => APP_PAGES.includes(path) || path.startsWith("/progress/") || path.startsWith("/read/");

// Some pages are finished by the server: the page itself asks for the rest with these headers. That answer is
// kept beside the page, or the saved copy would open as an empty frame.
const RESUME = { rsc: "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_full" };
const resumeKey = (path) => `${path}?__resume`;
const filesIn = (text) => text.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || [];

async function resume(event, path) {
  const pages = await caches.open(PAGES);
  try {
    const res = await fetch(event.request);
    if (res.ok && !res.redirected) event.waitUntil(pages.put(resumeKey(path), res.clone()).catch(() => {}));
    return res;
  } catch {
    return (await pages.match(resumeKey(path), { ignoreVary: true })) || Response.error();
  }
}

/** Keeps a page with the built files it names, so the copy still works after a new release. */
async function keepPage(path, res) {
  const pages = await caches.open(PAGES);
  const files = await caches.open(STATIC);
  const html = await res.clone().text();
  const named = new Set(filesIn(html));
  const query = html.match(/__NEXT_CLIENT_RESUME=fetch\(location\.pathname\+'(\?_rsc=[^']+)'/)?.[1];
  if (query) {
    const rest = await fetch(path + query, { headers: RESUME });
    if (rest.ok) {
      for (const url of filesIn(await rest.clone().text())) named.add(url);
      await pages.put(resumeKey(path), rest);
    }
  }
  await Promise.all(
    [...named].map(async (url) => {
      if (await files.match(url)) return;
      const file = await fetch(url);
      if (file.ok) await files.put(url, file);
    }),
  );
  await pages.put(path, res);
}

/** The network first. With none, the kept copy; with no copy, the page that says internet is needed. */
async function page(event, path) {
  const pages = await caches.open(PAGES);
  const kept = await pages.match(path);
  const fresh = fetch(event.request).then((res) => {
    // A redirected answer may not be handed to a later page load, so it is not kept.
    if (isAppPage(path) && res.ok && !res.redirected) event.waitUntil(keepPage(path, res.clone()).catch(() => {}));
    return res;
  });
  try {
    if (!kept) return await fresh;
    const slow = new Promise((resolve) => setTimeout(() => resolve(kept), PATIENCE));
    event.waitUntil(fresh.catch(() => {}));
    return await Promise.race([fresh, slow]);
  } catch {
    return kept || (await caches.match(NO_INTERNET)) || Response.error();
  }
}

/** Fetches a page and keeps it. */
async function keepAt(path) {
  const res = await fetch(path);
  if (res.ok && !res.redirected) await keepPage(path, res);
}

// A signed-in student's app asks for its screens to be kept, including ones not opened yet, and for each
// reading or progress page as it is opened.
self.addEventListener("message", (event) => {
  const { type, path } = event.data || {};
  if (DEV) return;
  if (type === "keep-app") event.waitUntil(Promise.all(APP_PAGES.map(keepAt)).catch(() => {}));
  if (type === "keep" && isAppPage(path)) event.waitUntil(keepAt(path).catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (DEV || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.pathname.includes("/storage/v1/object/public/question-media/")) {
    event.respondWith(caches.match(request.url, { cacheName: MEDIA, ignoreVary: true }).then((hit) => hit || fetch(request)));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.has("_rsc") && request.headers.get("next-router-segment-prefetch") === "/_full" && isAppPage(url.pathname)) {
    event.respondWith(resume(event, url.pathname));
    return;
  }
  if (request.mode === "navigate") {
    // Admin and the rest of the site are left to the browser.
    if (!url.pathname.startsWith("/admin") && !url.pathname.startsWith("/api/")) event.respondWith(page(event, url.pathname));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|png|jpg|svg)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (url.pathname.startsWith("/api/read/") && !url.pathname.startsWith("/api/read/complete")) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "JAMB Prep";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "Time for a quick round.",
      icon: "/icons/v2/icon-192.png",
      badge: "/icons/v2/badge-96.png",
      tag: payload.tag || "jambprep-reminder",
      data: { url: payload.url || "/practice" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/practice", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          w.focus();
          return "navigate" in w ? w.navigate(target) : undefined;
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
