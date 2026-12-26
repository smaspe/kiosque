// Node does not have IndexedDB. This import defines one, before db.js opens a database.
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { IDBFactory } from "fake-indexeddb";
import {
  addCategory,
  addFeed,
  addItems,
  deleteCategory,
  importFeeds,
  markAllRead,
  markUnread,
  moveFeed,
  openDatabase,
  placeFeed,
  readAll,
  readBody,
  removeExpired,
  removeFeed,
  renameCategory,
  renameFeed,
  restore,
  setFeedFetched,
  setFullText,
  setRead,
  setSaved,
} from "../public/js/db.js";
import { feedsOf } from "../public/js/model/home.js";

// Each test starts with an empty database.
let db;
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openDatabase();
});

const feedAt = (address, values) => ({
  address,
  title: "The Example",
  link: "https://example.org/",
  logo: null,
  categoryId: null,
  ...values,
});

// An item as `parseFeed` returns it.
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

// A feed with one article per item id. The result is the feed and its articles.
const feedWith = async (address, itemIds, values) => {
  const feed = await addFeed(db, feedAt(address, values));
  const articles = await addItems(db, feed.id, itemIds.map((id) => item(id)), FETCHED);
  return [feed, ...articles];
};

// The stored articles, as `{ itemId: value of the key }`.
const stored = async (key) =>
  Object.fromEntries((await readAll(db)).articles.map((article) => [article.itemId, article[key]]));

test("an empty database does not have any category, feed or article", async () => {
  assert.deepEqual(await readAll(db), { categories: [], feeds: [], articles: [] });
});

test("add a feed", async () => {
  const feed = await addFeed(db, {
    address: "https://example.org/rss",
    title: "The Example",
    link: "https://example.org/",
    logo: "https://example.org/logo.png",
    categoryId: null,
    // `parseFeed` returns the items with the feed. The stored feed does not contain them.
    items: [item("one")],
  });

  assert.deepEqual(feed, {
    id: 1,
    address: "https://example.org/rss",
    title: "The Example",
    link: "https://example.org/",
    logo: "https://example.org/logo.png",
    categoryId: null,
    position: null,
    failed: false,
  });
  assert.deepEqual(await readAll(db), { categories: [], feeds: [feed], articles: [] });
});

test("a feed is failed after a fetch that failed, until a fetch that answers", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss"));
  const other = await addFeed(db, feedAt("https://example.org/atom"));

  await setFeedFetched(db, feed.id, null);
  assert.deepEqual((await readAll(db)).feeds, [{ ...feed, failed: true }, other]);

  await setFeedFetched(db, feed.id, { link: null, logo: null });
  assert.deepEqual((await readAll(db)).feeds, [feed, other]);
});

test("a removed feed does not get a record again when its fetch ends", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss"));
  await removeFeed(db, feed.id);

  assert.equal(await setFeedFetched(db, feed.id, null), undefined);

  assert.deepEqual((await readAll(db)).feeds, []);
});

// What a fetch of a feed gives: the feed as `parseFeed` returns it, and the icon of its site.
const PARSED = {
  title: "Another name",
  link: "https://example.org/site/",
  logo: "https://example.org/logo.png",
  items: [],
};

test("a feed without a site link and without a logo gets them from a fetch, and keeps its title", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss", { link: null }));
  const stored = { ...feed, link: PARSED.link, logo: PARSED.logo };

  assert.deepEqual(await setFeedFetched(db, feed.id, PARSED), stored);
  assert.deepEqual((await readAll(db)).feeds, [stored]);

  // A fetch that fails does not remove them.
  await setFeedFetched(db, feed.id, null);
  assert.deepEqual((await readAll(db)).feeds, [{ ...stored, failed: true }]);
});

test("a fetch does not change the site link or the logo that a feed has", async () => {
  const withLogo = await addFeed(
    db,
    feedAt("https://example.org/rss", { link: null, logo: "https://example.org/mine.png" }),
  );
  const withLink = await addFeed(db, feedAt("https://example.org/atom"));

  await setFeedFetched(db, withLogo.id, PARSED);
  await setFeedFetched(db, withLink.id, PARSED);

  assert.deepEqual((await readAll(db)).feeds, [
    { ...withLogo, link: PARSED.link },
    { ...withLink, logo: PARSED.logo },
  ]);
});

