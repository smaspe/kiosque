// The text of a feed becomes the feed and its items. The formats are RSS 2.0 and Atom. A value
// is the value that the feed contains, without the white space around it.

const ATOM = "http://www.w3.org/2005/Atom";
const CONTENT = "http://purl.org/rss/1.0/modules/content/";
const MEDIA = "http://search.yahoo.com/mrss/";
const XHTML = "http://www.w3.org/1999/xhtml";

// The children of `parent` with this name. By default they are in the namespace of `parent`,
// so the `link` of an RSS channel is not its `atom:link`.
const children = (parent, name, namespace = parent.namespaceURI) =>
  [...parent.children].filter((el) => el.localName === name && el.namespaceURI === namespace);

const child = (...args) => children(...args)[0];

const textOf = (el) => el?.textContent.trim() ?? "";

// A text that is not a date gives null.
const dateOf = (el) => {
  const date = Date.parse(textOf(el));
  return Number.isNaN(date) ? null : date;
};

// An address stays as the feed writes it. A relative address is resolved against `base`.
const resolve = (address, base) => {
  if (!address) return null;
  if (URL.canParse(address) || !base || !URL.canParse(address, base)) return address;
  return new URL(address, base).href;
};

// A `media:thumbnail` is an image. A `media:content` is an image unless its `medium` or its
// `type` states another kind.
const isImage = (media) =>
  media.localName === "thumbnail" ||
  (media.localName === "content" &&
    (media.getAttribute("medium") ?? media.getAttribute("type") ?? "image").startsWith("image"));

// The image of an item is the widest media image that states a width, else the first media
// image, else the first `enclosure` with an image type.
const imageOf = (item) => {
  const media = [...item.getElementsByTagNameNS(MEDIA, "*")].filter(isImage);
  const [widest] = media
    .filter((el) => el.hasAttribute("width"))
    .sort((a, b) => b.getAttribute("width") - a.getAttribute("width"));
  const image =
    widest ??
    media[0] ??
    children(item, "enclosure").find((el) => el.getAttribute("type")?.startsWith("image/"));
  return image?.getAttribute("url");
};

// The `link` of an Atom feed or entry that gives its page has the rel "alternate" or no rel.
const atomLink = (parent) =>
  children(parent, "link")
    .find((el) => (el.getAttribute("rel") ?? "alternate") === "alternate")
    ?.getAttribute("href");

// In RSS 2.0, a `guid` is the address of the page of its item, unless its `isPermaLink` is
// "false". Some feeds have a `guid` that is not a web address and do not state it.
const guidLink = (guid) =>
  guid?.getAttribute("isPermaLink") !== "false" && /^https?:/i.test(textOf(guid))
    ? textOf(guid)
    : null;

const rssFeed = (channel) => {
  const link = textOf(child(channel, "link")) || null;
  return {
    title: textOf(child(channel, "title")),
    link,
    items: children(channel, "item").map((item) => {
      const guid = child(item, "guid");
      const itemLink = resolve(textOf(child(item, "link")), link) ?? guidLink(guid);
      return {
        id: textOf(guid) || itemLink,
        title: textOf(child(item, "title")),
        link: itemLink,
        date: dateOf(child(item, "pubDate")),
        html: textOf(child(item, "encoded", CONTENT)) || textOf(child(item, "description")),
        image: resolve(imageOf(item), link),
      };
    }),
  };
};

// The HTML of an Atom text. A text of the type "xhtml" is a `div` with elements, and the `div`
// is not a part of the text. The elements go into an HTML document, which writes them as HTML:
// an XML document can write an empty `p` as `<p/>`, and HTML reads that as a start tag. An
// element keeps a namespace prefix (`<x:p>`), and the filter of extract.js keeps only its words.
const atomHtml = (el) => {
  if (el?.getAttribute("type") !== "xhtml") return textOf(el);
  const { body } = new DOMParser().parseFromString("", "text/html");
  body.append(...(child(el, "div", XHTML) ?? el).childNodes);
  return body.innerHTML.trim();
};

const atomFeed = (feed) => {
  const link = atomLink(feed) ?? null;
  return {
    title: textOf(child(feed, "title")),
    link,
    items: children(feed, "entry").map((entry) => {
      const entryLink = resolve(atomLink(entry), link);
      return {
        id: textOf(child(entry, "id")) || entryLink,
        title: textOf(child(entry, "title")),
        link: entryLink,
        date: dateOf(child(entry, "published")) ?? dateOf(child(entry, "updated")),
        html: atomHtml(child(entry, "content")) || atomHtml(child(entry, "summary")),
        image: resolve(imageOf(entry), link),
      };
    }),
  };
};

// A text that is not an RSS 2.0 feed or an Atom feed gives null. The document of a text that is
// not XML contains a `parsererror` element: Firefox makes it the root, Chrome puts it into the
// part that it read. An item without an id and without a link is not in the result: nothing
// can tell it from another item.
export const parseFeed = (text) => {
  const xml = new DOMParser().parseFromString(text, "text/xml");
  if (xml.querySelector("parsererror")) return null;
  const root = xml.documentElement;
  const isAtom = root.localName === "feed" && root.namespaceURI === ATOM;
  const channel = root.localName === "rss" && child(root, "channel");
  if (!isAtom && !channel) return null;
  const feed = isAtom ? atomFeed(root) : rssFeed(channel);
  return { ...feed, items: feed.items.filter((item) => item.id) };
};
