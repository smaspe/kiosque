import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";

// The browser has a `DOMParser`. Node does not have one.
globalThis.DOMParser = new JSDOM().window.DOMParser;
const { parseFeed } = await import("../public/js/feed.js");

// A fixture has the structure of the feed of one outlet, with invented text.
const fixture = (name) => readFileSync(new URL(`fixtures/${name}.xml`, import.meta.url), "utf8");

// An RSS 2.0 feed with these items.
const rss = (items, channel = "") =>
  `<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>${channel}${items}</channel></rss>`;

test("The Local: the image is the enclosure, and the white space around a value is removed", () => {
  assert.deepEqual(parseFeed(fixture("thelocal")), {
    title: "The Example Local",
    link: "https://feeds.example.org/",
    items: [
      {
        id: "town-council-votes-to-repaint-the-harbour-lighthouse",
        title: "Town council votes to repaint the harbour lighthouse",
        link: "https://www.example.org/20261217/town-council-votes-to-repaint-the-harbour-lighthouse",
        date: Date.parse("2026-12-17T12:44:42Z"),
        html: "The council of an invented town chose a new colour for its lighthouse after a long debate.",
        image:
          "https://assets.example.org/cdn-cgi/plain/https://api.example.org/wp-content/uploads/2026/12/lighthouse.jpg@webp",
      },
      {
        id: "five-invented-words-for-the-first-snow-of-the-year",
        title: "Five invented words for the first snow of the year",
        link: "https://www.example.org/20261216/five-invented-words-for-the-first-snow-of-the-year",
        date: Date.parse("2026-12-16T07:05:00Z"),
        html: "A short list of words that nobody uses, for readers who like the winter.",
        image:
          "https://assets.example.org/cdn-cgi/plain/https://api.example.org/wp-content/uploads/2026/12/snow.jpg@webp",
      },
    ],
  });
});

test("The Guardian: the image is the widest media:content, and the description is HTML", () => {
  assert.deepEqual(parseFeed(fixture("guardian")), {
    title: "World news | The Example",
    link: "https://www.example.org/world",
    items: [
      {
        id: "https://www.example.org/world/2026/dec/17/islands-only-bakery-reopens-after-a-year",
        title: "Island’s only bakery reopens after a year",
        link: "https://www.example.org/world/2026/dec/17/islands-only-bakery-reopens-after-a-year",
        date: Date.parse("2026-12-17T09:45:09Z"),
        html:
          "<p>The baker says that the oven is new but the recipe is not </p>" +
          "<p>The only bakery of an invented island opened its doors again, according to " +
          '<a href="https://www.example.org/world/2025/may/02/bakery-closes">an earlier report</a>.</p> ' +
          '<a href="https://www.example.org/world/2026/dec/17/islands-only-bakery-reopens-after-a-year">Continue reading...</a>',
        image:
          "https://i.example.org/img/media/bakery/master/1650.jpg?width=700&quality=85&auto=format&fit=max&s=ccc333",
      },
      {
        id: "https://www.example.org/world/2026/dec/16/night-train-between-two-invented-capitals-returns",
        title: "Night train between two invented capitals returns",
        link: "https://www.example.org/world/2026/dec/16/night-train-between-two-invented-capitals-returns",
        date: Date.parse("2026-12-16T22:10:00Z"),
        html:
          "<p>The first departure is full, the operator says</p>" +
          "<p>A night train runs again between two capitals that do not exist.</p> " +
          '<a href="https://www.example.org/world/2026/dec/16/night-train-between-two-invented-capitals-returns">Continue reading...</a>',
        image:
          "https://i.example.org/img/media/train/master/2400.jpg?width=700&quality=85&auto=format&fit=max&s=fff666",
      },
    ],
  });
});

test("The Georgia Straight: the feed does not have a title, and the dates are ISO 8601", () => {
  assert.deepEqual(parseFeed(fixture("straight")), {
    title: "",
    link: "https://www.example.org/rss.xml",
    items: [
      {
        id: "https://www.example.org/city-culture/a-guess-at-the-score-of-an-invented-cup-final",
        title: "A guess at the score of an invented cup final",
        link: "https://www.example.org/city-culture/a-guess-at-the-score-of-an-invented-cup-final",
        date: Date.parse("2026-12-16T22:18:09Z"),
        html: "We put our thinking caps on.",
        image:
          "https://www.example.org/files/v3/styles/gs_thumbnail/public/images/26/12/cup_final.jpg?itok=AbCdEfGh",
      },
      {
        id: "https://www.example.org/music/ten-invented-concerts-for-a-rainy-week",
        title: "Ten invented concerts for a rainy week",
        link: "https://www.example.org/music/ten-invented-concerts-for-a-rainy-week",
        date: Date.parse("2026-12-15T16:02:44Z"),
        html: "None of these bands exist.",
        image:
          "https://www.example.org/files/v3/styles/gs_thumbnail/public/images/26/12/concerts.jpg?itok=IjKlMnOp",
      },
    ],
  });
});