test("a second feed with the same address is refused", async () => {
  const first = await addFeed(db, feedAt("https://example.org/rss"));
  const second = await addFeed(db, feedAt("https://example.org/rss", { title: "Another name" }));
  const other = await addFeed(db, feedAt("https://example.org/atom"));

  assert.equal(second, null);
  assert.deepEqual((await readAll(db)).feeds, [first, other]);
});

test("a new item becomes an unread article and its text", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss"));
  const added = await addItems(
    db,
    feed.id,
    [
      item("one", { image: "https://example.org/one.jpg" }),
      item("two", { date: null }),
    ],
    FETCHED,
  );

  assert.deepEqual(added, [
    {
      id: 1,
      feedId: feed.id,
      feedTitle: "The Example",
      itemId: "one",
      title: "Title of one",
      link: "https://example.org/one",
      date: Date.parse("2026-12-17T08:00:00Z"),
      image: "https://example.org/one.jpg",
      read: false,
      saved: false,
      fetchedAt: FETCHED,
    },
    {
      id: 2,
      feedId: feed.id,
      feedTitle: "The Example",
      itemId: "two",
      title: "Title of two",
      link: "https://example.org/two",
      date: null,
      image: null,
      read: false,
      saved: false,
      fetchedAt: FETCHED,
    },
  ]);
  // The articles do not contain their text.
  assert.deepEqual((await readAll(db)).articles, added);
  assert.deepEqual(await readBody(db, 1), { id: 1, html: "<p>Text of one</p>", fullHtml: null });
  assert.deepEqual(await readBody(db, 2), { id: 2, html: "<p>Text of two</p>", fullHtml: null });
});

test("a second fetch of an item does not add an article and does not change the stored one", async () => {
  const [feed, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);
  await setRead(db, one.id, true);
  await setSaved(db, two.id, true);
  await setFullText(db, one.id, "<p>Full text of one</p>");

  const added = await addItems(
    db,
    feed.id,
    [item("three"), item("one", { title: "A new title", html: "<p>A new text</p>" }), item("two")],
    FETCHED + 1000,
  );

  assert.deepEqual(
    added.map((article) => article.itemId),
    ["three"],
  );
  assert.deepEqual((await readAll(db)).articles, [
    { ...one, read: true },
    { ...two, saved: true },
    added[0],
  ]);
  assert.deepEqual(await readBody(db, one.id), {
    id: one.id,
    html: "<p>Text of one</p>",
    fullHtml: "<p>Full text of one</p>",
  });
});

test("an item that a feed contains twice becomes one article", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss"));
  const added = await addItems(db, feed.id, [item("one"), item("one")], FETCHED);

  assert.equal(added.length, 1);
  assert.equal((await readAll(db)).articles.length, 1);
});

test("two feeds can have an item with the same id", async () => {
  const [, first] = await feedWith("https://example.org/rss", ["one"]);
  const [, second] = await feedWith("https://example.org/atom", ["one"]);

  assert.deepEqual((await readAll(db)).articles, [first, second]);
});

test("the items of a removed feed do not become articles", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss"));
  await removeFeed(db, feed.id);

  assert.deepEqual(await addItems(db, feed.id, [item("one")], FETCHED), []);
  assert.deepEqual((await readAll(db)).articles, []);
});

test("remove a feed: its articles are deleted, and its saved articles stay without a feed", async () => {
  const [feed, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);
  const [other, three] = await feedWith("https://example.org/atom", ["three"]);
  await setSaved(db, two.id, true);

  await removeFeed(db, feed.id);

  assert.deepEqual(await readAll(db), {
    categories: [],
    feeds: [other],
    articles: [{ ...two, saved: true, feedId: null }, three],
  });
  assert.equal(await readBody(db, one.id), undefined);
  assert.equal((await readBody(db, two.id)).html, "<p>Text of two</p>");
  assert.equal((await readBody(db, three.id)).html, "<p>Text of three</p>");
});

