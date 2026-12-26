import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { image, stubRelay } from "./relay-stub.js";

// The browser has a `DOMParser`. Node does not have one.
globalThis.DOMParser = new JSDOM().window.DOMParser;
const { discoverFeeds, readFeed, siteIcon, siteName, textAt } = await import(
  "../public/js/discover.js"
);

const fixture = (name) => readFileSync(new URL(`fixtures/${name}.xml`, import.meta.url), "utf8");

// The feed of The Local has a title. The feed of the Georgia Straight has an empty title.
const FEED = fixture("thelocal");
const FEED_WITHOUT_TITLE = fixture("straight");

// A page of a site, with these elements in its `head`.
const page = (head = "") =>
  `<!doctype html><html><head><title>The Example Courier</title>${head}</head>` +
  '<body><h1>The Example Courier</h1><a href="/rss.xml">RSS</a></body></html>';

// The usual addresses of a feed on `https://www.example.org`, in the order of the requests.
const USUAL = ["/rss.xml", "/feed", "/rss", "/atom.xml", "/feed.xml", "/index.xml"].map(
  (path) => `https://www.example.org${path}`,
);

test("the address of a feed gives that feed, with its title", async () => {
  const { request, requested } = stubRelay({ "https://feeds.example.org/rss/de": FEED });

  assert.deepEqual(await discoverFeeds("https://feeds.example.org/rss/de", request), [
    { address: "https://feeds.example.org/rss/de", title: "The Example Local" },
  ]);
  assert.deepEqual(requested, ["https://feeds.example.org/rss/de"]);
});

test("a page that advertises one feed gives that feed, with an absolute address", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/news/": page(
      '<link rel="stylesheet" href="/site.css">' +
        '<link rel="alternate" type="application/rss+xml" title="Courier news" href="rss.xml">',
    ),
  });

  assert.deepEqual(await discoverFeeds("https://www.example.org/news/", request), [
    { address: "https://www.example.org/news/rss.xml", title: "Courier news" },
  ]);
  // The app does not request the feed: the page states its address and its title.
  assert.deepEqual(requested, ["https://www.example.org/news/"]);
});

test("a page that advertises three feeds gives the three feeds, in the order of the page", async () => {
  const { request } = stubRelay({
    "https://www.example.org/": page(
      '<link rel="alternate" type="application/rss+xml" title="All articles" href="/feed/all.xml">' +
        // A page in another language and a feed in another format are not results.
        '<link rel="alternate" hreflang="fr" href="https://www.example.org/fr/">' +
        '<link rel="alternate" type="application/json" title="JSON" href="/feed/all.json">' +
        '<link rel="alternate" type="application/atom+xml" title="  Sport  " href="https://feeds.example.org/sport.atom">' +
        // A feed that the page advertises twice is one result.
        '<link rel="alternate" type="application/rss+xml" title="All articles again" href="https://www.example.org/feed/all.xml">' +
        '<link rel="alternate" type="application/rss+xml" href="//feeds.example.org/comments">',
    ),
  });

  assert.deepEqual(await discoverFeeds("https://www.example.org/", request), [
    { address: "https://www.example.org/feed/all.xml", title: "All articles" },
    { address: "https://feeds.example.org/sport.atom", title: "Sport" },
    { address: "https://feeds.example.org/comments", title: "" },
  ]);
});

test("a page that does not advertise a feed: /rss.xml on the site is a feed", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/city/guide?page=2": page(),
    "https://www.example.org/rss.xml": FEED_WITHOUT_TITLE,
    "https://www.example.org/feed": FEED,
  });

  assert.deepEqual(await discoverFeeds("https://www.example.org/city/guide?page=2", request), [
    { address: "https://www.example.org/rss.xml", title: "" },
  ]);
  assert.deepEqual(requested, ["https://www.example.org/city/guide?page=2", USUAL[0]]);
});

test("a page that does not advertise a feed: the first usual address with a feed is the result", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page(),
    "https://www.example.org/feed": page(),
    "https://www.example.org/rss": new TypeError("fetch failed"),
    "https://www.example.org/atom.xml": FEED,
    "https://www.example.org/index.xml": FEED_WITHOUT_TITLE,
  });

  assert.deepEqual(await discoverFeeds("https://www.example.org/", request), [
    { address: "https://www.example.org/atom.xml", title: "The Example Local" },
  ]);
  assert.deepEqual(requested, ["https://www.example.org/", ...USUAL.slice(0, 4)]);
});

