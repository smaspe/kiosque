import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";

// The browser has a `window` and a `DOMParser`. Node does not have them. DOMPurify reads the
// `window` when the module loads.
const { window } = new JSDOM();
globalThis.window = window;
globalThis.DOMParser = window.DOMParser;
const { cleanHtml, extractArticle } = await import("../public/js/extract.js");

// An article page with invented text. Its header, its sidebar and its footer are not the
// article. The article contains content that must not reach the app.
const PAGE = readFileSync(new URL("fixtures/article.html", import.meta.url), "utf8");
const PAGE_ADDRESS = "https://www.example.org/news/2026/harbour-ferry.html";

// The elements that a clean result does not contain.
const FORBIDDEN =
  "script, style, iframe, object, embed, form, input, button, select, option, textarea, " +
  "video, audio, source, picture, link, meta, base, svg";

const documentOf = (html) => new DOMParser().parseFromString(html, "text/html");

// The names of the attributes in the HTML, once each.
const attributesOf = (html) =>
  [
    ...new Set(
      [...documentOf(html).querySelectorAll("*")].flatMap((el) => el.getAttributeNames()),
    ),
  ].sort();

const sourcesOf = (html) =>
  [...documentOf(html).querySelectorAll("img")].map((img) => img.getAttribute("src"));

// The links in the HTML, as `[href, target, rel]`.
const linksOf = (html) =>
  [...documentOf(html).querySelectorAll("a")].map((a) => [
    a.getAttribute("href"),
    a.getAttribute("target"),
    a.getAttribute("rel"),
  ]);

const NEW_TAB = ["_blank", "noopener noreferrer"];

test("an article page: the result is the article, without the rest of the page", () => {
  const { html } = extractArticle(PAGE, PAGE_ADDRESS);
  // The fixture breaks its lines in the middle of a sentence.
  const text = documentOf(html).body.textContent.replace(/\s+/g, " ");

  for (const part of [
    "decided on Thursday to buy a second boat",
    "The old ferry at the north quay",
    "she waited for this boat",
    "leaves less room for the small boats",
    "the mayor promised",
    "with their questions",
  ])
    assert.ok(text.includes(part), part);
  for (const part of [
    "Courier sport section",
    "Most read on the Courier",
    "The lighthouse keeper retires",
    "Imprint of the Example Courier",
    "Courier privacy notice",
  ])
    assert.ok(!text.includes(part), part);
  assert.deepEqual(
    [...documentOf(html).querySelectorAll("h2")].map((h2) => h2.textContent),
    ["What the passengers say", "What happens next"],
  );
});

test("an article page: each image has one address, at the relay", () => {
  const { html, images } = extractArticle(PAGE, PAGE_ADDRESS);
  const expected = [
    "/api/fetch?url=https%3A%2F%2Fwww.example.org%2Fnews%2F2026%2Fimages%2Fferry.jpg",
    "/api/fetch?url=https%3A%2F%2Fwww.example.org%2Fmedia%2Ftimetable-640.png",
  ];

  assert.deepEqual(sourcesOf(html), expected);
  assert.deepEqual(images, expected);
  assert.ok(!html.includes("timetable-1280"));
});

// An article page without an image in its text. `head` is the content of its `head` element.
const pageWithoutImage = (head) =>
  `<!doctype html><html><head><title>The ferry</title>${head}</head><body><main><article>` +
  "<h1>The ferry</h1>" +
  "<p>The town doubles its ferry service between the two quays of the harbour this spring. </p>".repeat(8) +
  "</article></main></body></html>";

const DECLARED = '<figure><img src="/api/fetch?url=https%3A%2F%2Fwww.example.org%2Fmedia%2Flead.jpg" alt=""></figure>';

test("an article without an image gets the image that its page declares, before the text", () => {
  for (const address of ["https://www.example.org/media/lead.jpg", "/media/lead.jpg", "../../media/lead.jpg"]) {
    const { html, images } = extractArticle(
      pageWithoutImage(`<meta property="og:image" content="${address}">`),
      PAGE_ADDRESS,
    );

    assert.ok(html.startsWith(DECLARED), address);
    assert.ok(html.includes("The town doubles its ferry service"));
    assert.deepEqual(images, ["/api/fetch?url=https%3A%2F%2Fwww.example.org%2Fmedia%2Flead.jpg"]);
  }
});

test("an article without an image stays without one when its page does not declare an http(s) image", () => {
  for (const head of [
    "",
    '<meta property="og:image" content="">',
    '<meta property="og:image" content="data:image/gif;base64,R0lGOD">',
    '<meta property="og:image" content="javascript:steal()">',
  ]) {
    const { html, images } = extractArticle(pageWithoutImage(head), PAGE_ADDRESS);

    assert.ok(!html.includes("<img"), head);
    assert.deepEqual(images, []);
  }
});