test("two saved articles of removed feeds can have the same item id", async () => {
  for (const address of ["https://example.org/rss", "https://example.org/atom"]) {
    const [feed, one] = await feedWith(address, ["one"]);
    await setSaved(db, one.id, true);
    await removeFeed(db, feed.id);
  }

  assert.deepEqual(
    (await readAll(db)).articles.map((article) => [article.itemId, article.feedId]),
    [
      ["one", null],
      ["one", null],
    ],
  );
});

test("an article of a removed feed is deleted when it is not saved any more", async () => {
  const [feed, one] = await feedWith("https://example.org/rss", ["one"]);
  await setSaved(db, one.id, true);
  await removeFeed(db, feed.id);

  await setSaved(db, one.id, false);

  assert.deepEqual((await readAll(db)).articles, []);
  assert.equal(await readBody(db, one.id), undefined);
});

const DAY = 24 * 60 * 60 * 1000;

test("the cleanup deletes an article 30 days after its fetch, with its text, when the feed does not list it any more", async () => {
  const [feed, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);
  const [, three] = await feedWith("https://example.org/atom", ["three"]);
  await setFullText(db, one.id, "<p>Full text of one</p>");

  // One millisecond before the 30 days, the article stays.
  assert.deepEqual(await removeExpired(db, feed.id, ["two"], FETCHED + 30 * DAY - 1), []);
  assert.deepEqual((await readAll(db)).articles, [one, two, three]);

  const removed = await removeExpired(db, feed.id, ["two"], FETCHED + 30 * DAY);

  assert.deepEqual(removed, [
    { ...one, html: "<p>Text of one</p>", fullHtml: "<p>Full text of one</p>" },
  ]);
  assert.deepEqual((await readAll(db)).articles, [two, three]);
  assert.equal(await readBody(db, one.id), undefined);
  assert.equal((await readBody(db, two.id)).html, "<p>Text of two</p>");
});

test("the cleanup keeps a saved article, and a later fetch adds only the articles of new items", async () => {
  const [feed, , two] = await feedWith("https://example.org/rss", ["one", "two"]);
  await setSaved(db, two.id, true);
  const later = FETCHED + 31 * DAY;
  const added = await addItems(db, feed.id, [item("three")], later);

  const removed = await removeExpired(db, feed.id, ["three"], later);

  assert.deepEqual(
    removed.map((article) => article.itemId),
    ["one"],
  );
  assert.deepEqual((await readAll(db)).articles, [{ ...two, saved: true }, ...added]);
});

test("set and remove the flag Saved of an article that has a feed", async () => {
  const [, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);

  await setSaved(db, one.id, true);
  await setSaved(db, two.id, true);
  await setSaved(db, two.id, false);

  assert.deepEqual((await readAll(db)).articles, [{ ...one, saved: true }, two]);
  assert.equal((await readBody(db, two.id)).html, "<p>Text of two</p>");
});

test("set an article read and unread", async () => {
  const [, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);

  await setRead(db, one.id, true);
  await setRead(db, two.id, true);
  await setRead(db, two.id, false);

  assert.deepEqual((await readAll(db)).articles, [{ ...one, read: true }, two]);
});

test("a change of the flags of a deleted article does not do anything", async () => {
  const [feed, one] = await feedWith("https://example.org/rss", ["one"]);
  await removeFeed(db, feed.id);

  await setRead(db, one.id, true);
  await setSaved(db, one.id, true);
  assert.equal(await setSaved(db, one.id, false), undefined);

  assert.deepEqual((await readAll(db)).articles, []);
});

test("a change of a removed feed or of a deleted category does not do anything", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/rss"));
  const category = await addCategory(db, "News");
  await removeFeed(db, feed.id);
  await deleteCategory(db, category.id);

  await renameFeed(db, feed.id, "Another name");
  await moveFeed(db, feed.id, null);
  await renameCategory(db, category.id, "World");

  assert.deepEqual(await readAll(db), { categories: [], feeds: [], articles: [] });
});