test("a site without a feed gives an empty array", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page(),
    "https://www.example.org/feed": page(),
  });

  assert.deepEqual(await discoverFeeds("https://www.example.org/", request), []);
  assert.deepEqual(requested, ["https://www.example.org/", ...USUAL]);
});

test("an input without a scheme is an https address", async () => {
  const { request, requested } = stubRelay({
    "https://feeds.example.org/rss/de": FEED,
    "http://feeds.example.org/rss/de": FEED,
  });

  assert.deepEqual(await discoverFeeds("  feeds.example.org/rss/de ", request), [
    { address: "https://feeds.example.org/rss/de", title: "The Example Local" },
  ]);
  assert.deepEqual(await discoverFeeds("http://feeds.example.org/rss/de", request), [
    { address: "http://feeds.example.org/rss/de", title: "The Example Local" },
  ]);
  assert.deepEqual(requested, [
    "https://feeds.example.org/rss/de",
    "http://feeds.example.org/rss/de",
  ]);
});

test("a site that cannot be reached gives an empty array", async () => {
  const { request, requested } = stubRelay({
    "https://unreachable.example.org": new TypeError("fetch failed"),
    "https://gone.example.org": 502,
  });

  assert.deepEqual(await discoverFeeds("unreachable.example.org", request), []);
  assert.deepEqual(await discoverFeeds("gone.example.org", request), []);
  assert.deepEqual(await discoverFeeds("", request), []);
  // The app does not try the usual addresses of a site that does not answer.
  assert.deepEqual(requested, [
    "https://unreachable.example.org",
    "https://gone.example.org",
    "https://",
  ]);
});

test("read a feed: the result is the feed, its items and its address", async () => {
  const { request } = stubRelay({ "https://feeds.example.org/rss/de": FEED });
  const feed = await readFeed("https://feeds.example.org/rss/de", request);

  assert.equal(feed.address, "https://feeds.example.org/rss/de");
  assert.equal(feed.title, "The Example Local");
  assert.equal(feed.link, "https://feeds.example.org/");
  assert.deepEqual(
    feed.items.map((item) => item.title),
    [
      "Town council votes to repaint the harbour lighthouse",
      "Five invented words for the first snow of the year",
    ],
  );
});

test("read a feed: an address that does not answer with a feed gives null", async () => {
  const { request } = stubRelay({
    "https://www.example.org/": page(),
    "https://www.example.org/empty": "",
    "https://www.example.org/failed": new TypeError("fetch failed"),
  });

  for (const path of ["", "empty", "failed", "missing"])
    assert.equal(await readFeed(`https://www.example.org/${path}`, request), null, path);
});

test("read a feed: an empty title stays empty, and the site is not requested", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/rss.xml": FEED_WITHOUT_TITLE,
  });
  const feed = await readFeed("https://www.example.org/rss.xml", request);

  assert.equal(feed.title, "");
  assert.equal(feed.items.length, 2);
  assert.deepEqual(requested, ["https://www.example.org/rss.xml"]);
});

test("the name of a site: it is the og:site_name of the page at the root of the site", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page('<meta property="og:site_name" content=" The Courier ">'),
  });

  assert.equal(await siteName("https://www.example.org/rss.xml", request), "The Courier");
  assert.deepEqual(requested, ["https://www.example.org/"]);
});

test("the name of a site: a site that does not state its name gives null", async () => {
  const { request } = stubRelay({
    "https://www.example.org/": page(),
    "https://empty.example.org/": page('<meta property="og:site_name" content=" ">'),
    "https://unreachable.example.org/": new TypeError("fetch failed"),
  });

  for (const host of ["www", "empty", "unreachable"])
    assert.equal(await siteName(`https://${host}.example.org/rss.xml`, request), null, host);
  // A link that is not an address does not have a site.
  assert.equal(await siteName("/news", request), null);
});

