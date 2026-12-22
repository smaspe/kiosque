// Node does not have IndexedDB. This import defines one, before db.js opens a database.
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { IDBFactory } from "fake-indexeddb";
import { JSDOM } from "jsdom";
import * as db from "../public/js/db.js";
import { relayAddress } from "../public/js/relay.js";
import { image, stubRelay } from "./relay-stub.js";

// The browser has a `window` and a `DOMParser`. Node does not have them. DOMPurify reads the
// `window` when the module loads.
const { window } = new JSDOM();
globalThis.window = window;
globalThis.DOMParser = window.DOMParser;
const { fetchFullText, runFetch } = await import("../public/js/fetcher.js");

// An article page with invented text and two images.
const PAGE = readFileSync(new URL("fixtures/article.html", import.meta.url), "utf8");
const PAGE_TEXT = "decided on Thursday to buy a second boat";
// The images of the page, when the page is at `https://example.org/<name>`.
const PAGE_IMAGES = [
  "https://example.org/images/ferry.jpg",
  "https://example.org/media/timetable-640.png",
];

// A page without an article.
const NOT_FOUND = "<!doctype html><html><body><h1>Page not found</h1></body></html>";

// Each test starts with an empty database. `storage` has the functions of db.js that a fetch
// run needs, on that database.
let database;
let storage;
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  database = await db.openDatabase();
  storage = Object.fromEntries(
    ["readAll", "addItems", "removeExpired", "setFullText", "setFeedFetched"].map((name) => [
      name,
      (...args) => db[name](database, ...args),
    ]),
  );
});

// A stored feed at `https://example.org/<name>.rss`.
const addFeed = (name, values) =>
  db.addFeed(database, {
    address: `https://example.org/${name}.rss`,
    title: `Feed ${name}`,
    link: "https://example.org/",
    logo: null,
    categoryId: null,
    ...values,
  });

// The text of an RSS 2.0 feed with these items.
const rss = (...items) =>
  `<rss version="2.0"><channel><title>The Example</title><link>https://example.org/</link>` +
  `${items.join("")}</channel></rss>`;

// An item whose article page is `https://example.org/<id>`. `html` is its text in the feed.
const item = (id, html = `Text of ${id}`, thumbnail = null) =>
  `<item><guid>${id}</guid><title>Title of ${id}</title><link>https://example.org/${id}</link>` +
  `<description><![CDATA[${html}]]></description>` +
  (thumbnail ? `<enclosure url="${thumbnail}" type="image/jpeg"/>` : "") +
  "</item>";

// A run over these feeds. The result states whether at least one feed answered.
const run = async (feeds, request, onProgress = () => {}) =>
  (await runFetch(feeds, { request, storage, onProgress })).answered;

const articles = async () => (await db.readAll(database)).articles;

// The stored value of `key` of each feed, in the order of the feeds.
const feedValues = async (key) => (await db.readAll(database)).feeds.map((feed) => feed[key]);

test("a new item becomes an article with clean text, a thumbnail and its full text", async () => {
  const feed = await addFeed("news");
  const { request } = stubRelay({
    "https://example.org/news.rss": rss(
      item(
        "one",
        '<p onclick="alert(1)">Text of <b>one</b>.</p><script>alert(1)</script><img src="/img/one.jpg" alt="One">',
        "https://example.org/thumb/one.jpg",
      ),
      item("two"),
    ),
    "https://example.org/one": PAGE,
    "https://example.org/two": PAGE,
  });
  const before = Date.now();

  assert.equal(await run([feed], request), true);

  const [one, two] = await articles();
  assert.deepEqual(
    { ...one, fetchedAt: null },
    {
      id: 1,
      feedId: feed.id,
      feedTitle: "Feed news",
      itemId: "one",
      title: "Title of one",
      link: "https://example.org/one",
      date: null,
      image: relayAddress("https://example.org/thumb/one.jpg"),
      read: false,
      saved: false,
      fetchedAt: null,
    },
  );
  assert.ok(one.fetchedAt >= before && one.fetchedAt <= Date.now());
  assert.equal(two.image, null);

  const body = await db.readBody(database, one.id);
  assert.equal(
    body.html,
    `<p>Text of <b>one</b>.</p><img src="${relayAddress("https://example.org/img/one.jpg")}" alt="One">`,
  );
  assert.ok(body.fullHtml.includes(PAGE_TEXT));
  assert.ok(body.fullHtml.includes(relayAddress(PAGE_IMAGES[0])));
  assert.ok(!body.fullHtml.includes("hacked"));
  assert.ok((await db.readBody(database, two.id)).fullHtml.includes(PAGE_TEXT));
});