test("an article with an image does not get the image that its page declares", () => {
  const declares = PAGE.replace(
    "<head>",
    '<head><meta property="og:image" content="https://www.example.org/media/lead.jpg">',
  );

  assert.notEqual(declares, PAGE);
  assert.deepEqual(extractArticle(declares, PAGE_ADDRESS), extractArticle(PAGE, PAGE_ADDRESS));
});

test("an article whose page hides its text with display: none is the whole text", () => {
  const menu = '<a href="/a">A section of the site</a> '.repeat(40);
  const page =
    "<!doctype html><html><head><title>The ferry</title></head><body>" +
    `<nav>${menu}</nav><main><h1>The ferry</h1><div class="text" style="display: none;">` +
    "<p>The town doubles its ferry service between the two quays of the harbour this spring.</p>".repeat(8) +
    '</div><p style="display: block">Log in to continue.</p></main></body></html>';

  const { html } = extractArticle(page, PAGE_ADDRESS);

  assert.equal(html.match(/The town doubles its ferry service/g)?.length, 8);
  assert.ok(!html.includes("A section of the site"));
});

test("an article page: the hostile content is not in the result", () => {
  const { html } = extractArticle(PAGE, PAGE_ADDRESS);

  assert.equal(documentOf(html).querySelector(FORBIDDEN), null);
  // No `onclick`, `x-data`, `x-init`, `@click`, `:class`, `style`, `srcset`, `sizes` or `class`.
  assert.deepEqual(attributesOf(html), ["alt", "height", "href", "rel", "src", "target", "width"]);
  assert.ok(!html.includes("hacked"));
  assert.ok(!html.includes("ads.example.org"));
});

test("an article page: a link is absolute and opens a new tab", () => {
  const { html } = extractArticle(PAGE, PAGE_ADDRESS);

  assert.deepEqual(linksOf(html), [
    ["https://www.example.org/archive/2025/ferry-report.html", ...NEW_TAB],
    ["mailto:harbour@example.org", ...NEW_TAB],
  ]);
});

test("an article page with a base element: its addresses are resolved against that base", () => {
  const page = PAGE.replace("<head>", '<head><base href="/static/" />');

  assert.deepEqual(extractArticle(page, PAGE_ADDRESS).images, [
    "/api/fetch?url=https%3A%2F%2Fwww.example.org%2Fstatic%2Fimages%2Fferry.jpg",
    "/api/fetch?url=https%3A%2F%2Fwww.example.org%2Fmedia%2Ftimetable-640.png",
  ]);
});

test("a page without an article gives null", () => {
  const login =
    "<!doctype html><html><head><title>Sign in | The Example Courier</title></head><body>" +
    '<header><a href="/">The Example Courier</a></header>' +
    '<main><h1>Sign in</h1><form action="/login" method="post">' +
    '<label>Email <input type="email" name="email"></label>' +
    '<label>Password <input type="password" name="password"></label>' +
    "<button>Sign in</button></form>" +
    '<p>You do not have an account? <a href="/register">Create one</a>.</p></main>' +
    "<footer><p>Imprint of the Example Courier</p></footer></body></html>";
  const fewWords =
    "<!doctype html><html><head><title>Not found</title></head><body>" +
    "<h1>Page not found</h1><p>The page that you asked for does not exist.</p></body></html>";

  for (const page of [login, fewWords, "<html><body></body></html>", ""])
    assert.equal(extractArticle(page, "https://www.example.org/page"), null, page);
});

test("the HTML of a feed: the text stays, and the hostile content is removed", () => {
  const result = cleanHtml(
    '<p x-data="{ open: false }" x-init="open = true">One <b>bold</b> word.</p>' +
      '<p><img src="/img/one.jpg" alt="One" srcset="/img/one-2x.jpg 2x" sizes="100vw">' +
      '<a href="javascript:alert(1)">A link</a></p>' +
      '<p @click="alert(1)">Two &amp; three</p>',
    "https://example.org/news/",
  );

  assert.deepEqual(result, {
    html:
      "<p>One <b>bold</b> word.</p>" +
      '<p><img src="/api/fetch?url=https%3A%2F%2Fexample.org%2Fimg%2Fone.jpg" alt="One">' +
      "<a>A link</a></p>" +
      "<p>Two &amp; three</p>",
    images: ["/api/fetch?url=https%3A%2F%2Fexample.org%2Fimg%2Fone.jpg"],
  });
});

