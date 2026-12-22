// The text of an OPML file becomes feeds with the name of their category, and the feeds and the
// categories of the app become the text of an OPML 2.0 file. A feed is an `outline` with an
// `xmlUrl`. An `outline` without an `xmlUrl` is a folder.

import { homeOf } from "./model/home.js";

// The value of an attribute, without the white space around it. An attribute that the element
// does not have gives "".
const attr = (el, name) => el.getAttribute(name)?.trim() ?? "";

// A text that is not an OPML file gives null. The category of a feed is the name of the
// top-level folder that contains it, at any depth, and the deeper folders are ignored. The
// category of a feed that is a direct child of `body` is null. The first feed with an address
// wins: a second feed with the same address is not in the result.
export const parseOpml = (text) => {
  const xml = new DOMParser().parseFromString(text, "text/xml");
  if (xml.querySelector("parsererror")) return null;
  const root = xml.documentElement;
  const body =
    root.localName === "opml" && [...root.children].find((el) => el.localName === "body");
  if (!body) return null;
  const feeds = new Map();
  for (const outline of body.getElementsByTagName("outline")) {
    const address = attr(outline, "xmlUrl");
    if (!address || feeds.has(address)) continue;
    let top = outline;
    while (top.parentNode !== body) top = top.parentNode;
    feeds.set(address, {
      address,
      title: attr(outline, "title") || attr(outline, "text"),
      link: attr(outline, "htmlUrl") || null,
      category: top === outline ? null : attr(top, "text") || attr(top, "title") || null,
    });
  }
  return [...feeds.values()];
};

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

// A value as the content of an XML attribute between double quotes.
const escape = (value) => value.replace(/[&<>"]/g, (char) => ENTITIES[char]);

const feedOutline = (feed) => {
  const title = escape(feed.title);
  const link = feed.link ? ` htmlUrl="${escape(feed.link)}"` : "";
  return `<outline type="rss" text="${title}" title="${title}" xmlUrl="${escape(feed.address)}"${link}/>`;
};

// One folder per category that has feeds, in name order, each with its feeds in name order,
// then the uncategorised feeds. A category without a feed is not in the file.
export const writeOpml = (data) => {
  const { categories, uncategorised } = homeOf(data);
  const folders = categories
    .filter((category) => category.feeds.length)
    .flatMap((category) => [
      `<outline text="${escape(category.name)}">`,
      ...category.feeds.map(feedOutline),
      "</outline>",
    ]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    "<head><title>Kiosque</title></head>",
    "<body>",
    ...folders,
    ...uncategorised.map(feedOutline),
    "</body>",
    "</opml>",
    "",
  ].join("\n");
};
