import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";

// The browser has a `DOMParser`. Node does not have one.
globalThis.DOMParser = new JSDOM().window.DOMParser;
const { parseOpml, writeOpml } = await import("../public/js/opml.js");

const fixture = (name) => readFileSync(new URL(`fixtures/${name}.xml`, import.meta.url), "utf8");

// An OPML file with this body.
const opml = (body) => `<opml version="2.0"><head/><body>${body}</body></opml>`;

test("a flat file: each feed is uncategorised, and the white space around a value is removed", () => {
  assert.deepEqual(parseOpml(fixture("opml-flat")), [
    {
      address: "https://feeds.example.org/local",
      title: "The Example Local",
      link: "https://www.example.org/local/",
      category: null,
    },
    {
      address: "https://www.example.org/fr/rss?edition=fr&format=xml",
      title: "Exemple 24 - Actualités",
      link: "https://www.example.org/fr/",
      category: null,
    },
    {
      // The title of a feed is its `title`, not its `text`.
      address: "https://example.org/technica/feed",
      title: "Example Technica",
      link: null,
      category: null,
    },
  ]);
});

test("a file with folders: the category of a feed is the name of its folder", () => {
  assert.deepEqual(parseOpml(fixture("opml-folders")), [
    {
      address: "https://feeds.example.org/local",
      title: "The Example Local",
      link: "https://www.example.org/local/",
      category: "News",
    },
    {
      address: "https://www.example.org/world/rss",
      title: "World news | The Example",
      link: null,
      category: "News",
    },
    {
      // This folder has a `title` and does not have a `text`.
      address: "https://www.example.org/titres.rss",
      title: "exempleinfo - Les Titres",
      link: null,
      category: "Actualités & société",
    },
    {
      address: "https://example.org/technica/feed",
      title: "Example Technica",
      link: null,
      category: null,
    },
  ]);
});

test("a file with folders inside folders: the category of a feed is its top-level folder", () => {
  assert.deepEqual(
    parseOpml(fixture("opml-nested")).map(({ title, category }) => [title, category]),
    [
      ["The Example Local", "News"],
      ["exempleinfo - Les Titres", "News"],
      ["Exemple Ouest", "News"],
      // The `category` attribute of an outline is not read.
      ["Example Technica", "Tech"],
      ["The Example Journal", null],
    ],
  );
});

test("the name of a folder is its text, else its title", () => {
  const feeds = parseOpml(
    opml(
      '<outline text="Text" title="Title"><outline xmlUrl="https://example.org/1"/></outline>' +
        '<outline><outline xmlUrl="https://example.org/2"/></outline>',
    ),
  );

  assert.deepEqual(
    feeds.map((feed) => feed.category),
    ["Text", null],
  );
});

test("an outline without xmlUrl is not a feed", () => {
  const feeds = parseOpml(
    opml(
      '<outline type="rss" text="Without address" htmlUrl="https://example.org/"/>' +
        '<outline type="rss" text="Empty address" xmlUrl=" "/>' +
        '<outline type="rss" text="One" xmlUrl="https://example.org/1"/>',
    ),
  );

  assert.deepEqual(
    feeds.map((feed) => feed.title),
    ["One"],
  );
});

test("a second outline with the same address is skipped", () => {
  const feeds = parseOpml(
    opml(
      '<outline text="News"><outline text="First" xmlUrl="https://example.org/1"/></outline>' +
        '<outline text="Second" xmlUrl=" https://example.org/1 "/>' +
        '<outline text="Other" xmlUrl="https://example.org/2"/>',
    ),
  );

  assert.deepEqual(feeds, [
    { address: "https://example.org/1", title: "First", link: null, category: "News" },
    { address: "https://example.org/2", title: "Other", link: null, category: null },
  ]);
});

test("an outline with xmlUrl and without type is a feed", () => {
  assert.deepEqual(parseOpml(opml('<outline xmlUrl="https://example.org/1"/>')), [
    { address: "https://example.org/1", title: "", link: null, category: null },
  ]);
});

test("a file without a feed gives an empty list", () => {
  assert.deepEqual(parseOpml(opml('<outline text="News"><outline text="France"/></outline>')), []);
});

test("a text that is not an OPML file gives null", () => {
  for (const text of [
    "",
    "not a file",
    fixture("guardian"),
    "<!doctype html><html><head><title>Example</title></head><body><p>Text<br></body></html>",
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Example</title></head><body><outline xmlUrl="https://example.org/1"/></body></html>',
    '{"feeds":[{"address":"https://example.org/1"}]}',
    '<opml version="2.0"><body><outline text="Cut in the mid',
    opml('<outline text="A & B" xmlUrl="https://example.org/1"/>'),
    '<opml version="2.0"><head><title>Example</title></head></opml>',
  ])
    assert.equal(parseOpml(text), null, text);
});

