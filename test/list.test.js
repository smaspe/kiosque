import assert from "node:assert/strict";
import { test } from "node:test";
import { articlesOf, nextArticle, savedCount, unreadCount } from "../public/js/model/list.js";

const HOUR = 3600 * 1000;
const NOON = Date.parse("2026-12-17T12:00:00Z");

// An unread article of this feed. Its date is `hours` hours before noon.
const article = (id, feedId, hours, values) => ({
  id,
  feedId,
  date: NOON - hours * HOUR,
  fetchedAt: NOON,
  read: false,
  saved: false,
  ...values,
});

// The category 1 has the feeds 11 and 12. The category 2 has the feed 21. The feed 31 is
// uncategorised. The article 7 is a saved article of a removed feed.
const data = {
  feeds: [
    { id: 11, categoryId: 1 },
    { id: 12, categoryId: 1 },
    { id: 21, categoryId: 2 },
    { id: 31, categoryId: null },
  ],
  articles: [
    article(1, 11, 5),
    article(2, 11, 1, { read: true }),
    article(3, 12, 3, { saved: true }),
    article(4, 21, 2),
    article(5, 21, 6, { read: true, saved: true }),
    article(6, 31, 4),
    article(7, null, 0, { saved: true }),
  ],
};

const ids = (articles) => articles.map(({ id }) => id);

test("the list of a feed, newest first", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "feed", id: 11 }, false)), [2, 1]);
});

test("the list of a category contains the articles of its feeds", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "category", id: 1 }, false)), [2, 3, 1]);
});

test("the list of the category null contains the articles of the uncategorised feeds", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "category", id: null }, false)), [6]);
});

test("the list all contains the articles of every feed, not those of a removed feed", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "all" }, false)), [2, 4, 3, 6, 1, 5]);
});

test("the list saved contains every saved article", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "saved" }, false)), [7, 3, 5]);
});

test("the filter unread only", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "all" }, true)), [4, 3, 6, 1]);
  assert.deepEqual(ids(articlesOf(data, { kind: "feed", id: 11 }, true)), [1]);
  assert.deepEqual(ids(articlesOf(data, { kind: "category", id: 2 }, true)), [4]);
  assert.deepEqual(ids(articlesOf(data, { kind: "saved" }, true)), [7, 3]);
});

test("an unread only list still shows a read article that it keeps, at its place", () => {
  assert.deepEqual(ids(articlesOf(data, { kind: "all" }, true, { 2: true })), [2, 4, 3, 6, 1]);
  // An article of another list is not in the list.
  assert.deepEqual(ids(articlesOf(data, { kind: "feed", id: 11 }, true, { 5: true })), [1]);
});

test("a list does not change the order of the stored articles", () => {
  const before = ids(data.articles);

  articlesOf(data, { kind: "all" }, false);

  assert.deepEqual(ids(data.articles), before);
});

test("an article without a date uses the time of its fetch", () => {
  const articles = [
    article(1, 11, 2),
    article(2, 11, 0, { date: null, fetchedAt: NOON - HOUR }),
    article(3, 11, 0, { date: null, fetchedAt: NOON - 3 * HOUR }),
  ];

  assert.deepEqual(ids(articlesOf({ feeds: [], articles }, { kind: "feed", id: 11 }, false)), [
    2, 1, 3,
  ]);
});

test("two articles of the same time are in the order in which the app stored them", () => {
  const articles = [article(3, 11, 1), article(1, 11, 1), article(2, 11, 1)];

  assert.deepEqual(
    ids(articlesOf({ feeds: [], articles }, { kind: "feed", id: 11 }, false)),
    [1, 2, 3],
  );
});

test("the unread count of a feed", () => {
  assert.equal(unreadCount(data, { kind: "feed", id: 11 }), 1);
  assert.equal(unreadCount(data, { kind: "feed", id: 21 }), 1);
});

test("the unread count of a category", () => {
  assert.equal(unreadCount(data, { kind: "category", id: 1 }), 2);
  assert.equal(unreadCount(data, { kind: "category", id: 2 }), 1);
});

test("the unread count of the uncategorised feeds", () => {
  assert.equal(unreadCount(data, { kind: "category", id: null }), 1);
});

test("the unread count in total does not contain the saved article of a removed feed", () => {
  assert.equal(unreadCount(data, { kind: "all" }), 4);
});

test("the count of saved articles contains the read ones and those of a removed feed", () => {
  assert.equal(savedCount(data), 3);
});

test("the next article is the one that the list shows after it", () => {
  const [first, second] = articlesOf(data, { kind: "category", id: 1 }, false);

  assert.equal(nextArticle(data, { kind: "category", id: 1 }, false, first), second);
  assert.equal(nextArticle(data, { kind: "all" }, false, data.articles[2]).id, 6);
});

test("the last article of a list does not have a next article", () => {
  assert.equal(nextArticle(data, { kind: "feed", id: 11 }, false, data.articles[0]), null);
});

test("the next article of an unread only list is the next unread one", () => {
  // The article 2 is read, so the list does not contain it. The article 5 is read too.
  assert.equal(nextArticle(data, { kind: "all" }, true, data.articles[1]).id, 4);
  assert.equal(nextArticle(data, { kind: "all" }, true, data.articles[0]), null);
});

test("the next article of two articles of the same time", () => {
  const articles = [article(1, 11, 1), article(2, 11, 1), article(3, 11, 1)];
  const list = { kind: "feed", id: 11 };

  assert.equal(nextArticle({ feeds: [], articles }, list, false, articles[0]).id, 2);
  assert.equal(nextArticle({ feeds: [], articles }, list, false, articles[1]).id, 3);
  assert.equal(nextArticle({ feeds: [], articles }, list, false, articles[2]), null);
});
