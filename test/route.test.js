import assert from "node:assert/strict";
import { test } from "node:test";
import { backShowsBlankPage, routeOf, upEntry } from "../public/js/model/route.js";

const entriesOf = (...hashes) =>
  hashes.map((hash) => ({ url: `https://kiosque.example/${hash}` }));

test("the way up goes back over the articles that the user read one after the other", () => {
  const entries = entriesOf("", "#/list/all", "#/article/1", "#/article/2", "#/article/3");
  assert.equal(upEntry(entries, 4, "#/list/all"), entries[1]);
});

test("the way up to the home screen finds the first page of the app", () => {
  const entries = entriesOf("", "#/list/all");
  assert.equal(upEntry(entries, 1, "#/"), entries[0]);
});

test("the way up goes to the last visit of a screen", () => {
  const entries = entriesOf("#/feeds", "#/feeds/1", "#/feeds", "#/feeds/2");
  assert.equal(upEntry(entries, 3, "#/feeds"), entries[2]);
});

test("the way up does not go forward, and does not find a screen that the user did not see", () => {
  const entries = entriesOf("#/article/1", "#/list/all");
  assert.equal(upEntry(entries, 0, "#/list/all"), undefined);
});

test("only Firefox for Android before version 164 shows a blank page on Back", () => {
  const firefox = (system, version) =>
    `Mozilla/5.0 (${system}; rv:${version}.0) Gecko/${version}.0 Firefox/${version}.0`;
  assert.equal(backShowsBlankPage(firefox("Android 16; Mobile", 163)), true);
  assert.equal(backShowsBlankPage(firefox("Android 16; Mobile", 164)), false);
  assert.equal(backShowsBlankPage(firefox("X11; Linux x86_64", 163)), false);
  assert.equal(
    backShowsBlankPage(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
    ),
    false,
  );
});

test("the home screen", () => {
  assert.deepEqual(routeOf("#/"), { screen: "home" });
});

test("the list of every unread article", () => {
  assert.deepEqual(routeOf("#/list/all"), { screen: "articles", kind: "all" });
});

test("the list of the saved articles", () => {
  assert.deepEqual(routeOf("#/list/saved"), { screen: "articles", kind: "saved" });
});

test("the list of a category", () => {
  assert.deepEqual(routeOf("#/list/category/3"), {
    screen: "articles",
    kind: "category",
    id: "3",
  });
});

test("the list of the uncategorised feeds is the category null", () => {
  assert.deepEqual(routeOf("#/list/uncategorised"), {
    screen: "articles",
    kind: "category",
    id: null,
  });
});

test("the list of a feed", () => {
  assert.deepEqual(routeOf("#/list/feed/12"), { screen: "articles", kind: "feed", id: "12" });
});

test("an article", () => {
  assert.deepEqual(routeOf("#/article/40"), { screen: "reader", id: "40" });
});

test("the screen that adds a feed", () => {
  assert.deepEqual(routeOf("#/add"), { screen: "add-feed" });
});

test("the screen that adds a feed, opened from the feeds screen", () => {
  assert.deepEqual(routeOf("#/feeds/add"), { screen: "add-feed", from: "feeds" });
});

test("the feeds and the categories", () => {
  assert.deepEqual(routeOf("#/feeds"), { screen: "feeds" });
});

test("one feed", () => {
  assert.deepEqual(routeOf("#/feeds/12"), { screen: "feed-edit", id: "12" });
});

test("the settings", () => {
  assert.deepEqual(routeOf("#/settings"), { screen: "settings" });
});

test("an address that is not a route is the home screen", () => {
  for (const hash of [
    "",
    "#",
    "#/nothing",
    "#/list",
    "#/list/other",
    "#/list/all/3",
    "#/list/feed",
    "#/list/feed/",
    "#/list/feed/12/3",
    "#/article",
    "#/article/",
    "#/add/12",
    "#/feeds/",
    "#/settings/12",
    "#settings",
  ])
    assert.deepEqual(routeOf(hash), { screen: "home" }, hash);
});