test("Ars Technica: the html is content:encoded, not the description", () => {
  assert.deepEqual(parseFeed(fixture("arstechnica")), {
    title: "Example Technica",
    link: "https://example.org",
    items: [
      {
        id: "https://example.org/gadgets/2026/12/startup-builds-a-quiet-keyboard-for-libraries/",
        title: 'Startup builds a "quiet" keyboard for libraries',
        link: "https://example.org/gadgets/2026/12/startup-builds-a-quiet-keyboard-for-libraries/",
        date: Date.parse("2026-12-17T13:00:01Z"),
        html:
          '<p><span class="body lead-in-text">For people who type</span> in ' +
          '<a class="text link" href="https://example.org/story/libraries/">a library</a>, every key is a small noise.</p>\n' +
          '<p class="paywall">An invented startup wants to change that with foam & felt.</p>' +
          '<p><a href="https://example.org/gadgets/2026/12/startup-builds-a-quiet-keyboard-for-libraries/">Read full article</a></p>\n' +
          '<p><a href="https://example.org/gadgets/2026/12/startup-builds-a-quiet-keyboard-for-libraries/#comments">Comments</a></p>',
        // The media:content is wider than the media:thumbnail that it contains.
        image: "https://cdn.example.org/wp-content/uploads/2026/12/keyboard-1152x648.jpg",
      },
      {
        id: "https://example.org/science/2026/12/lawmakers-ask-for-operation-example-against-an-invented-pest/",
        title: 'Lawmakers ask for "Operation Example" against an invented pest',
        link: "https://example.org/science/2026/12/lawmakers-ask-for-operation-example-against-an-invented-pest/",
        date: Date.parse("2026-12-15T19:44:38Z"),
        html:
          "<p>Cases of an invented pest are up, and the lawmakers of an invented state want help.</p>\n" +
          '<p><a href="https://example.org/science/2026/12/lawmakers-ask-for-operation-example-against-an-invented-pest/">Read full article</a></p>\n' +
          '<p><a href="https://example.org/science/2026/12/lawmakers-ask-for-operation-example-against-an-invented-pest/#comments">Comments</a></p>',
        // This media:content does not state a width, and its media:thumbnail does.
        image: "https://cdn.example.org/wp-content/uploads/2025/05/pest-two-larvae-500x372.png",
      },
    ],
  });
});

test("France 24: the image is the media:thumbnail, and an item can be without text and image", () => {
  assert.deepEqual(parseFeed(fixture("france24")), {
    title: "Exemple 24 - Infos, news & actualités - L'information inventée en direct",
    link: "https://www.example.org/fr/",
    items: [
      {
        id: "22222222-f96c-11f1-a13f-3f36bd14462b",
        title: "Le marché aux fleurs d'une ville inventée : un siècle d'histoire",
        link: "https://www.example.org/fr/%C3%A9missions/focus/20261217-le-march%C3%A9-aux-fleurs-d-une-ville-invent%C3%A9e-un-si%C3%A8cle-d-histoire",
        date: Date.parse("2026-12-17T13:16:43Z"),
        html: "Dans une ville qui n'existe pas, le marché aux fleurs fête ses cent ans. Les fleuristes racontent leur métier.",
        image:
          "https://s.example.org/media/display/11111111-f96b-11f1-af91-93f4f5b28d02/w:1024/p:16x9/MARCHE-AUX-FLEURS.jpg",
      },
      {
        id: "33333333-fa17-11f1-b011-ddd49a01f059",
        title: "🔴  En direct : une journée inventée, minute par minute",
        link: "https://www.example.org/fr/france/20261217-en-direct-une-journ%C3%A9e-invent%C3%A9e-minute-par-minute",
        date: Date.parse("2026-12-17T12:50:01Z"),
        html: "",
        image: null,
      },
      {
        id: "55555555-fa18-11f1-a6ad-f502aed67068",
        title: 'Hommage à une boulangère inventée : le maire salue "une voix du quartier"',
        link: "https://www.example.org/fr/france/20261217-hommage-%C3%A0-une-boulang%C3%A8re-invent%C3%A9e",
        date: Date.parse("2026-12-17T12:52:51Z"),
        html: "Le maire d'une commune qui n'existe pas a rendu hommage à une boulangère du quartier.",
        image:
          "https://s.example.org/media/display/44444444-fa0a-11f1-b36d-dda51d11c6f2/w:1024/p:16x9/Boulangere.png",
      },
    ],
  });
});

