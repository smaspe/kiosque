// Node does not have IndexedDB. This import defines one, before db.js opens a database.
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { IDBFactory } from "fake-indexeddb";
import { JSDOM } from "jsdom";
import * as db from "../public/js/db.js";

// The browser has a `window` and a `DOMParser`. Node does not have them. DOMPurify reads
// `window` when the module loads, so the import comes after.
const { window } = new JSDOM();
globalThis.window = window;
globalThis.DOMParser = window.DOMParser;
const { parseBackup, savedImages, writeBackup } = await import("../public/js/backup.js");

// A database of its own, without any record. A database that is open stays usable.
const emptyDatabase = () => {
  globalThis.indexedDB = new IDBFactory();
  return db.openDatabase();
};

const feedAt = (name, values) => ({
  address: `https://example.org/${name}.rss`,
  title: `Feed ${name}`,
  link: `https://example.org/${name}/`,
  logo: null,
  categoryId: null,
  ...values,
});

// An item as a fetch run stores it.
const item = (id, values) => ({
  id,
  title: `Title of ${id}`,
  link: `https://example.org/${id}`,
  date: Date.parse("2026-12-17T08:00:00Z"),
  html: `<p>Text of ${id}</p>`,
  image: null,
  ...values,
});

const FETCHED = Date.parse("2026-12-17T09:00:00Z");
const EXPORT = { theme: "dark", colours: "presse", exportedAt: Date.parse("2026-12-17T10:00:00Z") };

const THUMBNAIL = "/api/fetch?url=https%3A%2F%2Fexample.org%2Fthumbnail.jpg";
const FEED_IMAGE = "/api/fetch?url=https%3A%2F%2Fexample.org%2Ffeed.jpg";
const FULL_IMAGE = "/api/fetch?url=https%3A%2F%2Fexample.org%2Ffull.jpg";

// A database with three categories and three feeds. "local" is in "News" and has a read
// article, an unread article and a saved article with a thumbnail and its full text.
// "technica" is in "Tech" and has an article that is read and saved. "journal" is
// uncategorised and has an unread article. "Empty" does not have a feed. A saved article is
// the article of a removed feed.
const source = async () => {
  const database = await emptyDatabase();
  const news = await db.addCategory(database, "News");
  const tech = await db.addCategory(database, "Tech");
  await db.addCategory(database, "Empty");
  const local = await db.addFeed(
    database,
    feedAt("local", { categoryId: news.id, logo: "https://example.org/logo.png" }),
  );
  const technica = await db.addFeed(database, feedAt("technica", { categoryId: tech.id }));
  const journal = await db.addFeed(database, feedAt("journal"));
  const gone = await db.addFeed(database, feedAt("gone"));

  const [read, , saved] = await db.addItems(
    database,
    local.id,
    [
      item("read"),
      item("unread"),
      item("saved", { image: THUMBNAIL, html: `<p>Text of saved</p><img src="${FEED_IMAGE}">` }),
    ],
    FETCHED,
  );
  const [both] = await db.addItems(database, technica.id, [item("read-and-saved")], FETCHED);
  await db.addItems(database, journal.id, [item("unread-too")], FETCHED);
  const [kept] = await db.addItems(database, gone.id, [item("kept")], FETCHED);

  await db.setRead(database, read.id, true);
  await db.setSaved(database, saved.id, true);
  await db.setFullText(database, saved.id, `<p>Full text of saved</p><img src="${FULL_IMAGE}">`);
  await db.setRead(database, both.id, true);
  await db.setSaved(database, both.id, true);
  await db.setSaved(database, kept.id, true);
  await db.removeFeed(database, gone.id);
  return database;
};

const backupOf = async (database) => writeBackup(await db.readBackup(database), EXPORT);

// The stored article of an item, with the address of its feed and its text.
const articleOf = async (database, itemId) => {
  const { feeds, articles } = await db.readAll(database);
  const article = articles.find((article) => article.itemId === itemId);
  return {
    ...article,
    feed: feeds.find((feed) => feed.id === article.feedId)?.address ?? null,
    body: await db.readBody(database, article.id),
  };
};