test("a new category with the name of a stored category is the stored category", async () => {
  const category = await addCategory(db, "News");

  assert.deepEqual(await addCategory(db, "News"), category);

  assert.deepEqual((await readAll(db)).categories, [category]);
});

test("create and rename a category", async () => {
  const news = await addCategory(db, "News");
  const tech = await addCategory(db, "Tech");

  await renameCategory(db, tech.id, "Technology");

  assert.deepEqual(news, { id: 1, name: "News" });
  assert.deepEqual((await readAll(db)).categories, [news, { id: tech.id, name: "Technology" }]);
});

test("move a feed to a category and out of it", async () => {
  const news = await addCategory(db, "News");
  const feed = await addFeed(db, feedAt("https://example.org/rss"));

  await moveFeed(db, feed.id, news.id);
  assert.deepEqual((await readAll(db)).feeds, [{ ...feed, categoryId: news.id }]);

  await moveFeed(db, feed.id, null);
  assert.deepEqual((await readAll(db)).feeds, [feed]);
});

// The titles of the feeds of a category, in the order that a screen shows.
const titlesOf = async (categoryId) =>
  feedsOf((await readAll(db)).feeds, categoryId).map((feed) => feed.title);

test("place a feed in its category and in another one", async () => {
  const news = await addCategory(db, "News");
  const add = (title, categoryId) =>
    addFeed(db, feedAt(`https://example.org/${title}`, { title, categoryId }));
  const a = await add("a", news.id);
  await add("b", news.id);
  const c = await add("c", news.id);
  const d = await add("d", null);

  await placeFeed(db, c.id, news.id, 0);
  assert.deepEqual(await titlesOf(news.id), ["c", "a", "b"]);

  await placeFeed(db, c.id, news.id, 2);
  assert.deepEqual(await titlesOf(news.id), ["a", "b", "c"]);

  await placeFeed(db, d.id, news.id, 1);
  assert.deepEqual(await titlesOf(news.id), ["a", "d", "b", "c"]);
  assert.deepEqual(await titlesOf(null), []);

  // A new feed is the last one, and so is a feed that comes back without a place.
  await add("0", news.id);
  await moveFeed(db, a.id, null);
  await moveFeed(db, a.id, news.id);
  assert.deepEqual(await titlesOf(news.id), ["d", "b", "c", "0", "a"]);
});

test("place a feed that is removed: the category does not change", async () => {
  const feed = await addFeed(db, feedAt("https://example.org/1"));
  const other = await addFeed(db, feedAt("https://example.org/2"));
  await removeFeed(db, feed.id);

  await placeFeed(db, feed.id, null, 0);

  assert.deepEqual((await readAll(db)).feeds, [other]);
});

test("the feeds of a deleted category lose their positions, and the undo gives them back", async () => {
  const news = await addCategory(db, "News");
  const feed = await addFeed(db, feedAt("https://example.org/1", { categoryId: news.id }));
  await placeFeed(db, feed.id, news.id, 0);

  const deleted = await deleteCategory(db, news.id);
  assert.deepEqual((await readAll(db)).feeds, [feed].map((f) => ({ ...f, categoryId: null })));

  await restore(db, deleted);
  assert.deepEqual((await readAll(db)).feeds, [{ ...feed, position: 0 }]);
});

test("delete a category: its feeds become uncategorised", async () => {
  const news = await addCategory(db, "News");
  const tech = await addCategory(db, "Tech");
  const first = await addFeed(db, feedAt("https://example.org/1", { categoryId: news.id }));
  const second = await addFeed(db, feedAt("https://example.org/2", { categoryId: news.id }));
  const third = await addFeed(db, feedAt("https://example.org/3", { categoryId: tech.id }));

  await deleteCategory(db, news.id);

  assert.deepEqual(await readAll(db), {
    categories: [tech],
    feeds: [{ ...first, categoryId: null }, { ...second, categoryId: null }, third],
    articles: [],
  });
});

