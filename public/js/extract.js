// The HTML of another site becomes HTML that the app can show. The HTML of an article page
// becomes the article only. The result does not run any code, and each image has its address at
// the relay. When the relay cannot get an image, app.js loads it from its own site.

import DOMPurify from "../vendor/dompurify-3.5.1.js";
import { Readability } from "../vendor/readability-0.6.0.js";
import { relayAddress, remoteAddress } from "./relay.js";

// The elements and the attributes that an article can contain. DOMPurify removes each other
// element and keeps its text. It removes each other attribute: an event attribute, an Alpine
// attribute, `style`, `class`, `id`, `srcset`. The result is a `body` in a document that does
// not load any image.
const SANITISE = {
  ALLOWED_TAGS: [
    "a", "abbr", "b", "blockquote", "br", "caption", "cite", "code", "col", "colgroup", "dd",
    "del", "dfn", "div", "dl", "dt", "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5",
    "h6", "hr", "i", "img", "ins", "kbd", "li", "mark", "ol", "p", "pre", "q", "rp", "rt",
    "ruby", "s", "samp", "small", "span", "strong", "sub", "sup", "table", "tbody", "td",
    "tfoot", "th", "thead", "time", "tr", "u", "ul", "var", "wbr",
  ],
  ALLOWED_ATTR: [
    "href", "src", "alt", "title", "width", "height", "colspan", "rowspan", "lang", "dir",
    "datetime", "start",
  ],
  ALLOW_DATA_ATTR: false,
  RETURN_DOM: true,
};

// An extracted text with fewer characters is not an article. The number is the `charThreshold`
// of Readability: its README states it as the number of characters that an article must have.
// Readability returns a shorter text when it does not find a longer one.
const ARTICLE_LENGTH = 500;

const HTTP = ["http:", "https:"];

// The absolute address, or null when the result is not an address with one of these protocols.
const absolute = (address, base, protocols) => {
  if (!address || !URL.canParse(address, base ?? undefined)) return null;
  const url = new URL(address, base ?? undefined);
  return protocols.includes(url.protocol) ? url.href : null;
};

// The link of an article, as it is written, or null when it is not an absolute `http(s)`
// address: the page opens the link, and a `javascript:` link is code.
export const webLink = (link) => (absolute(link, null, HTTP) ? link : null);

// The text of clean HTML, with one space for each run of white space.
const textOf = (html) =>
  new DOMParser().parseFromString(html, "text/html").body.textContent.replace(/\s+/g, " ").trim();

// HTML of another site becomes safe HTML: `{ html, images }`. An image keeps one address, at
// the relay, and an image without an `http(s)` address is removed. `images` lists the relay
// addresses once each, in the order of the text. A link has an absolute address and opens a
// new tab that does not know the app. A link that is not `http(s)` or `mailto:` loses its
// address. A relative address is resolved against `baseAddress`.
export const cleanHtml = (html, baseAddress) => {
  const body = DOMPurify.sanitize(html, SANITISE);
  const images = new Set();

  for (const img of body.querySelectorAll("img")) {
    const address = absolute(img.getAttribute("src"), baseAddress, HTTP);
    if (address) {
      img.setAttribute("src", relayAddress(address));
      images.add(relayAddress(address));
    } else {
      img.remove();
    }
  }

  for (const a of body.querySelectorAll("a[href]")) {
    const address = absolute(a.getAttribute("href"), baseAddress, [...HTTP, "mailto:"]);
    if (address) {
      a.setAttribute("href", address);
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    } else {
      a.removeAttribute("href");
    }
  }

  return { html: body.innerHTML, images: [...images] };
};

// The remote address of an image of a backup file. An export contains the address at the relay.
const remoteOf = (address) => remoteAddress(address) ?? address;

// The address at the relay of an image of a backup file, or null when the remote address is
// not an `http(s)` address.
export const storedImage = (address) => {
  const remote = absolute(remoteOf(address), null, HTTP);
  return remote && relayAddress(remote);
};

// The HTML of a backup file becomes safe HTML, as `cleanHtml` gives it. The HTML of an export
// is the same after the call.
export const cleanStoredHtml = (html) => {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const img of body.querySelectorAll("img[src]"))
    img.setAttribute("src", remoteOf(img.getAttribute("src")));
  return cleanHtml(body.innerHTML, null).html;
};

// The addresses of the images of these stored articles, once each: the thumbnail of an
// article, and each image of its text. An article is `{ image, html, fullHtml }`.
export const imagesOf = (articles) => {
  const addresses = new Set();
  for (const { image, html, fullHtml } of articles) {
    if (image) addresses.add(image);
    const text = new DOMParser().parseFromString(`${html}${fullHtml ?? ""}`, "text/html");
    for (const img of text.querySelectorAll("img[src]")) addresses.add(img.getAttribute("src"));
  }
  return [...addresses];
};

// The HTML of an article page becomes the clean HTML of the article: `{ html, images }`, or
// null when the page does not contain an article. A document of `DOMParser` has the address of
// the app, so a `base` element at the start gives it the base address that the page has at
// `pageAddress`.
//
// Some pages state the image of their article only in the `og:image` element of the `head`. So
// an article whose text does not contain an image gets that image, before the text.
//
// Some pages contain the text of their article in an element with `display: none`. Readability
// removes such an element, so each element loses that style before the search for the article.
export const extractArticle = (pageHtml, pageAddress) => {
  const page = new DOMParser().parseFromString(pageHtml, "text/html");
  const ownBase = page.querySelector("base[href]")?.getAttribute("href");
  const baseAddress = absolute(ownBase, pageAddress, HTTP) ?? pageAddress;
  const base = page.createElement("base");
  base.setAttribute("href", baseAddress);
  page.head.prepend(base);
  const declared = absolute(
    page.querySelector('meta[property="og:image"]')?.getAttribute("content"),
    baseAddress,
    HTTP,
  );
  for (const el of page.querySelectorAll("[style]"))
    if (el.style.display === "none") el.style.removeProperty("display");

  const article = new Readability(page).parse();
  if (!article) return null;
  const clean = cleanHtml(article.content, pageAddress);
  if (textOf(clean.html).length < ARTICLE_LENGTH) return null;
  if (clean.images.length || !declared) return clean;
  // The address at the relay contains only characters that are safe in an attribute.
  const image = relayAddress(declared);
  return { html: `<figure><img src="${image}" alt=""></figure>${clean.html}`, images: [image] };
};
