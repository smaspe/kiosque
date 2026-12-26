// The data of the app, in IndexedDB. An id is a number that IndexedDB generates.
//
//   categories  { id, name }
//   feeds       { id, address, title, link, logo, categoryId, position, failed }
//   articles    { id, feedId, feedTitle, itemId, title, link, date, image, read, saved,
//                 fetchedAt }
//   bodies      { id, html, fullHtml }
//
// The `categoryId` of an uncategorised feed is null. The `position` of a feed is its place in
// its category, and model/home.js sorts by it. A feed that the user did not place has the
// position null, or does not have the field. A feed is `failed` when its last fetch did not give
// a feed. The `itemId` of an article is the id of its item in the feed. The `feedTitle`
// of an article is a copy of the name of its feed, and the `feedId` of a saved article whose
// feed is removed is null. A body has the id of its article: `html` is the text from the feed,
// and `fullHtml` is the extracted article, or null. The text is in its own store, so a read of
// every article does not load every text.

import { feedsOf } from "./model/home.js";
import { articlesOf } from "./model/list.js";

export const openDatabase = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open("kiosque", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("categories", { keyPath: "id", autoIncrement: true });
      const feeds = db.createObjectStore("feeds", { keyPath: "id", autoIncrement: true });
      feeds.createIndex("address", "address", { unique: true });
      feeds.createIndex("categoryId", "categoryId");
      const articles = db.createObjectStore("articles", { keyPath: "id", autoIncrement: true });
      articles.createIndex("feedId", "feedId");
      // An index does not contain a record whose `feedId` is null, so two saved articles of
      // removed feeds can have the same `itemId`.
      articles.createIndex("item", ["feedId", "itemId"], { unique: true });
      db.createObjectStore("bodies", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

// One transaction over the stores with these names. `work` receives the stores. The result is
// the result of `work`, when every change is stored. A request that fails aborts the
// transaction: no change is stored, and the error is the error of the request.
const transaction = (db, names, mode, work) =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    const result = work(...names.map((name) => tx.objectStore(name)));
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
  });

const resultOf = (request) =>
  new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
  });

// The id of the new record, or null when a unique index refuses the record. A refusal does not
// abort the transaction.
const add = (store, record) =>
  new Promise((resolve) => {
    const request = store.add(record);
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      if (request.error.name !== "ConstraintError") return;
      event.preventDefault();
      resolve(null);
    };
  });

// The record with this key gets these values. A key without a record does not get one: another
// tab or the cleanup can delete a record that the page still shows.
const change = async (store, key, values) => {
  const record = await resultOf(store.get(key));
  if (record) store.put({ ...record, ...values });
};

// The articles do not contain their text.
export const readAll = (db) =>
  transaction(
    db,
    ["categories", "feeds", "articles"],
    "readonly",
    async (categories, feeds, articles) => ({
      categories: await resultOf(categories.getAll()),
      feeds: await resultOf(feeds.getAll()),
      articles: await resultOf(articles.getAll()),
    }),
  );

// The result is the category with this name: the stored one, or else a new one.
export const addCategory = (db, name) =>
  transaction(db, ["categories"], "readwrite", async (categories) => {
    const stored = (await resultOf(categories.getAll())).find((other) => other.name === name);
    return stored ?? { id: await add(categories, { name }), name };
  });

export const renameCategory = (db, categoryId, name) =>
  transaction(db, ["categories"], "readwrite", (categories) =>
    change(categories, categoryId, { name }),
  );

// The feeds of a deleted category become uncategorised, without a position. The result is for
// `restore`.
export const deleteCategory = (db, categoryId) =>
  transaction(db, ["categories", "feeds"], "readwrite", async (categories, feeds) => {
    const before = {
      categories: [await resultOf(categories.get(categoryId))],
      feeds: await resultOf(feeds.index("categoryId").getAll(categoryId)),
    };
    categories.delete(categoryId);
    for (const feed of before.feeds) feeds.put({ ...feed, categoryId: null, position: null });
    return before;
  });