test("rename a feed: its articles get the new name", async () => {
  const [feed, one] = await feedWith("https://example.org/rss", ["one"]);
  const [other, two] = await feedWith("https://example.org/atom", ["two"]);

  await renameFeed(db, feed.id, "A new name");

  assert.deepEqual(await readAll(db), {
    categories: [],
    feeds: [{ ...feed, title: "A new name" }, other],
    articles: [{ ...one, feedTitle: "A new name" }, two],
  });
});

// Two categories. "News" has two feeds, "Tech" has one, and one feed is uncategorised. A saved
// article of a removed feed is unread.
const lists = async () => {
  const news = await addCategory(db, "News");
  const tech = await addCategory(db, "Tech");
  const [first] = await feedWith("https://example.org/1", ["a", "b"], { categoryId: news.id });
  await feedWith("https://example.org/2", ["c"], { categoryId: news.id });
  await feedWith("https://example.org/3", ["d"], { categoryId: tech.id });
  await feedWith("https://example.org/4", ["e"]);
  const [removed, kept] = await feedWith("https://example.org/5", ["kept"]);
  await setSaved(db, kept.id, true);
  await removeFeed(db, removed.id);
  return { news, first };
};

test("mark all read in a feed", async () => {
  const { first } = await lists();

  await markAllRead(db, { kind:"feed", id: first.id });

  assert.deepEqual(await stored("read"), {
    a: true,
    b: true,
    c: false,
    d: false,
    e: false,
    kept: false,
  });
});

test("mark all read in a category", async () => {
  const { news } = await lists();

  await markAllRead(db, { kind:"category", id: news.id });

  assert.deepEqual(await stored("read"), {
    a: true,
    b: true,
    c: true,
    d: false,
    e: false,
    kept: false,
  });
});

test("mark all read in the list of every feed", async () => {
  await lists();

  await markAllRead(db, { kind:"all" });

  // The list does not contain the saved article of the removed feed.
  assert.deepEqual(await stored("read"), {
    a: true,
    b: true,
    c: true,
    d: true,
    e: true,
    kept: false,
  });
});

test("the undo of mark all read: the articles that were unread are unread again", async () => {
  const [feed, one, two, three] = await feedWith("https://example.org/rss", ["one", "two", "three"]);
  await setRead(db, one.id, true);

  const marked = await markAllRead(db, { kind:"feed", id: feed.id });
  assert.deepEqual(marked, [two.id, three.id]);

  // An article that is deleted since then does not get a record again.
  await removeExpired(db, feed.id, ["one", "two"], FETCHED + 30 * DAY);
  await markUnread(db, marked);

  assert.deepEqual(await stored("read"), { one: true, two: false });
});

test("the undo of remove a feed: the feed, its articles and their text are stored again", async () => {
  const [feed, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);
  await feedWith("https://example.org/atom", ["three"]);
  await setSaved(db, two.id, true);
  await setFullText(db, one.id, "<p>Full text of one</p>");
  const before = await readAll(db);

  await restore(db, await removeFeed(db, feed.id));

  assert.deepEqual(await readAll(db), before);
  assert.deepEqual(await readBody(db, one.id), {
    id: one.id,
    html: "<p>Text of one</p>",
    fullHtml: "<p>Full text of one</p>",
  });
});

test("the undo of delete a category: the category has its feeds again", async () => {
  const news = await addCategory(db, "News");
  await addFeed(db, feedAt("https://example.org/1", { categoryId: news.id }));
  await addFeed(db, feedAt("https://example.org/2"));
  const before = await readAll(db);

  await restore(db, await deleteCategory(db, news.id));

  assert.deepEqual(await readAll(db), before);
});

test("the undo of the unsave that deletes an article: the article and its text are stored again", async () => {
  const [feed, one] = await feedWith("https://example.org/rss", ["one"]);
  await setSaved(db, one.id, true);
  await removeFeed(db, feed.id);
  const before = await readAll(db);

  await restore(db, await setSaved(db, one.id, false));

  assert.deepEqual(await readAll(db), before);
  assert.equal((await readBody(db, one.id)).html, "<p>Text of one</p>");
});

