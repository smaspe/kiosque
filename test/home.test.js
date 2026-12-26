import assert from "node:assert/strict";
import { test } from "node:test";
import { homeOf } from "../public/js/model/home.js";

const feed = (id, title, categoryId) => ({ id, title, categoryId });

test("the categories in name order, each with its feeds in name order, then the uncategorised feeds", () => {
  const { categories, uncategorised, groups } = homeOf({
    categories: [
      { id: 1, name: "Tech" },
      { id: 2, name: "news" },
      { id: 3, name: "Vancouver" },
    ],
    feeds: [
      feed(11, "xkcd", null),
      feed(12, "The Local", 2),
      feed(13, "Ars Technica", 1),
      feed(14, "franceinfo", 2),
      feed(15, "A blog", null),
      feed(16, "France 24", 2),
    ],
  });

  assert.deepEqual(categories, [
    {
      id: 2,
      name: "news",
      feeds: [feed(16, "France 24", 2), feed(14, "franceinfo", 2), feed(12, "The Local", 2)],
    },
    { id: 1, name: "Tech", feeds: [feed(13, "Ars Technica", 1)] },
    // A category without a feed is in the result.
    { id: 3, name: "Vancouver", feeds: [] },
  ]);
  assert.deepEqual(uncategorised, [feed(15, "A blog", null), feed(11, "xkcd", null)]);
  assert.deepEqual(groups, [...categories, { id: null, feeds: uncategorised }]);
});

test("the feeds that have a position are first, then the other feeds in name order", () => {
  const placed = (id, title, position) => ({ ...feed(id, title, 1), position });
  const { categories } = homeOf({
    categories: [{ id: 1, name: "News" }],
    feeds: [
      placed(11, "A", null),
      placed(12, "B", 1),
      // A record without the field.
      feed(13, "0", 1),
      placed(14, "C", 0),
    ],
  });

  assert.deepEqual(
    categories[0].feeds.map(({ title }) => title),
    ["C", "B", "0", "A"],
  );
});

test("the groups do not have the uncategorised group when each feed has a category", () => {
  const { categories, groups } = homeOf({
    categories: [{ id: 1, name: "Tech" }],
    feeds: [feed(11, "xkcd", 1)],
  });

  assert.deepEqual(groups, categories);
});

test("the result does not change the order of the stored categories and feeds", () => {
  const categories = [
    { id: 1, name: "Tech" },
    { id: 2, name: "News" },
  ];
  const feeds = [feed(11, "xkcd", null), feed(12, "A blog", null)];

  homeOf({ categories, feeds });

  assert.deepEqual(categories, [
    { id: 1, name: "Tech" },
    { id: 2, name: "News" },
  ]);
  assert.deepEqual(feeds, [feed(11, "xkcd", null), feed(12, "A blog", null)]);
});

test("an app without a feed", () => {
  assert.deepEqual(homeOf({ categories: [], feeds: [] }), {
    categories: [],
    uncategorised: [],
    groups: [],
  });
});