test("the icon of a site: the page is the root of the site, and its Apple touch icon wins over its plain icon", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page(
      '<link rel="icon" sizes="any" href="/icon.svg">' +
        '<link rel="apple-touch-icon" href="/touch.png">' +
        '<link rel="apple-touch-icon-precomposed" sizes="180x180" href="/touch-180.png">' +
        '<link rel="apple-touch-icon" sizes="120x120" href="/touch-120.png">',
    ),
    "https://www.example.org/icon.svg": image,
    "https://www.example.org/touch.png": image,
    "https://www.example.org/touch-180.png": image,
    "https://www.example.org/touch-120.png": image,
  });

  assert.equal(
    await siteIcon("https://www.example.org/world/europe?page=2", request),
    "https://www.example.org/touch-180.png",
  );
  assert.deepEqual(requested, ["https://www.example.org/", "https://www.example.org/touch-180.png"]);
});

test("the icon of a site: of several plain icons, the largest declared size wins, and `any` is the largest", async () => {
  const icons =
    '<link rel="shortcut icon" href="/favicon.ico">' +
    '<link rel="mask-icon" sizes="any" href="/mask.svg">' +
    '<link rel="icon" sizes="16x16 32x32" href="/icon-32.png">' +
    '<link rel="icon" sizes="192x192" href="/icon-192.png">' +
    '<link rel="icon" sizes="96x96" href="/icon-96.png">';
  const { request } = stubRelay({
    "https://sizes.example.org/": page(icons),
    "https://any.example.org/": page(`${icons}<link rel="icon" sizes="any" href="/icon.svg">`),
    // Without a declared size, the first icon wins.
    "https://first.example.org/": page(
      '<link rel="icon" href="/first.png"><link rel="icon" href="/second.png">',
    ),
    "https://sizes.example.org/icon-192.png": image,
    "https://any.example.org/icon.svg": image,
    "https://first.example.org/first.png": image,
  });

  assert.equal(
    await siteIcon("https://sizes.example.org/", request),
    "https://sizes.example.org/icon-192.png",
  );
  assert.equal(
    await siteIcon("https://any.example.org/", request),
    "https://any.example.org/icon.svg",
  );
  assert.equal(
    await siteIcon("https://first.example.org/", request),
    "https://first.example.org/first.png",
  );
});

test("the icon of a site: a relative address is resolved against the page", async () => {
  const { request } = stubRelay({
    "https://www.example.org/": page('<link rel="icon" href="assets/icon.png">'),
    "https://cdn.example.org/": page('<link rel="icon" href="//static.example.org/icon.png">'),
    "https://www.example.org/assets/icon.png": image,
    "https://static.example.org/icon.png": image,
  });

  assert.equal(
    await siteIcon("https://www.example.org/news/", request),
    "https://www.example.org/assets/icon.png",
  );
  assert.equal(
    await siteIcon("https://cdn.example.org/", request),
    "https://static.example.org/icon.png",
  );
});

test("the icon of a site: without an icon in the page, it is /favicon.ico", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page(),
    // An icon that the page contains as a `data:` address is not a candidate.
    "https://data.example.org/": page('<link rel="icon" href="data:image/png;base64,AAAA">'),
    "https://gone.example.org/": 502,
    "https://unreachable.example.org/": new TypeError("fetch failed"),
    "https://www.example.org/favicon.ico": image,
    "https://data.example.org/favicon.ico": image,
    "https://gone.example.org/favicon.ico": image,
    "https://unreachable.example.org/favicon.ico": image,
  });

  for (const host of ["www", "data", "gone", "unreachable"])
    assert.equal(
      await siteIcon(`https://${host}.example.org/rss.xml`, request),
      `https://${host}.example.org/favicon.ico`,
    );
  assert.deepEqual(requested.slice(0, 2), [
    "https://www.example.org/",
    "https://www.example.org/favicon.ico",
  ]);
  assert.equal(requested.length, 8);
});

