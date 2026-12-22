// The feeds as the home screen, the Feeds screen and the OPML file list them. `categories` has
// the categories in name order, each with its feeds in name order. A category without a feed is
// in the result. `uncategorised` has the other feeds in name order. `groups` is what a screen
// shows: the categories, then the uncategorised feeds as a group with the id null, when there
// is one.

const by = (key) => (a, b) => a[key].localeCompare(b[key]);

export const homeOf = (data) => {
  const feedsOf = (categoryId) =>
    data.feeds.filter((feed) => feed.categoryId === categoryId).sort(by("title"));
  const categories = [...data.categories]
    .sort(by("name"))
    .map((category) => ({ ...category, feeds: feedsOf(category.id) }));
  const uncategorised = feedsOf(null);
  const groups = uncategorised.length
    ? [...categories, { id: null, feeds: uncategorised }]
    : categories;
  return { categories, uncategorised, groups };
};
