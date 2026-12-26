// What the user types in "Add a feed" becomes the feeds that the app can add, and the site of a
// feed gives its name and its icon. `request` is an argument of each function: it requests an
// address of the app's own site and gives the answer. Each remote address is requested at the
// relay.

import { parseFeed } from "./feed.js";
import { relayAddress } from "./relay.js";

// A `link` of a page that advertises a feed.
const FEED_LINKS =
  'link[rel~="alternate"][type="application/rss+xml"][href], ' +
  'link[rel~="alternate"][type="application/atom+xml"][href]';

// The addresses at which a site often has its feed, in the order in which the app tries them.
const USUAL_PATHS = ["/rss.xml", "/feed", "/rss", "/atom.xml", "/feed.xml", "/index.xml"];

// A `link` of a page that gives the icon of its site for the home screen of an Apple device,
// and a `link` that gives the icon of its site for a browser tab.
const TOUCH_ICONS =
  'link[rel~="apple-touch-icon"][href], link[rel~="apple-touch-icon-precomposed"][href]';
const ICONS = 'link[rel~="icon"][href]';

// The text of an answer, in the encoding that the answer declares. The `charset` of the
// `Content-Type` is first, as in a browser. Then the document: the `encoding` of its XML
// declaration, or the `charset` of a `meta` element, in the first 1024 bytes. An answer without
// a declared encoding is UTF-8, and an answer with an encoding that the browser does not know
// too.
const textOf = async (response) => {
  const bytes = await response.arrayBuffer();
  const start = new TextDecoder("latin1").decode(bytes.slice(0, 1024));
  const declared =
    /charset=["']?([\w-]+)/i.exec(response.headers.get("content-type") ?? "")?.[1] ??
    /^\s*<\?xml[^>]*\bencoding=["']([\w-]+)/i.exec(start)?.[1] ??
    /<meta[^>]*\bcharset=["']?([\w-]+)/i.exec(start)?.[1];
  try {
    return new TextDecoder(declared).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
};

// The text at a remote address, or null when the request fails or the answer is not 2xx.
export const textAt = async (address, request) => {
  try {
    const response = await request(relayAddress(address));
    return response.ok ? await textOf(response) : null;
  } catch {
    return null;
  }
};

const feedIn = (text) => (text ? parseFeed(text) : null);

// The feed at an address, as `parseFeed` returns it, with its `address`. The result is null
// when the address does not answer with a feed.
export const readFeed = async (address, request) => {
  const feed = feedIn(await textAt(address, request));
  return feed && { ...feed, address };
};

// The feeds at the address of a site or of a feed: an array of `{ address, title }`. An input
// without `http://` or `https://` is an `https` address. An address that answers with a feed
// gives that feed. An address that answers with a page gives the feeds that the page
// advertises, in the order of the page, once each. A page that does not advertise a feed gives
// the first of the usual addresses of its site that answers with a feed. An address that does
// not answer gives an empty array, and a site without a feed too.
export const discoverFeeds = async (input, request) => {
  const typed = input.trim();
  const address = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
  const text = await textAt(address, request);
  if (text === null) return [];
  const feed = feedIn(text);
  if (feed) return [{ address, title: feed.title }];

  const advertised = new Map();
  const page = new DOMParser().parseFromString(text, "text/html");
  for (const link of page.querySelectorAll(FEED_LINKS)) {
    const href = link.getAttribute("href");
    if (!URL.canParse(href, address)) continue;
    const feedAddress = new URL(href, address).href;
    if (!advertised.has(feedAddress))
      advertised.set(feedAddress, {
        address: feedAddress,
        title: link.getAttribute("title")?.trim() ?? "",
      });
  }
  if (advertised.size) return [...advertised.values()];

  for (const path of USUAL_PATHS) {
    const usual = new URL(path, address).href;
    const found = feedIn(await textAt(usual, request));
    if (found) return [{ address: usual, title: found.title }];
  }
  return [];
};

// The page at an address. A page that does not answer is an empty page.
const pageAt = async (address, request) =>
  new DOMParser().parseFromString((await textAt(address, request)) ?? "", "text/html");

// The name of the site of `link`, or null: the `og:site_name` of the page at the root of the
// origin of `link`. A `link` that is not an address does not have a site.
export const siteName = async (link, request) => {
  if (!URL.canParse("/", link)) return null;
  const page = await pageAt(new URL("/", link).href, request);
  return page.querySelector('meta[property="og:site_name"]')?.content.trim() || null;
};

// The size that a `link` declares in `sizes`: its largest width, and `any` is larger than each
// width. A `link` without `sizes` declares 0.
const sizeOf = (link) =>
  Math.max(
    0,
    ...(link.getAttribute("sizes") ?? "")
      .split(/\s+/)
      .map((size) => (/^any$/i.test(size) ? Infinity : parseInt(size) || 0)),
  );

// The `href` of the `link` of the page that matches the selector and declares the largest size.
// Of several links with that size, it is the first.
const largest = (page, selector) => {
  const links = [...page.querySelectorAll(selector)];
  return links
    .reduce((best, link) => (sizeOf(link) > sizeOf(best) ? link : best), links[0])
    ?.getAttribute("href");
};

// The address of the icon of the site of `link`, or null. The site is the origin of `link`, and
// its page is the page at the root of that origin. The candidates are, in this order: the Apple
// touch icon of the page, the plain icon of the page, and `/favicon.ico` of the site. The Apple
// touch icon is first: it is a square without transparency of 120 px or more. A plain icon can
// be 16 px, or a dark drawing on a transparent ground that the dark theme hides. An address of
// the page is resolved against the page. A page that does not answer gives `/favicon.ico` only.
// The result is the first candidate with an `http` or `https` address that answers with the
// status 200 and an image that is not empty. A `link` that is not an address does not have a
// site.
export const siteIcon = async (link, request) => {
  if (!URL.canParse("/", link)) return null;
  const root = new URL("/", link).href;
  const page = await pageAt(root, request);
  for (const href of [largest(page, TOUCH_ICONS), largest(page, ICONS), "/favicon.ico"]) {
    if (!href || !URL.canParse(href, root)) continue;
    const address = new URL(href, root).href;
    if (!/^https?:/.test(address)) continue;
    try {
      const response = await request(relayAddress(address));
      const image =
        response.status === 200 && response.headers.get("content-type")?.startsWith("image/");
      if (image && (await response.arrayBuffer()).byteLength) return address;
    } catch {}
  }
  return null;
};