// The undo of an action that deletes. `records` is the result of that action: per name of a
// store, the records that the action deleted or changed, as they were before it. Each record
// is stored again, with its id.
export const restore = (db, records) =>
  transaction(db, Object.keys(records), "readwrite", (...stores) => {
    for (const [index, list] of Object.values(records).entries())
      for (const record of list) stores[index].put(record);
  });

// The result is the new feed, or null when the app already has a feed with this address.
export const addFeed = (db, { address, title, link, logo, categoryId }) =>
  transaction(db, ["feeds"], "readwrite", async (feeds) => {
    const feed = { address, title, link, logo, categoryId, position: null, failed: false };
    const id = await add(feeds, feed);
    return id && { ...feed, id };
  });

// What one fetch of a feed gave. `fetched` is the feed as `parseFeed` returns it, and its `logo`
// is the icon of its site or null. `fetched` is null when the fetch did not give a feed: the
// feed is failed. A feed without a site link gets the link of `fetched`, and a feed without a
// logo gets its logo. A link or a logo that the feed has does not change. The title does not
// change: the user can rename a feed. The result is the stored feed. A feed that is removed
// since the start of the fetch does not get a record again, and the result is undefined.
export const setFeedFetched = (db, feedId, fetched) =>
  transaction(db, ["feeds"], "readwrite", async (feeds) => {
    const feed = await resultOf(feeds.get(feedId));
    if (!feed) return;
    const stored = fetched
      ? { ...feed, failed: false, link: feed.link ?? fetched.link, logo: feed.logo ?? fetched.logo }
      : { ...feed, failed: true };
    feeds.put(stored);
    return stored;
  });

// The articles of the feed show its new name.
export const renameFeed = (db, feedId, title) =>
  transaction(db, ["feeds", "articles"], "readwrite", async (feeds, articles) => {
    await change(feeds, feedId, { title });
    for (const article of await resultOf(articles.index("feedId").getAll(feedId)))
      articles.put({ ...article, feedTitle: title });
  });

// The category `null` is "uncategorised". The feed does not have a position in its new category.
export const moveFeed = (db, feedId, categoryId) =>
  transaction(db, ["feeds"], "readwrite", (feeds) =>
    change(feeds, feedId, { categoryId, position: null }),
  );

// The feed goes to the place `index` of the category, which can be the category that it has.
// Each feed of that category gets a position, so the category keeps the order that the user
// sees.
export const placeFeed = (db, feedId, categoryId, index) =>
  transaction(db, ["feeds"], "readwrite", async (feeds) => {
    const stored = await resultOf(feeds.getAll());
    const placed = stored.find((feed) => feed.id === feedId);
    if (!placed) return;
    const order = feedsOf(stored, categoryId).filter((feed) => feed !== placed);
    order.splice(index, 0, placed);
    for (const [position, feed] of order.entries()) feeds.put({ ...feed, categoryId, position });
  });

// The articles of a removed feed are deleted with their text. A saved article stays, with the
// name of the feed and without a feed. The result is for `restore`.
export const removeFeed = (db, feedId) =>
  transaction(db, ["feeds", "articles", "bodies"], "readwrite", async (feeds, articles, bodies) => {
    const before = {
      feeds: [await resultOf(feeds.get(feedId))],
      articles: await resultOf(articles.index("feedId").getAll(feedId)),
      bodies: [],
    };
    feeds.delete(feedId);
    for (const article of before.articles) {
      if (article.saved) {
        articles.put({ ...article, feedId: null });
      } else {
        before.bodies.push(await resultOf(bodies.get(article.id)));
        articles.delete(article.id);
        bodies.delete(article.id);
      }
    }
    return before;
  });