test("an element or an attribute that is not a part of an article text is removed", () => {
  const { html, images } = cleanHtml(
    '<base href="https://evil.example.org/">' +
      '<meta http-equiv="refresh" content="0;url=https://evil.example.org/">' +
      '<link rel="stylesheet" href="https://evil.example.org/a.css">' +
      "<style>p { color: red }</style>" +
      "<script>alert(1)</script>" +
      '<p style="color: red" onclick="alert(1)" :class="a" x-on:click="b" x-html="c" x-ignore' +
      ' id="app" class="hidden" data-x="1" background="https://evil.example.org/a.png">Text</p>' +
      '<iframe src="https://evil.example.org/frame"></iframe>' +
      '<object data="https://evil.example.org/a.swf"></object>' +
      '<embed src="https://evil.example.org/a.swf">' +
      '<form action="https://evil.example.org/"><input name="q" type="image" src="https://evil.example.org/a.png">' +
      "<button>Send</button><select><option>One</option></select><textarea>Area</textarea></form>" +
      '<video src="https://evil.example.org/a.mp4" poster="https://evil.example.org/a.jpg">' +
      '<source src="https://evil.example.org/a.webm"></video>' +
      '<audio src="https://evil.example.org/a.mp3"></audio>' +
      '<picture><source srcset="https://evil.example.org/a.webp">' +
      '<img src="https://example.org/a.jpg" onerror="alert(1)"></picture>' +
      '<svg><image href="https://evil.example.org/a.png"/></svg>' +
      '<template x-if="true"><p>Template</p></template>',
    "https://example.org/",
  );

  assert.equal(documentOf(html).querySelector(`${FORBIDDEN}, template`), null);
  assert.deepEqual(attributesOf(html), ["src"]);
  assert.ok(html.includes("<p>Text</p>"));
  assert.ok(!html.includes("evil.example.org"));
  assert.deepEqual(images, ["/api/fetch?url=https%3A%2F%2Fexample.org%2Fa.jpg"]);
});

test("an image without an http(s) address is removed, and an address is in the list once", () => {
  const { html, images } = cleanHtml(
    '<img src="https://example.org/b.jpg">' +
      '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">' +
      '<img alt="No address">' +
      '<img src="ftp://example.org/c.jpg">' +
      '<img src="https://exa mple.org/d.jpg">' +
      '<img src="a.jpg?x=1&amp;y=2">' +
      '<img src="//cdn.example.org/b.jpg">' +
      '<img src="https://example.org/b.jpg">',
    "https://example.org/news/",
  );
  const expected = [
    "/api/fetch?url=https%3A%2F%2Fexample.org%2Fb.jpg",
    "/api/fetch?url=https%3A%2F%2Fexample.org%2Fnews%2Fa.jpg%3Fx%3D1%26y%3D2",
    "/api/fetch?url=https%3A%2F%2Fcdn.example.org%2Fb.jpg",
  ];

  assert.deepEqual(sourcesOf(html), [...expected, expected[0]]);
  assert.deepEqual(images, expected);
});

test("a link is absolute and opens a new tab, or it loses its address", () => {
  const { html } = cleanHtml(
    '<a href="/a/1?x=1#top" target="_self" rel="opener">One</a>' +
      '<a href="#note">Two</a>' +
      '<a href="https://example.com/">Three</a>' +
      '<a href="mailto:desk@example.org">Four</a>' +
      '<a href="tel:+4900000">Five</a>' +
      '<a href="javascript:alert(1)">Six</a>' +
      '<a href="data:text/html,<script>alert(1)</script>">Seven</a>' +
      '<a name="eight">Eight</a>',
    "https://example.org/news/",
  );

  assert.deepEqual(linksOf(html), [
    ["https://example.org/a/1?x=1#top", ...NEW_TAB],
    ["https://example.org/news/#note", ...NEW_TAB],
    ["https://example.com/", ...NEW_TAB],
    ["mailto:desk@example.org", ...NEW_TAB],
    [null, null, null],
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ]);
});

test("without a base address, an absolute address stays and a relative address is removed", () => {
  const { html, images } = cleanHtml(
    '<img src="https://example.org/a.jpg"><img src="/b.jpg">' +
      '<a href="https://example.org/1">One</a><a href="/2">Two</a>',
    null,
  );

  assert.deepEqual(images, ["/api/fetch?url=https%3A%2F%2Fexample.org%2Fa.jpg"]);
  assert.deepEqual(sourcesOf(html), images);
  assert.deepEqual(linksOf(html), [
    ["https://example.org/1", ...NEW_TAB],
    [null, null, null],
  ]);
});

test("HTML without content gives an empty result", () => {
  assert.deepEqual(cleanHtml("", "https://example.org/"), { html: "", images: [] });
  assert.deepEqual(cleanHtml("Only text", "https://example.org/"), {
    html: "Only text",
    images: [],
  });
});
