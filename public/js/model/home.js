// The feeds as the home screen, the Feeds screen and the OPML file list them. `categories` has
// the categories in name order, each with its feeds in the order of `feedsOf`. A category
// without a feed is in the result. `uncategorised` has the other feeds. `groups` is what a
// screen shows: the categories, then the uncategorised feeds as a group with the id null, when
// there is one.

const by = (key) => (a, b) => a[key].localeCompare(b[key]);
const byTitle = by("title");

// The feeds of a category, or the uncategorised feeds when the id is null. The feeds that have
// a position are first, in the order of their positions. The other feeds come after, in name
// order.
export const feedsOf = (feeds, categoryId) =>
  feeds
    .filter((feed) => feed.categoryId === categoryId)
    // Without any position, the difference is NaN, and the names decide.
    .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || byTitle(a, b));

export const homeOf = (data) => {
  const categories = [...data.categories]
    .sort(by("name"))
    .map((category) => ({ ...category, feeds: feedsOf(data.feeds, category.id) }));
  const uncategorised = feedsOf(data.feeds, null);
  const groups = uncategorised.length
    ? [...categories, { id: null, feeds: uncategorised }]
    : categories;
  return { categories, uncategorised, groups };
};
