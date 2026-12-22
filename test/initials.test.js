import assert from "node:assert/strict";
import { test } from "node:test";
import { initialsOf } from "../public/js/model/initials.js";

test("the initials are the first character of each of the first two words, in upper case", () => {
  assert.equal(initialsOf("The Local Germany"), "TL");
  assert.equal(initialsOf("Ars Technica"), "AT");
  assert.equal(initialsOf("le monde"), "LM");
});

test("a name with one word gives one initial", () => {
  assert.equal(initialsOf("Kottke"), "K");
  assert.equal(initialsOf("www.straight.com"), "W");
});

test("a word starts with a letter or a digit", () => {
  assert.equal(initialsOf("World news | The Guardian"), "WN");
  assert.equal(initialsOf("franceinfo - Les Titres"), "FL");
  assert.equal(initialsOf("France 24 - Infos, news & actualités"), "F2");
  assert.equal(initialsOf("| Élysée"), "É");
});