const data = {
  categories: [
    { id: 1, name: 'Tech <web> & "gadgets"' },
    { id: 2, name: "Actualités & société" },
    { id: 3, name: "Without feed" },
  ],
  feeds: [
    {
      id: 1,
      address: "https://example.org/technica/feed?a=1&b=2",
      title: 'Technica: <code> & "quotes"',
      link: "https://example.org/technica/?a=1&b=2",
      logo: "https://example.org/technica/logo.png",
      categoryId: 1,
    },
    {
      id: 2,
      address: "https://example.org/journal/atom.xml",
      title: "The Example Journal",
      link: null,
      logo: null,
      categoryId: null,
    },
    {
      id: 3,
      address: "https://www.example.org/titres.rss",
      title: "exempleinfo - Les Titres",
      link: "https://www.example.org/titres/",
      logo: null,
      categoryId: 2,
    },
    {
      id: 4,
      address: "https://www.example.org/fr/rss",
      title: "Exemple 24 - L'information inventée, « en direct »",
      link: "https://www.example.org/fr/",
      logo: null,
      categoryId: 2,
    },
    {
      id: 5,
      address: "https://www.example.org/rss.xml",
      title: "",
      link: "https://www.example.org/rss.xml",
      logo: null,
      categoryId: null,
    },
    {
      id: 6,
      address: "https://example.org/hardware.xml",
      title: "Example Hardware",
      link: null,
      logo: null,
      categoryId: 1,
    },
  ],
};

test("export then import gives the same feeds and categories, in name order", () => {
  assert.deepEqual(parseOpml(writeOpml(data)), [
    {
      address: "https://www.example.org/fr/rss",
      title: "Exemple 24 - L'information inventée, « en direct »",
      link: "https://www.example.org/fr/",
      category: "Actualités & société",
    },
    {
      address: "https://www.example.org/titres.rss",
      title: "exempleinfo - Les Titres",
      link: "https://www.example.org/titres/",
      category: "Actualités & société",
    },
    {
      address: "https://example.org/hardware.xml",
      title: "Example Hardware",
      link: null,
      category: 'Tech <web> & "gadgets"',
    },
    {
      address: "https://example.org/technica/feed?a=1&b=2",
      title: 'Technica: <code> & "quotes"',
      link: "https://example.org/technica/?a=1&b=2",
      category: 'Tech <web> & "gadgets"',
    },
    {
      address: "https://www.example.org/rss.xml",
      title: "",
      link: "https://www.example.org/rss.xml",
      category: null,
    },
    {
      address: "https://example.org/journal/atom.xml",
      title: "The Example Journal",
      link: null,
      category: null,
    },
  ]);
});

test("the export is an OPML 2.0 file with the title Kiosque", () => {
  const xml = new DOMParser().parseFromString(writeOpml(data), "text/xml");
  const names = (outlines) => [...outlines].map((outline) => outline.getAttribute("text"));
  const attributes = (outline) =>
    Object.fromEntries([...outline.attributes].map(({ name, value }) => [name, value]));

  assert.equal(xml.documentElement.localName, "opml");
  assert.equal(xml.documentElement.getAttribute("version"), "2.0");
  assert.equal(xml.querySelector("opml > head > title").textContent, "Kiosque");
  // A category without a feed is not in the file. The uncategorised feeds are after the folders.
  assert.deepEqual(names(xml.querySelectorAll("body > outline")), [
    "Actualités & société",
    'Tech <web> & "gadgets"',
    "",
    "The Example Journal",
  ]);
  assert.deepEqual(attributes(xml.querySelector("body > outline")), {
    text: "Actualités & société",
  });
  assert.deepEqual(attributes(xml.querySelector("body > outline > outline")), {
    type: "rss",
    text: "Exemple 24 - L'information inventée, « en direct »",
    title: "Exemple 24 - L'information inventée, « en direct »",
    xmlUrl: "https://www.example.org/fr/rss",
    htmlUrl: "https://www.example.org/fr/",
  });
  // A feed without a link does not have an `htmlUrl`.
  assert.deepEqual(attributes(xml.querySelector("body > outline:last-child")), {
    type: "rss",
    text: "The Example Journal",
    title: "The Example Journal",
    xmlUrl: "https://example.org/journal/atom.xml",
  });
});

test("the export of an app without a feed is a file without an outline", () => {
  assert.deepEqual(parseOpml(writeOpml({ categories: [{ id: 1, name: "News" }], feeds: [] })), []);
});