test("a backup, imported into an empty database, gives the same data", async () => {
  const text = await backupOf(await source());
  const target = await emptyDatabase();

  const counts = await db.importBackup(target, parseBackup(text));

  assert.deepEqual(counts, { added: 3, known: 0, articles: 4 });
  const { categories, feeds, articles } = await db.readAll(target);
  assert.deepEqual(
    categories.map((category) => category.name),
    ["News", "Tech", "Empty"],
  );
  const categoryOf = (feed) => categories.find(({ id }) => id === feed.categoryId)?.name ?? null;
  assert.deepEqual(
    feeds.map((feed) => [feed.address, feed.title, feed.link, feed.logo, categoryOf(feed)]),
    [
      [
        "https://example.org/local.rss",
        "Feed local",
        "https://example.org/local/",
        "https://example.org/logo.png",
        "News",
      ],
      ["https://example.org/technica.rss", "Feed technica", "https://example.org/technica/", null, "Tech"],
      ["https://example.org/journal.rss", "Feed journal", "https://example.org/journal/", null, null],
    ],
  );
  assert.ok(feeds.every((feed) => feed.failed === false));

  // An unread article that is not saved is not in the file.
  assert.deepEqual(
    articles.map(({ itemId, read, saved }) => [itemId, read, saved]),
    [
      ["read", true, false],
      ["saved", false, true],
      ["read-and-saved", true, true],
      ["kept", false, true],
    ],
  );

  // A read article that is not saved has an empty text.
  const read = await articleOf(target, "read");
  assert.equal(read.feed, "https://example.org/local.rss");
  assert.equal(read.title, "Title of read");
  assert.equal(read.fetchedAt, FETCHED);
  assert.deepEqual(read.body, { id: read.id, html: "", fullHtml: null });

  const saved = await articleOf(target, "saved");
  assert.equal(saved.image, THUMBNAIL);
  assert.deepEqual(saved.body, {
    id: saved.id,
    html: `<p>Text of saved</p><img src="${FEED_IMAGE}">`,
    fullHtml: `<p>Full text of saved</p><img src="${FULL_IMAGE}">`,
  });
  assert.deepEqual((await articleOf(target, "read-and-saved")).body.html, "<p>Text of read-and-saved</p>");

  // The saved article of the removed feed does not have a feed, and it has the name of the feed.
  const kept = await articleOf(target, "kept");
  assert.equal(kept.feedId, null);
  assert.equal(kept.feedTitle, "Feed gone");
  assert.equal(kept.body.html, "<p>Text of kept</p>");

  // The backup of the new database is the backup of the first one.
  assert.equal(await backupOf(target), text);
});

test("a backup keeps the order of the feeds", async () => {
  const database = await emptyDatabase();
  await db.addFeed(database, feedAt("a"));
  const b = await db.addFeed(database, feedAt("b"));
  await db.placeFeed(database, b.id, null, 0);
  const target = await emptyDatabase();

  await db.importBackup(target, parseBackup(await backupOf(database)));

  assert.deepEqual(
    (await db.readAll(target)).feeds.map((feed) => [feed.title, feed.position]),
    [
      ["Feed a", 1],
      ["Feed b", 0],
    ],
  );
});

test("a second import of the same backup does not change anything", async () => {
  const text = await backupOf(await source());
  const target = await emptyDatabase();
  await db.importBackup(target, parseBackup(text));
  const before = await db.readBackup(target);

  const counts = await db.importBackup(target, parseBackup(text));

  assert.deepEqual(counts, { added: 0, known: 3, articles: 0 });
  assert.deepEqual(await db.readBackup(target), before);
});

test("an import does not change a feed, a category or an article that the app has", async () => {
  const text = await backupOf(await source());
  const target = await emptyDatabase();
  const mine = await db.addCategory(target, "Mine");
  const tech = await db.addCategory(target, "Tech");
  const local = await db.addFeed(target, feedAt("local", { title: "My name", categoryId: mine.id }));
  const [unread] = await db.addItems(target, local.id, [item("read")], FETCHED + 1000);

  const counts = await db.importBackup(target, parseBackup(text));

  assert.deepEqual(counts, { added: 2, known: 1, articles: 3 });
  const { categories, feeds, articles } = await db.readAll(target);
  assert.deepEqual(
    categories.map((category) => category.name),
    ["Mine", "Tech", "News", "Empty"],
  );
  assert.deepEqual(feeds[0], local);
  // A new feed goes into the category that has the name.
  assert.equal(feeds.find((feed) => feed.title === "Feed technica").categoryId, tech.id);
  // The article that the app has stays unread, and it keeps its text.
  assert.deepEqual(articles[0], unread);
  assert.equal((await db.readBody(target, unread.id)).html, "<p>Text of read</p>");
  // A new article of the feed that the app has is an article of that feed.
  assert.equal((await articleOf(target, "saved")).feedId, local.id);
});