test("an article does not have a link when the link of its item is not a web address", async () => {
  const feed = await addFeed("news");
  const link = (address) => `<item><title>One</title><link>${address}</link></item>`;
  const { request } = stubRelay({
    "https://example.org/news.rss": rss(link("javascript:steal()"), link("https://example.org/one")),
    "https://example.org/one": PAGE,
  });

  await run([feed], request);

  assert.deepEqual(
    (await articles()).map((article) => [article.itemId, article.link]),
    [
      ["javascript:steal()", null],
      ["https://example.org/one", "https://example.org/one"],
    ],
  );
});

test("a second run adds only the items that the feed does not have yet", async () => {
  const feed = await addFeed("news");
  const pages = {
    "https://example.org/one": PAGE,
    "https://example.org/two": PAGE,
    "https://example.org/three": PAGE,
  };
  await run(
    [feed],
    stubRelay({ ...pages, "https://example.org/news.rss": rss(item("one"), item("two")) }).request,
  );
  const stored = await articles();

  // The same feed: the run does not add an article and does not request an article page.
  const same = stubRelay({ ...pages, "https://example.org/news.rss": rss(item("one"), item("two")) });
  assert.equal(await run([feed], same.request), true);
  assert.deepEqual(same.requested, ["https://example.org/news.rss"]);
  assert.deepEqual(await articles(), stored);

  // The feed with one new item: the run requests the page of that item only.
  const more = stubRelay({
    ...pages,
    "https://example.org/news.rss": rss(item("three"), item("one"), item("two")),
  });
  await run([feed], more.request);
  assert.deepEqual(
    more.requested.filter((address) => !PAGE_IMAGES.includes(address)),
    ["https://example.org/news.rss", "https://example.org/three"],
  );
  assert.deepEqual(
    (await articles()).map((article) => article.itemId),
    ["one", "two", "three"],
  );
});

test("a run deletes an article that is 30 days old and that the feed does not list any more", async () => {
  const feed = await addFeed("news");
  const old = (id) => ({ id, title: id, link: null, date: null, image: null, html: "" });
  const month = 31 * 24 * 60 * 60 * 1000;
  await db.addItems(database, feed.id, [old("one"), old("two")], Date.now() - month);
  const { request } = stubRelay({
    "https://example.org/news.rss": rss(item("two"), item("three")),
    "https://example.org/three": PAGE,
  });

  await run([feed], request);

  assert.deepEqual(
    (await articles()).map((article) => article.itemId),
    ["two", "three"],
  );
});

test("a run does not delete any article of a feed that fails", async () => {
  const feed = await addFeed("news");
  const old = { id: "one", title: "one", link: null, date: null, image: null, html: "" };
  await db.addItems(database, feed.id, [old], Date.now() - 31 * 24 * 60 * 60 * 1000);

  await run([feed], stubRelay({ "https://example.org/news.rss": NOT_FOUND }).request);

  assert.equal((await articles()).length, 1);
});