test("a save or an unsave that does not delete does not give anything to restore", async () => {
  const [, one] = await feedWith("https://example.org/rss", ["one"]);

  assert.equal(await setSaved(db, one.id, true), undefined);
  assert.equal(await setSaved(db, one.id, false), undefined);
});

test("store the full text of an article", async () => {
  const [, one, two] = await feedWith("https://example.org/rss", ["one", "two"]);

  await setFullText(db, one.id, "<p>Full text of one</p>");

  assert.deepEqual(await readBody(db, one.id), {
    id: one.id,
    html: "<p>Text of one</p>",
    fullHtml: "<p>Full text of one</p>",
  });
  assert.equal((await readBody(db, two.id)).fullHtml, null);
});

test("the full text of a deleted article is not stored", async () => {
  const [feed, one] = await feedWith("https://example.org/rss", ["one"]);
  await removeFeed(db, feed.id);

  await setFullText(db, one.id, "<p>Full text of one</p>");

  assert.equal(await readBody(db, one.id), undefined);
});

// A feed as `parseOpml` returns it.
const outline = (address, category) => ({
  address,
  title: `Feed at ${address}`,
  link: null,
  category,
});

test("import the feeds of an OPML file: each new name of a category becomes one category", async () => {
  const counts = await importFeeds(db, [
    outline("https://example.org/1", "News"),
    outline("https://example.org/2", "Tech"),
    outline("https://example.org/3", "News"),
  ]);

  assert.deepEqual(counts, { added: 3, known: 0 });
  const { categories, feeds } = await readAll(db);
  assert.deepEqual(categories, [
    { id: 1, name: "News" },
    { id: 2, name: "Tech" },
  ]);
  assert.deepEqual(feeds, [
    {
      id: 1,
      address: "https://example.org/1",
      title: "Feed at https://example.org/1",
      link: null,
      logo: null,
      categoryId: 1,
      position: null,
      failed: false,
    },
    {
      id: 2,
      address: "https://example.org/2",
      title: "Feed at https://example.org/2",
      link: null,
      logo: null,
      categoryId: 2,
      position: null,
      failed: false,
    },
    {
      id: 3,
      address: "https://example.org/3",
      title: "Feed at https://example.org/3",
      link: null,
      logo: null,
      categoryId: 1,
      position: null,
      failed: false,
    },
  ]);
});

test("import the feeds of an OPML file: a feed goes into the category that has the name", async () => {
  const news = await addCategory(db, "News");

  await importFeeds(db, [outline("https://example.org/1", "News")]);

  const { categories, feeds } = await readAll(db);
  assert.deepEqual(categories, [news]);
  assert.equal(feeds[0].categoryId, news.id);
});

test("import the feeds of an OPML file: a feed that the app has is skipped and keeps its category", async () => {
  const news = await addCategory(db, "News");
  const [known, one] = await feedWith("https://example.org/1", ["one"], { categoryId: news.id });

  const counts = await importFeeds(db, [
    outline("https://example.org/1", "Tech"),
    outline("https://example.org/2", "Sport"),
  ]);

  assert.deepEqual(counts, { added: 1, known: 1 });
  const { categories, feeds, articles } = await readAll(db);
  // The category of a skipped feed is not created.
  assert.deepEqual(
    categories.map((category) => category.name),
    ["News", "Sport"],
  );
  assert.deepEqual(feeds[0], known);
  assert.equal(feeds[1].categoryId, categories[1].id);
  assert.deepEqual(articles, [one]);
});

test("import the feeds of an OPML file: a feed without a category is uncategorised", async () => {
  await importFeeds(db, [outline("https://example.org/1", null), outline("https://example.org/2", "")]);

  const { categories, feeds } = await readAll(db);
  assert.deepEqual(categories, []);
  assert.deepEqual(
    feeds.map((feed) => feed.categoryId),
    [null, null],
  );
});

test("the data stays when the database opens again", async () => {
  const [feed, one] = await feedWith("https://example.org/rss", ["one"]);
  db.close();

  assert.deepEqual(await readAll(await openDatabase()), {
    categories: [],
    feeds: [feed],
    articles: [one],
  });
});