test("a backup does not contain a database id or the data of an image", async () => {
  const text = await backupOf(await source());

  assert.ok(!text.includes("data:"));
  const keys = new Set();
  JSON.parse(text, (key, value) => {
    keys.add(key);
    return value;
  });
  for (const key of ["id", "feedId", "categoryId"]) assert.ok(!keys.has(key), key);
  // An image is an address.
  assert.ok(text.includes(JSON.stringify(THUMBNAIL)));

  const backup = JSON.parse(text);
  assert.equal(backup.kiosque, "backup");
  assert.equal(backup.version, 1);
  assert.equal(backup.exportedAt, "2026-12-17T10:00:00.000Z");
  assert.deepEqual(backup.settings, { theme: "dark", colours: "presse" });
  // Only a saved article has its text in the file.
  assert.deepEqual(
    backup.articles.map((article) => [article.itemId, "html" in article, "fullHtml" in article]),
    [
      ["read", false, false],
      ["saved", true, true],
      ["read-and-saved", true, true],
      ["kept", true, true],
    ],
  );
});

test("a text that is not a Kiosque backup of version 1 gives null", async () => {
  const backup = JSON.parse(await backupOf(await source()));

  for (const text of [
    "",
    "not a file",
    '<opml version="2.0"><body/></opml>',
    "null",
    "[]",
    '"backup"',
    '{"feeds":[{"address":"https://example.org/1"}]}',
    JSON.stringify({ ...backup, kiosque: "other" }),
    JSON.stringify({ ...backup, version: 2 }),
  ])
    assert.equal(parseBackup(text), null, text);
});

// The articles of a backup file whose only saved article has these values.
const articlesOf = async (values) => {
  const backup = JSON.parse(await backupOf(await source()));
  const articles = backup.articles.map((article) =>
    article.itemId === "saved" ? { ...article, ...values } : article,
  );
  return parseBackup(JSON.stringify({ ...backup, articles })).articles;
};

test("the text of an article of a backup file passes the filter of a fetched article", async () => {
  const hostile =
    '<p onclick="steal()" style="position:fixed">Text</p><script>steal()</script>' +
    '<iframe src="https://evil.example/"></iframe><form action="https://evil.example/">' +
    '<input name="password"></form><style>body { display: none }</style>' +
    '<a href="javascript:steal()">link</a>';

  const articles = await articlesOf({ html: hostile, fullHtml: hostile });

  const saved = articles.find((article) => article.itemId === "saved");
  assert.equal(saved.html, "<p>Text</p><a>link</a>");
  assert.equal(saved.fullHtml, "<p>Text</p><a>link</a>");
});

test("an image of a backup file has its address at the relay, or it is removed", async () => {
  const articles = await articlesOf({
    image: "https://tracker.example/pixel.gif",
    html:
      `<img src="${FEED_IMAGE}"><img src="https://tracker.example/pixel.gif">` +
      '<img src="data:image/gif;base64,R0lGOD"><img src="/api/fetch?url=file%3A%2F%2F%2Fetc">',
  });

  const saved = articles.find((article) => article.itemId === "saved");
  assert.equal(saved.image, "/api/fetch?url=https%3A%2F%2Ftracker.example%2Fpixel.gif");
  assert.equal(
    saved.html,
    `<img src="${FEED_IMAGE}">` +
      '<img src="/api/fetch?url=https%3A%2F%2Ftracker.example%2Fpixel.gif">',
  );
  assert.equal((await articlesOf({ image: "javascript:steal()" })).find((a) => a.itemId === "saved").image, null);
});

test("an article of a backup file does not have a link that is not a web address", async () => {
  const articles = await articlesOf({ link: "javascript:steal()" });

  assert.equal(articles.find((article) => article.itemId === "saved").link, null);
});

test("the articles of an export are the same after the filter", async () => {
  const backup = JSON.parse(await backupOf(await source()));

  assert.deepEqual(parseBackup(JSON.stringify(backup)).articles, backup.articles);
});

test("the images of a backup are the thumbnail and the images of the text of each saved article, once each", () => {
  const images = savedImages({
    articles: [
      { saved: true, image: THUMBNAIL, html: `<img src="${FEED_IMAGE}">`, fullHtml: `<p><img src="${FEED_IMAGE}"><img src="${FULL_IMAGE}"></p>` },
      { saved: true, image: null, html: `<img src="${FULL_IMAGE}">`, fullHtml: null },
      { saved: false, image: "/api/fetch?url=https%3A%2F%2Fexample.org%2Fread.jpg" },
    ],
  });

  assert.deepEqual(images, [THUMBNAIL, FEED_IMAGE, FULL_IMAGE]);
});