// Five feeds. The request for the feed b does not reach the app's own site. The feeds c and d
// fail: an answer that is not 2xx, a text that is not a feed.
const fiveFeeds = async () => {
  const feeds = [];
  for (const name of ["a", "b", "c", "d", "e"]) feeds.push(await addFeed(name));
  const sites = {
    "https://example.org/a.rss": rss(item("one")),
    "https://example.org/b.rss": new TypeError("fetch failed"),
    "https://example.org/c.rss": 500,
    "https://example.org/d.rss": PAGE,
    "https://example.org/e.rss": rss(item("two")),
    "https://example.org/one": PAGE,
    "https://example.org/two": PAGE,
  };
  return { feeds, sites };
};

test("a feed that fails does not stop the run, and it is failed until a run in which it answers", async () => {
  const { feeds, sites } = await fiveFeeds();

  assert.equal(await run(feeds, stubRelay(sites).request), true);

  assert.deepEqual(await feedValues("failed"), [false, false, true, true, false]);
  assert.deepEqual(
    (await articles()).map((article) => [article.feedId, article.itemId]),
    [
      [feeds[0].id, "one"],
      [feeds[4].id, "two"],
    ],
  );

  const answers = {
    ...sites,
    "https://example.org/a.rss": 404,
    "https://example.org/b.rss": rss(item("three")),
    "https://example.org/c.rss": rss(),
  };
  assert.equal(await run(feeds, stubRelay(answers).request), true);

  assert.deepEqual(await feedValues("failed"), [true, false, false, true, false]);
  assert.equal((await articles()).length, 3);
});

test("a request that does not reach the app's own site does not change whether a feed is failed", async () => {
  const feeds = [await addFeed("a"), await addFeed("b")];
  await run(feeds, stubRelay({ "https://example.org/a.rss": rss() }).request);
  assert.deepEqual(await feedValues("failed"), [false, true]);

  const offline = new TypeError("fetch failed");
  const sites = { "https://example.org/a.rss": offline, "https://example.org/b.rss": offline };
  assert.equal(await run(feeds, stubRelay(sites).request), false);

  assert.deepEqual(await feedValues("failed"), [false, true]);
});

test("the run reports that it is offline when it has feeds and no request for a feed reaches the app's own site", async () => {
  const feeds = [await addFeed("a"), await addFeed("b")];
  const offline = new TypeError("fetch failed");
  const result = (sites) =>
    runFetch(feeds, { request: stubRelay(sites).request, storage, onProgress() {} });

  assert.deepEqual(
    await result({ "https://example.org/a.rss": offline, "https://example.org/b.rss": offline }),
    { answered: false, offline: true },
  );
  // One request reaches the site: the device has a network.
  assert.deepEqual(
    await result({ "https://example.org/a.rss": offline, "https://example.org/b.rss": rss() }),
    { answered: true, offline: false },
  );
  // A feed that fails is not a device without a network.
  assert.deepEqual(
    await result({ "https://example.org/a.rss": 404, "https://example.org/b.rss": offline }),
    { answered: false, offline: false },
  );
  assert.deepEqual(
    await runFetch([], { request: stubRelay({}).request, storage, onProgress() {} }),
    { answered: false, offline: false },
  );
});

// The page of a site whose icon is `/icon.png`.
const SITE = '<!doctype html><html><head><link rel="icon" href="/icon.png"></head></html>';

test("a new feed without a site link and without a logo gets the link of its feed and the icon of its site, and the run requests the site page and the icon once", async () => {
  const feed = await addFeed("news", { link: null });
  const { request, requested } = stubRelay({
    "https://example.org/news.rss": rss(item("one")),
    "https://example.org/": SITE,
    "https://example.org/icon.png": image,
    "https://example.org/one": NOT_FOUND,
  });

  assert.equal(await run([feed], request), true);

  assert.deepEqual((await db.readAll(database)).feeds, [
    { ...feed, link: "https://example.org/", logo: "https://example.org/icon.png" },
  ]);
  assert.deepEqual(requested, [
    "https://example.org/news.rss",
    "https://example.org/",
    "https://example.org/icon.png",
    "https://example.org/one",
  ]);
});

