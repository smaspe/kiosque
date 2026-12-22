import assert from "node:assert/strict";
import { test } from "node:test";
import { routeOf } from "../public/js/model/route.js";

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
