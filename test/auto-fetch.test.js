import assert from "node:assert/strict";
import { test } from "node:test";
import { autoFetchIsDue } from "../public/js/model/auto-fetch.js";

const NOW = Date.parse("2026-12-17T09:00:00Z");
const MINUTE = 60 * 1000;

test("the app does not fetch by itself when the last run ended less than 15 minutes ago", () => {
  assert.equal(autoFetchIsDue(NOW, NOW), false);
  assert.equal(autoFetchIsDue(NOW - 14 * MINUTE, NOW), false);
  assert.equal(autoFetchIsDue(NOW - 15 * MINUTE + 1, NOW), false);
});

test("the app fetches by itself when the last run ended 15 minutes ago or more", () => {
  assert.equal(autoFetchIsDue(NOW - 15 * MINUTE, NOW), true);
  assert.equal(autoFetchIsDue(NOW - 24 * 60 * MINUTE, NOW), true);
});

test("the app fetches by itself when no run has ended yet", () => {
  assert.equal(autoFetchIsDue(null, NOW), true);
});
