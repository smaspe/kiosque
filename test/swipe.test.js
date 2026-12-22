import assert from "node:assert/strict";
import { test } from "node:test";
import { SWIPE_DISTANCE, swipeOf } from "../public/js/model/swipe.js";

test("a movement to the left of the swipe distance or more means read", () => {
  assert.equal(swipeOf(-SWIPE_DISTANCE), "read");
  assert.equal(swipeOf(-300), "read");
});

test("a movement to the right of the swipe distance or more means save", () => {
  assert.equal(swipeOf(SWIPE_DISTANCE), "save");
  assert.equal(swipeOf(300), "save");
});

test("a movement of less than the swipe distance does not mean anything", () => {
  assert.equal(swipeOf(0), null);
  assert.equal(swipeOf(SWIPE_DISTANCE - 1), null);
  assert.equal(swipeOf(1 - SWIPE_DISTANCE), null);
});