// The items of one fetch of a feed. A new item becomes an unread article and its text. An item
// that the feed already has does not change the stored article: the unique index on the feed
// and the item refuses it. A feed that is removed since the start of the fetch does not get
// any article. The result is the new articles.
export const addItems = (db, feedId, items, fetchedAt) =>
  transaction(db, ["feeds", "articles", "bodies"], "readwrite", async (feeds, articles, bodies) => {
    const feed = await resultOf(feeds.get(feedId));
    if (!feed) return [];
    const added = [];
    for (const { id: itemId, title, link, date, image, html } of items) {
      const article = {
        feedId,
        feedTitle: feed.title,
        itemId,
        title,
        link,
        date,
        image,
        read: false,
        saved: false,
        fetchedAt,
      };
      const id = await add(articles, article);
      if (!id) continue;
      bodies.add({ id, html, fullHtml: null });
      added.push({ ...article, id });
    }
    return added;
  });

// The app keeps an article for this time after its fetch: 30 days.
const ARTICLE_LIFE = 30 * 24 * 60 * 60 * 1000;

// The cleanup of a feed, after a fetch that gave its items: `itemIds` is the id of each item.
// An article of the feed is deleted with its text when its fetch is 30 days old or more at the
// time `now`. A saved article stays. An article that the feed still lists stays too: without
// its record, the next fetch adds the item again as a new, unread article. The result is the
// deleted articles, each with the `html` and the `fullHtml` of its text.
export const removeExpired = (db, feedId, itemIds, now) =>
  transaction(db, ["articles", "bodies"], "readwrite", async (articles, bodies) => {
    const listed = new Set(itemIds);
    const removed = [];
    for (const article of await resultOf(articles.index("feedId").getAll(feedId))) {
      if (article.saved || listed.has(article.itemId)) continue;
      if (now - article.fetchedAt < ARTICLE_LIFE) continue;
      const { html, fullHtml } = await resultOf(bodies.get(article.id));
      articles.delete(article.id);
      bodies.delete(article.id);
      removed.push({ ...article, html, fullHtml });
    }
    return removed;
  });

export const setRead = (db, articleId, read) =>
  transaction(db, ["articles"], "readwrite", (articles) => change(articles, articleId, { read }));

// A saved article whose feed is removed is in the list "Saved" only. Without the flag, no
// list shows it, so it is deleted with its text. The result of a call that deletes is for
// `restore`, and the result of every other call is undefined.
export const setSaved = (db, articleId, saved) =>
  transaction(db, ["articles", "bodies"], "readwrite", async (articles, bodies) => {
    const article = await resultOf(articles.get(articleId));
    if (!article) return;
    if (saved || article.feedId !== null) {
      articles.put({ ...article, saved });
      return;
    }
    const before = { articles: [article], bodies: [await resultOf(bodies.get(articleId))] };
    articles.delete(articleId);
    bodies.delete(articleId);
    return before;
  });

// Each article of the list becomes read. The list is a list of model/list.js. The result is
// the id of each article that was unread.
export const markAllRead = (db, list) =>
  transaction(db, ["feeds", "articles"], "readwrite", async (feeds, articles) => {
    const data = {
      feeds: await resultOf(feeds.getAll()),
      articles: await resultOf(articles.getAll()),
    };
    const unread = articlesOf(data, list, true);
    for (const article of unread) articles.put({ ...article, read: true });
    return unread.map((article) => article.id);
  });

// The undo of `markAllRead`: each of these articles becomes unread. An article that is deleted
// since then does not get a record again.
export const markUnread = (db, articleIds) =>
  transaction(db, ["articles"], "readwrite", async (articles) => {
    for (const id of articleIds) {
      const article = await resultOf(articles.get(id));
      if (article) articles.put({ ...article, read: false });
    }
  });

// The text of an article: `{ id, html, fullHtml }`.
export const readBody = (db, articleId) =>
  transaction(db, ["bodies"], "readonly", (bodies) => resultOf(bodies.get(articleId)));