test("franceinfo: the image is the enclosure, and the link keeps its fragment", () => {
  assert.deepEqual(parseFeed(fixture("franceinfo")), {
    title: "exempleinfo - Les Titres",
    link: "https://www.example.org/titres/",
    items: [
      {
        id: "https://www.example.org/societe/videos-cinq-sequences-inventees-d-une-ceremonie-qui-n-a-pas-eu-lieu_8333208.html#xtor=RSS-3-[lestitres]",
        title: "Cinq séquences inventées d'une cérémonie qui n'a pas eu lieu",
        link: "https://www.example.org/societe/videos-cinq-sequences-inventees-d-une-ceremonie-qui-n-a-pas-eu-lieu_8333208.html#xtor=RSS-3-[lestitres]",
        date: Date.parse("2026-12-17T12:34:36Z"),
        html: `La maire d'une ville inventée a salué, jeudi, une "voix du quartier", devant une foule qui n'existe pas.`,
        image:
          "https://www.example.org/pictures/aaaaBBBBccccDDDD/0x94:1200x769/432x243/filters:format(jpg)/2026/12/17/ceremonie.jpg",
      },
      {
        id: "https://www.example.org/meteo/neige/une-vigilance-inventee-pour-la-neige-dans-trois-departements_8333100.html#xtor=RSS-3-[lestitres]",
        title: "Météo : une vigilance inventée pour la neige dans trois départements",
        link: "https://www.example.org/meteo/neige/une-vigilance-inventee-pour-la-neige-dans-trois-departements_8333100.html#xtor=RSS-3-[lestitres]",
        date: Date.parse("2026-12-17T10:02:10Z"),
        html: "Les trois départements n'existent pas, et la neige non plus.",
        image:
          "https://www.example.org/pictures/eeeeFFFFggggHHHH/0x0:1200x675/432x243/filters:format(jpg)/2026/12/17/neige.jpg",
      },
    ],
  });
});

test("an Atom feed", () => {
  assert.deepEqual(parseFeed(fixture("atom")), {
    title: "The Example Journal",
    // The link with the rel "self" is the address of the feed, not of the site.
    link: "https://example.org/journal/",
    items: [
      {
        id: "tag:example.org,2026:journal/lake",
        title: "A walk around an invented lake",
        link: "https://example.org/journal/lake",
        date: Date.parse("2026-12-17T08:30:00Z"),
        html: "<p>The path around the lake is <em>six</em> kilometres long.</p>",
        image: "https://example.org/journal/lake-320.jpg",
      },
      {
        id: "tag:example.org,2026:journal/birds",
        title: "A list of invented birds",
        link: "https://example.org/journal/birds",
        date: Date.parse("2026-12-15T18:45:12Z"),
        html: "<p>None of these birds exist.</p>",
        image: null,
      },
    ],
  });
});

test("an Atom text of the type xhtml keeps its elements, and an empty content gives the summary", () => {
  const xhtml = (name, text) =>
    `<${name} type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml">${text}</div></${name}>`;
  const { items } = parseFeed(
    '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>one</id>' +
      xhtml(
        "content",
        '<p>A <a href="/lake">lake</a> &amp; a hill.</p><p/><p>A map:<br/><img src="map.png"/></p>',
      ) +
      "</entry><entry><id>two</id>" +
      xhtml("content", "") +
      xhtml("summary", "<p>Summary.</p>") +
      "</entry></feed>",
  );

  assert.deepEqual(
    items.map((item) => item.html),
    [
      '<p>A <a href="/lake">lake</a> &amp; a hill.</p><p></p><p>A map:<br><img src="map.png"></p>',
      "<p>Summary.</p>",
    ],
  );
});

test("a text that is not an RSS 2.0 feed or an Atom feed gives null", () => {
  for (const text of [
    "",
    "not a feed",
    '<!doctype html><html><head><title>Example</title><link rel="alternate" type="application/rss+xml" href="/feed"></head><body><p>Text<br></body></html>',
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Example</title></head><body><p>Text</p></body></html>',
    '{"version":"https://jsonfeed.org/version/1.1","title":"Example","items":[]}',
    '<rss version="2.0"><channel><title>Example</title><item><title>Cut in the mid',
    '<rss version="2.0"><channel><title>A & B</title></channel></rss>',
    '<rss version="2.0"/>',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/"><channel><title>Example</title></channel><item><title>One</title><link>https://example.org/1</link></item></rdf:RDF>',
    "<feed><title>Example</title></feed>",
  ])
    assert.equal(parseFeed(text), null, text);
});

