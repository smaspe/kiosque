import assert from "node:assert/strict";
import { test } from "node:test";
import { ageOf, clockOf } from "../public/js/model/age.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Noon of 18 December 2026, in the time zone of the machine.
const NOW = new Date(2026, 11, 18, 12).getTime();

test("an article of less than an hour shows its age in minutes", () => {
  assert.equal(ageOf(NOW, NOW), "0 min ago");
  assert.equal(ageOf(NOW - 25 * MINUTE - 30_000, NOW), "25 min ago");
  assert.equal(ageOf(NOW - 59 * MINUTE, NOW), "59 min ago");
});

test("an article with a time after now shows 0 min ago", () => {
  assert.equal(ageOf(NOW + HOUR, NOW), "0 min ago");
});

test("an article of less than a day shows its age in hours", () => {
  assert.equal(ageOf(NOW - HOUR, NOW), "1 h ago");
  assert.equal(ageOf(NOW - 23 * HOUR - 59 * MINUTE, NOW), "23 h ago");
});

test("an article of less than seven days shows its age in days", () => {
  assert.equal(ageOf(NOW - DAY, NOW), "1 d ago");
  assert.equal(ageOf(NOW - 7 * DAY + MINUTE, NOW), "6 d ago");
});

test("an article of seven days or more shows its date", () => {
  assert.equal(ageOf(NOW - 7 * DAY, NOW), "11 Dec");
  assert.equal(ageOf(new Date(2026, 1, 8, 12).getTime(), NOW), "8 Feb");
});

test("the date of an article of another year has the year", () => {
  assert.equal(ageOf(new Date(2025, 11, 31, 12).getTime(), NOW), "31 Dec 2025");
});

test("the time of a fetch run of today does not have a date", () => {
  assert.equal(clockOf(new Date(2026, 11, 18, 0, 5).getTime(), NOW), "00:05");
  assert.equal(clockOf(new Date(2026, 11, 18, 8, 12).getTime(), NOW), "08:12");
});

test("a fetch run of another day has its date in place of its time", () => {
  assert.equal(clockOf(new Date(2026, 11, 17, 23, 55).getTime(), NOW), "17 Dec");
  assert.equal(clockOf(new Date(2026, 10, 18, 12).getTime(), NOW), "18 Nov");
});