test("the site of a feed is its site link, else the link of its feed, else its address", async () => {
  const withLink = await addFeed("linked", { link: "https://www.example.com/news/" });
  const withoutLink = await addFeed("unlinked", { link: null });
  const withAddress = await addFeed("bare", {
    address: "https://feeds.example.net/bare.rss",
    link: null,
  });
  const { request, requested } = stubRelay({
    "https://example.org/linked.rss": rss(),
    "https://example.org/unlinked.rss": rss(),
    "https://feeds.example.net/bare.rss": '<rss version="2.0"><channel></channel></rss>',
  });

  await run([withLink, withoutLink, withAddress], request);

  assert.deepEqual(
    requested.filter((address) => address.endsWith("/")),
    ["https://www.example.com/", "https://example.org/", "https://feeds.example.net/"],
  );
});

test("a feed that has articles and does not have a logo does not get an icon", async () => {
  const feed = await addFeed("news");
  const sites = { "https://example.org/news.rss": rss(item("one")), "https://example.org/one": PAGE };
  await run([feed], stubRelay(sites).request);
  const { request, requested } = stubRelay({
    ...sites,
    "https://example.org/": SITE,
    "https://example.org/icon.png": image,
  });

  assert.equal(await run([feed], request), true);

  assert.deepEqual(await feedValues("logo"), [null]);
  assert.deepEqual(requested, ["https://example.org/news.rss"]);
});

test("a feed keeps the site link and the logo that it has, and the run does not request the site page", async () => {
  const feed = await addFeed("news", {
    link: "https://example.org/mine/",
    logo: "https://example.org/mine.png",
  });
  const { request, requested } = stubRelay({
    "https://example.org/news.rss": rss(),
    "https://example.org/": SITE,
    "https://example.org/icon.png": image,
  });

  assert.equal(await run([feed], request), true);

  assert.deepEqual((await db.readAll(database)).feeds, [feed]);
  assert.deepEqual(requested, ["https://example.org/news.rss", "https://example.org/mine.png"]);
});

test("a feed that fails does not get an icon", async () => {
  const feed = await addFeed("news");
  const { request, requested } = stubRelay({
    "https://example.org/news.rss": 500,
    "https://example.org/": SITE,
    "https://example.org/icon.png": image,
  });

  assert.equal(await run([feed], request), false);

  assert.deepEqual(await feedValues("logo"), [null]);
  assert.deepEqual(requested, ["https://example.org/news.rss"]);
});

test("the progress counts the feeds, at the start of the run and after each feed", async () => {
  const { feeds, sites } = await fiveFeeds();
  const progress = [];

  await run(feeds, stubRelay(sites).request, (state) => progress.push(state));

  assert.deepEqual(
    progress,
    [0, 1, 2, 3, 4, 5].map((done) => ({ done, total: 5 })),
  );
});

test("the run reports whether at least one feed answered", async () => {
  const { feeds, sites } = await fiveFeeds();
  const progress = [];

  assert.equal(await run(feeds.slice(1, 4), stubRelay(sites).request), false);
  assert.equal(await run(feeds.slice(1, 5), stubRelay(sites).request), true);
  // A run without a feed reports its progress and does not have an answer.
  assert.equal(
    await run([], stubRelay({}).request, (state) => progress.push(state)),
    false,
  );
  assert.deepEqual(progress, [{ done: 0, total: 0 }]);
});

