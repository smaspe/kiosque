// The page stores the feeds and the text of the articles in its database. The service worker
// stores what the app also needs to open without a network: the files that the page is made
// of, and the images.
const SHELL = "kiosque-shell-1";
const IMAGES = "kiosque-images-1";
const KEEP = [SHELL, IMAGES];

// Each file that a load of the page reads. `/` is index.html.
const FILES = [
  "/",
  "/first.js",
  "/kiosque.css",
  "/app.js",
  "/manifest.webmanifest",
  "/icon.svg",
  "/js/backup.js",
  "/js/db.js",
  "/js/discover.js",
  "/js/extract.js",
  "/js/feed.js",
  "/js/fetcher.js",
  "/js/opml.js",
  "/js/parts.js",
  "/js/relay.js",
  "/js/swipe.js",
  "/js/model/age.js",
  "/js/model/auto-fetch.js",
  "/js/model/home.js",
  "/js/model/initials.js",
  "/js/model/list.js",
  "/js/model/route.js",
  "/js/model/swipe.js",
  "/parts/add-feed.html",
  "/parts/articles.html",
  "/parts/feed-edit.html",
  "/parts/feeds.html",
  "/parts/home.html",
  "/parts/reader.html",
  "/parts/settings.html",
  "/vendor/alpinejs-3.17.0.js",
  "/vendor/alpinejs-sort-3.17.0.js",
  "/vendor/dompurify-3.5.1.js",
  "/vendor/readability-0.6.0.js",
  "/vendor/inter-latin.woff2",
  "/vendor/inter-latin-ext.woff2",
  "/vendor/newsreader-latin.woff2",
  "/vendor/newsreader-latin-ext.woff2",
  "/vendor/newsreader-italic-latin.woff2",
  "/vendor/newsreader-italic-latin-ext.woff2",
];

// The ETags of the stored app files, in one text, or null when a file is not stored. The server
// gives a file another ETag when its content changes, so two deploys have two different texts.
const storedVersion = async (cache) => {
  const files = await Promise.all(FILES.map((path) => cache.match(path)));
  return files.every(Boolean) ? files.map((file) => file.headers.get("etag")).join() : null;
};

// Read every app file from the network and store it. The files are replaced together, so a
// load of the page draws one deploy and never a mix of two. When one file fails, the stored
// files do not change.
//
// An open page is drawn from the files that were stored before. When the new files are another
// deploy, each open page gets a message, and it offers a reload. The message comes after the
// files are stored, so the reload draws the new deploy.
const storeShell = async () => {
  const cache = await caches.open(SHELL);
  const before = await storedVersion(cache);
  await cache.addAll(FILES);
  if (before === null || before === (await storedVersion(cache))) return;
  // During its installation, a service worker does not control any page yet.
  const pages = await self.clients.matchAll({ includeUncontrolled: true });
  for (const page of pages) page.postMessage({ kiosque: "renewed" });
};

// A new service worker does not wait until every page of the app is closed.
self.addEventListener("install", (event) => {
  event.waitUntil(storeShell().then(() => self.skipWaiting()));
});

// A cache with another name is the cache of an older service worker, and it is deleted. The
// name of the image cache does not change with a deploy, so a deploy does not delete the
// images. The service worker then answers the pages that are already open.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => !KEEP.includes(name)).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// One read of the app files costs one request per file. The service worker reads them at most
// this often, however many times the pages ask.
const LOOK_INTERVAL = 60_000;
let looked = 0;

// A page asks when it opens and each time it comes back to the screen. Without a network, the
// stored files stay.
self.addEventListener("message", (event) => {
  if (event.data?.kiosque !== "look") return;
  if (Date.now() - looked < LOOK_INTERVAL) return;
  looked = Date.now();
  event.waitUntil(storeShell().catch(() => {}));
});

// A page states the addresses of the images of the articles that it deleted. The stored copies
// are deleted. An image that another article also shows is stored again at its next request
// with a network.
self.addEventListener("message", (event) => {
  if (event.data?.kiosque !== "forget") return;
  event.waitUntil(
    caches
      .open(IMAGES)
      .then((cache) => Promise.all(event.data.images.map((address) => cache.delete(address)))),
  );
});

// For the page and the files that it is made of. The stored copy of a path answers every
// request for that path, whatever its query string. A path without a stored copy goes to the
// network, and the answer is not stored: only `storeShell` writes this cache.
const shell = (event, path) =>
  caches.match(path, { cacheName: SHELL }).then((stored) => stored ?? fetch(event.request));

const isImage = (response) =>
  response.status === 200 && /^image\//i.test(response.headers.get("content-type") ?? "");

// For a request to the relay. The address of an image names that image, so the stored copy
// answers every later request for the address, with or without a network. Every other answer
// (a feed, an article page, an error) is not stored here: the page stores what it reads from a
// feed and from an article page in its database.
const relayed = (event) =>
  caches.open(IMAGES).then(async (cache) => {
    const stored = await cache.match(event.request);
    if (stored) return stored;
    const response = await fetch(event.request);
    if (isImage(response)) event.waitUntil(cache.put(event.request, response.clone()));
    return response;
  });

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  // The service worker answers a request to the app's own site only.
  if (url.origin !== self.location.origin) return;

  // The stored copy answers before the network. A request to the network first makes the app
  // wait for a timeout when the device does not have a network.
  if (FILES.includes(url.pathname)) {
    event.respondWith(shell(event, url.pathname));
    return;
  }

  if (url.pathname === "/api/fetch") event.respondWith(relayed(event));

  // The browser handles every other request, so an unknown path gets its 404 from the server.
});
