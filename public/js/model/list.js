// The lists of articles and their counts. `data` contains the arrays `feeds` and `articles`. A
// list is `{ kind, id }`. The kind is "all", "saved", "category" with the id of a category, or
// "feed" with the id of a feed. An id is a number. The category `null` is the list of the
// uncategorised feeds.

// The test that an article is in the list. A saved article of a removed feed does not have a
// feed, so it is in "saved" only.
const inList = ({ feeds }, { kind, id }) => {
  if (kind === "saved") return (article) => article.saved;
  if (kind === "feed") return (article) => article.feedId === id;
  if (kind === "category") {
    const feedIds = new Set(feeds.filter((feed) => feed.categoryId === id).map((feed) => feed.id));
    return (article) => feedIds.has(article.feedId);
  }
  return (article) => article.feedId !== null;
};

// The newest article is first. An article without a date uses the time of its fetch. Two
// articles of the same time are in the order in which the app stored them.
const byNewest = (a, b) => (b.date ?? b.fetchedAt) - (a.date ?? a.fetchedAt) || a.id - b.id;

// `kept` has the id of an article as a key when an "unread only" list still shows that article
// after it became read.
const filtered = (data, list, unreadOnly, kept = {}) =>
  data.articles
    .filter(inList(data, list))
    .filter((article) => !unreadOnly || !article.read || kept[article.id]);

export const articlesOf = (data, list, unreadOnly, kept) =>
  filtered(data, list, unreadOnly, kept).sort(byNewest);

export const unreadCount = (data, list) => filtered(data, list, true).length;

export const savedCount = (data) => filtered(data, { kind: "saved" }, false).length;

// The article that the list shows after `article`, or null at the end of the list. `article`
// does not have to be in the list: an open article is read, so an "unread only" list does not
// contain it.
export const nextArticle = (data, list, unreadOnly, article) =>
  articlesOf(data, list, unreadOnly).find((other) => byNewest(article, other) < 0) ?? null;