// An article that is deleted since the start of the fetch does not get a text again.
export const setFullText = (db, articleId, fullHtml) =>
  transaction(db, ["bodies"], "readwrite", async (bodies) => {
    const body = await resultOf(bodies.get(articleId));
    if (body) bodies.put({ ...body, fullHtml });
  });

// The feeds of a file, inside a transaction on the stores `categories` and `feeds`. A feed of
// `list` has the name of its category in `category`: null or an empty name is "uncategorised".
// A feed whose address the app has is skipped: the stored feed and its category do not change.
// A new feed goes into the category with the name. The app gets a category for each name of
// `names` and for the name of each new feed, unless it has a category with that name. The
// result is the id of each feed by its address, the number of new feeds in `added`, and the
// number of skipped feeds in `known`.
const addByName = async (categories, feeds, names, list) => {
  const categoryIds = new Map(
    (await resultOf(categories.getAll())).map(({ id, name }) => [name, id]),
  );
  const categoryId = async (name) => {
    if (!categoryIds.has(name)) categoryIds.set(name, await add(categories, { name }));
    return categoryIds.get(name);
  };
  for (const name of names) await categoryId(name);
  const feedIds = new Map((await resultOf(feeds.getAll())).map(({ id, address }) => [address, id]));
  let added = 0;
  for (const { address, title, link, logo = null, category, position = null } of list) {
    if (feedIds.has(address)) continue;
    const feed = {
      address,
      title,
      link,
      logo,
      categoryId: category ? await categoryId(category) : null,
      position,
      failed: false,
    };
    feedIds.set(address, await add(feeds, feed));
    added++;
  }
  return { feedIds, added, known: list.length - added };
};

// The feeds of an OPML file, as `parseOpml` returns them. The result is `{ added, known }`: the
// number of new feeds, and the number of feeds that the app had.
export const importFeeds = (db, list) =>
  transaction(db, ["categories", "feeds"], "readwrite", async (categories, feeds) => {
    const { added, known } = await addByName(categories, feeds, [], list);
    return { added, known };
  });

// What a backup file contains: the records of `readAll`, and in `bodies` the text of each saved
// article.
export const readBackup = (db) =>
  transaction(
    db,
    ["categories", "feeds", "articles", "bodies"],
    "readonly",
    async (categories, feeds, articles, bodies) => {
      const data = {
        categories: await resultOf(categories.getAll()),
        feeds: await resultOf(feeds.getAll()),
        articles: await resultOf(articles.getAll()),
        bodies: [],
      };
      for (const article of data.articles)
        if (article.saved) data.bodies.push(await resultOf(bodies.get(article.id)));
      return data;
    },
  );

// The content of a backup file, as backup.js describes it. The import adds what the app does
// not have, and does not change what the app has. A category is the same when it has the same
// name, and a feed when it has the same address. An article is the same when it has the same
// feed and the same item: the unique index refuses it. An article without a feed is the same
// as an article without a feed that the app had with the same item. An article that is not
// saved does not have its text in the file, so it gets an empty text. The result is
// `{ added, known, articles }`: the number of new feeds, the number of feeds that the app had,
// and the number of new articles.
export const importBackup = (db, backup) =>
  transaction(
    db,
    ["categories", "feeds", "articles", "bodies"],
    "readwrite",
    async (categories, feeds, articles, bodies) => {
      const { feedIds, added, known } = await addByName(
        categories,
        feeds,
        backup.categories,
        backup.feeds,
      );
      const withoutFeed = new Set(
        (await resultOf(articles.getAll()))
          .filter((article) => article.feedId === null)
          .map((article) => article.itemId),
      );
      let count = 0;
      for (const { feed, html = "", fullHtml = null, ...article } of backup.articles) {
        if (feed === null && withoutFeed.has(article.itemId)) continue;
        const id = await add(articles, { feedId: feed && feedIds.get(feed), ...article });
        if (!id) continue;
        bodies.add({ id, html, fullHtml });
        count++;
      }
      return { added, known, articles: count };
    },
  );