test("an article whose page fails or does not contain an article keeps the text from the feed", async () => {
  const feed = await addFeed("news");
  const { request } = stubRelay({
    "https://example.org/news.rss": rss(
      item("failed"),
      item("refused"),
      item("short"),
      item("good"),
    ),
    "https://example.org/failed": new TypeError("fetch failed"),
    "https://example.org/refused": 403,
    "https://example.org/short": NOT_FOUND,
    "https://example.org/good": PAGE,
  });

  assert.equal(await run([feed], request), true);

  const bodies = [];
  for (const article of await articles()) bodies.push(await db.readBody(database, article.id));
  assert.deepEqual(
    bodies.slice(0, 3).map((body) => [body.html, body.fullHtml]),
    [
      ["Text of failed", null],
      ["Text of refused", null],
      ["Text of short", null],
    ],
  );
  assert.equal(bodies[3].html, "Text of good");
  assert.ok(bodies[3].fullHtml.includes(PAGE_TEXT));
});

test("the full text of one article: the page is requested, and the result states whether it has an article", async () => {
  const feed = await addFeed("news");
  const [good, short] = await db.addItems(
    database,
    feed.id,
    ["good", "short"].map((id) => ({
      id,
      title: `Title of ${id}`,
      link: `https://example.org/${id}`,
      date: null,
      html: `Text of ${id}`,
      image: null,
    })),
    Date.now(),
  );
  const { request, requested } = stubRelay({
    "https://example.org/good": PAGE,
    "https://example.org/short": NOT_FOUND,
  });

  assert.equal(await fetchFullText(good, { request, storage }), true);
  assert.equal(await fetchFullText(short, { request, storage }), false);

  assert.ok((await db.readBody(database, good.id)).fullHtml.includes(PAGE_TEXT));
  assert.equal((await db.readBody(database, short.id)).fullHtml, null);
  assert.deepEqual(requested, [
    "https://example.org/good",
    ...PAGE_IMAGES,
    "https://example.org/short",
  ]);
});

test("the run requests each image once, and an image that fails is not an error", async () => {
  const thumbnail = "https://example.org/thumb/shared.jpg";
  const first = await addFeed("first", { logo: "https://example.org/logo.png" });
  const second = await addFeed("second", { logo: "https://example.org/logo.png" });
  const { request, requested } = stubRelay({
    "https://example.org/first.rss": rss(
      item("one", '<p>One</p><img src="/img/in-text.jpg"><img src="/thumb/shared.jpg">', thumbnail),
      item("two", '<p>Two</p><img src="/img/in-text.jpg">', thumbnail),
    ),
    "https://example.org/second.rss": rss(item("three", "<p>Three</p>", thumbnail)),
    "https://example.org/one": PAGE,
    "https://example.org/two": PAGE,
    "https://example.org/three": PAGE,
    "https://example.org/logo.png": "image",
    "https://example.org/img/in-text.jpg": "image",
    [thumbnail]: new TypeError("fetch failed"),
    [PAGE_IMAGES[0]]: "image",
    // The other image of the page gets 404.
  });

  assert.equal(await run([first, second], request), true);

  const images = [
    "https://example.org/logo.png",
    "https://example.org/img/in-text.jpg",
    thumbnail,
    ...PAGE_IMAGES,
  ];
  assert.deepEqual(
    requested.filter((address) => images.includes(address)).sort(),
    [...images].sort(),
  );
  assert.equal((await articles()).length, 3);
  for (const article of await articles())
    assert.ok((await db.readBody(database, article.id)).fullHtml.includes(PAGE_TEXT));
});

test("at most 4 article pages are in flight at the same time", async () => {
  const feed = await addFeed("news");
  const ids = Array.from({ length: 10 }, (_, index) => `article-${index}`);
  let inFlight = 0;
  let most = 0;
  const slowPage = async () => {
    inFlight += 1;
    most = Math.max(most, inFlight);
    await wait(5);
    inFlight -= 1;
    return NOT_FOUND;
  };
  const { request, requested } = stubRelay({
    "https://example.org/news.rss": rss(...ids.map((id) => item(id))),
    ...Object.fromEntries(ids.map((id) => [`https://example.org/${id}`, slowPage])),
  });

  await run([feed], request);

  assert.equal(most, 4);
  assert.equal(requested.filter((address) => address.includes("/article-")).length, 10);
});