test("the icon of a site: a candidate that does not answer with an image is skipped", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page(
      '<link rel="apple-touch-icon" href="/touch.png"><link rel="icon" href="/icon.png">',
    ),
    // The Apple touch icon gets 404. The plain icon answers with a page.
    "https://www.example.org/icon.png": page(),
    "https://www.example.org/favicon.ico": image,
  });

  assert.equal(
    await siteIcon("https://www.example.org/", request),
    "https://www.example.org/favicon.ico",
  );
  assert.deepEqual(requested, [
    "https://www.example.org/",
    "https://www.example.org/touch.png",
    "https://www.example.org/icon.png",
    "https://www.example.org/favicon.ico",
  ]);
});

test("the icon of a site: an image without content is skipped", async () => {
  const { request } = stubRelay({
    "https://www.example.org/favicon.ico": () =>
      new Response(null, { headers: { "content-type": "image/x-icon" } }),
  });

  assert.equal(await siteIcon("https://www.example.org/", request), null);
});

test("the icon of a site: a site without an answer with an image gives null", async () => {
  const { request, requested } = stubRelay({
    "https://www.example.org/": page('<link rel="icon" href="/icon.png">'),
    "https://www.example.org/icon.png": new TypeError("fetch failed"),
    "https://unreachable.example.org/": new TypeError("fetch failed"),
    "https://unreachable.example.org/favicon.ico": new TypeError("fetch failed"),
  });

  assert.equal(await siteIcon("https://www.example.org/", request), null);
  assert.equal(await siteIcon("https://unreachable.example.org/", request), null);
  // A link that is not an address does not have a site.
  assert.equal(await siteIcon("/news", request), null);
  assert.deepEqual(requested, [
    "https://www.example.org/",
    "https://www.example.org/icon.png",
    "https://www.example.org/favicon.ico",
    "https://unreachable.example.org/",
    "https://unreachable.example.org/favicon.ico",
  ]);
});

// The text at `https://www.example.org/` when the site answers with these characters as
// ISO-8859-1 bytes and with this `Content-Type`.
const latin1At = (text, type) => {
  const bytes = Uint8Array.from(text, (character) => character.charCodeAt(0));
  const headers = type ? { "content-type": type } : {};
  const { request } = stubRelay({ "https://www.example.org/": () => new Response(bytes, { headers }) });
  return textAt("https://www.example.org/", request);
};

test("the text of an answer: the charset of the Content-Type is its encoding", async () => {
  assert.equal(await latin1At("<rss>café</rss>", "application/rss+xml; charset=ISO-8859-1"), "<rss>café</rss>");
  assert.equal(await latin1At("<rss>café</rss>", 'text/xml; charset="iso-8859-1"'), "<rss>café</rss>");
});

test("the text of an answer: without a charset, the encoding of the XML declaration is its encoding", async () => {
  const feed = '<?xml version="1.0" encoding="ISO-8859-1"?><rss>café</rss>';

  assert.equal(await latin1At(feed, "application/rss+xml"), feed);
  assert.equal(await latin1At(feed), feed);
});

test("the text of an answer: without a charset, the charset of a meta element is its encoding", async () => {
  const short = '<!doctype html><html><head><meta charset="windows-1252"></head><body>café</body></html>';
  const long =
    '<html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">' +
    "</head><body>café</body></html>";

  assert.equal(await latin1At(short, "text/html"), short);
  assert.equal(await latin1At(long, "text/html"), long);
});

test("the text of an answer: the charset of the Content-Type wins over the document", async () => {
  const { request } = stubRelay({
    "https://www.example.org/": () =>
      new Response('<?xml version="1.0" encoding="ISO-8859-1"?><rss>café</rss>', {
        headers: { "content-type": "application/rss+xml; charset=utf-8" },
      }),
  });

  assert.equal(
    await textAt("https://www.example.org/", request),
    '<?xml version="1.0" encoding="ISO-8859-1"?><rss>café</rss>',
  );
});

test("the text of an answer: without a declared encoding, or with an unknown one, it is UTF-8", async () => {
  const { request } = stubRelay({
    "https://www.example.org/": "<rss>café</rss>",
    "https://www.example.org/unknown": () =>
      new Response("<rss>café</rss>", { headers: { "content-type": "text/xml; charset=klingon" } }),
  });

  assert.equal(await textAt("https://www.example.org/", request), "<rss>café</rss>");
  assert.equal(await textAt("https://www.example.org/unknown", request), "<rss>café</rss>");
});