test("an item without guid uses its link as id", () => {
  const { items } = parseFeed(rss("<item><link>https://example.org/1</link></item>"));

  assert.equal(items[0].id, "https://example.org/1");
});

test("an item without link uses its guid as link, when the guid is the address of its page", () => {
  const { items } = parseFeed(
    rss(
      "<item><guid>https://example.org/1</guid></item>" +
        '<item><guid isPermaLink="true">https://example.org/2</guid></item>' +
        '<item><guid isPermaLink="false">https://example.org/3</guid></item>' +
        "<item><guid>tag:example.org,2026:4</guid></item>" +
        "<item><guid>https://example.org/?p=5</guid><link>https://example.org/5</link></item>",
    ),
  );

  assert.deepEqual(
    items.map((item) => item.link),
    ["https://example.org/1", "https://example.org/2", null, null, "https://example.org/5"],
  );
});

test("an item without id and without link is skipped", () => {
  const { items } = parseFeed(
    rss(
      "<item><guid>one</guid></item>" +
        "<item><title>Two</title><description>Text</description></item>" +
        "<item><link>https://example.org/3</link></item>",
    ),
  );

  assert.deepEqual(
    items.map((item) => item.id),
    ["one", "https://example.org/3"],
  );
});

test("an Atom entry without id uses its link as id, and without both it is skipped", () => {
  const { items } = parseFeed(
    '<feed xmlns="http://www.w3.org/2005/Atom">' +
      '<entry><link href="https://example.org/1"/></entry>' +
      "<entry><title>Two</title></entry>" +
      "</feed>",
  );

  assert.deepEqual(
    items.map((item) => item.id),
    ["https://example.org/1"],
  );
});

test("a value that the feed does not contain is empty", () => {
  assert.deepEqual(parseFeed(rss("<item><guid>one</guid></item>")), {
    title: "",
    link: null,
    items: [{ id: "one", title: "", link: null, date: null, html: "", image: null }],
  });
});

test("a date that is not a date gives null", () => {
  const { items } = parseFeed(rss("<item><guid>one</guid><pubDate>yesterday</pubDate></item>"));

  assert.equal(items[0].date, null);
});

test("a relative address is resolved against the site of the feed", () => {
  const item =
    '<item><link>/a/1?x=1#top</link><enclosure url="img/1.jpg" type="image/jpeg"/></item>';
  const withSite = parseFeed(rss(item, "<link>https://example.org/news/</link>"));
  const withoutSite = parseFeed(rss(item));

  assert.equal(withSite.items[0].link, "https://example.org/a/1?x=1#top");
  assert.equal(withSite.items[0].id, "https://example.org/a/1?x=1#top");
  assert.equal(withSite.items[0].image, "https://example.org/news/img/1.jpg");
  assert.equal(withoutSite.items[0].link, "/a/1?x=1#top");
  assert.equal(withoutSite.items[0].image, "img/1.jpg");
});

test("the image is the widest media image that states a width", () => {
  const { items } = parseFeed(
    rss(
      "<item><guid>one</guid>" +
        '<media:content url="https://example.org/none.jpg"/>' +
        '<media:thumbnail url="https://example.org/140.jpg" width="140"/>' +
        '<media:content url="https://example.org/1200.jpg" width="1200"/>' +
        '<media:content url="https://example.org/700.jpg" width="700"/>' +
        '<enclosure url="https://example.org/enclosure.jpg" type="image/jpeg"/>' +
        "</item>",
    ),
  );

  assert.equal(items[0].image, "https://example.org/1200.jpg");
});

test("the image is the first media image when none states a width", () => {
  const { items } = parseFeed(
    rss(
      "<item><guid>one</guid>" +
        '<enclosure url="https://example.org/enclosure.jpg" type="image/jpeg"/>' +
        '<media:group><media:thumbnail url="https://example.org/first.jpg"/></media:group>' +
        '<media:content url="https://example.org/second.jpg" medium="image"/>' +
        "</item>",
    ),
  );

  assert.equal(items[0].image, "https://example.org/first.jpg");
});

test("a media:content or an enclosure that is not an image is not the image", () => {
  const notImages =
    '<media:content url="https://example.org/film.mp4" medium="video" width="1920"/>' +
    '<media:content url="https://example.org/sound.mp3" type="audio/mpeg"/>' +
    '<enclosure url="https://example.org/sound.mp3" type="audio/mpeg" length="1"/>';
  const { items } = parseFeed(
    rss(
      `<item><guid>one</guid>${notImages}</item>` +
        `<item><guid>two</guid>${notImages}<enclosure url="https://example.org/2.png" type="image/png"/></item>`,
    ),
  );

  assert.equal(items[0].image, null);
  assert.equal(items[1].image, "https://example.org/2.png");
});
