# Kiosque

A feed reader for the phone. It reads RSS and Atom feeds, keeps the articles on the device, and
works without a network once the articles are in.

<p>
  <img src="screenshot-home.jpg" width="24%" alt="Home: unread counts per category and per feed, and a feed whose last fetch failed">
  <img src="screenshot-list.jpg" width="24%" alt="The articles of one category, dark theme: unread rows, read rows in grey, a saved mark">
  <img src="screenshot-reader.jpg" width="24%" alt="An article in the reader">
  <img src="screenshot-add-feed.jpg" width="24%" alt="Add a feed: the feed found at a site, its latest articles, and the category to put it in">
</p>

## What it does

The home screen lists the feeds by category, with the count of unread articles for each feed
and each category. "All unread" and "Saved" sit at the top. A feed without an icon shows its
initials, and a feed whose last fetch failed says so in place of its count.

When the app opens or comes back to the screen, it fetches every feed, unless the last fetch was
less than 15 minutes ago. Refresh does the same by hand. Each new article also gets its full text,
taken from its page with Readability, and its images. So an article reads the same on the train
as at home. An article is deleted 30 days after its fetch, unless it is saved or its feed still
lists it.

An article list opens on the unread articles. "All" adds the read ones, in grey. Opening an
article marks it read. A swipe to the left marks a row read or unread, and a swipe to the right
saves it. "Saved" is the one flag for "I like this" and "read it later". "Mark all read" clears
the list.

The reader shows the full article when the app has it. Until then, it shows the text from the
feed. When the page does not contain an article, a note under the text says so, with a link to
the original page.

To add a feed, paste the address of a site or of a feed. Kiosque reads the page for the feeds it
advertises, then tries the usual feed addresses. When a site has several feeds, you choose one.
Before you add it, you see its name and its three latest articles, and you pick a category.
The feeds screen, in Settings, is where you drag a feed to another place or another category.

Settings has the theme (light, dark or the system's), five colour sets, OPML import and export,
and a backup file. The backup contains the feeds, the categories, the read and saved articles,
the text of the saved ones, and the theme. It does not contain any image.

There is no account, no sync and no search. Everything stays in the browser.

## How it works

The page cannot read a feed on another site, so a Cloudflare Worker does it:
`GET /api/fetch?url=…` fetches the address and passes the answer back. It answers only requests
from the app's own pages. The answer comes with `content-security-policy: sandbox`, so the relay
cannot serve a page that runs on the app's origin. A cache in front of the Worker stores each
answer for as long as the other site's `Cache-Control` allows, and for at least 5 minutes
(1 hour for a page).

The rest runs in the browser. IndexedDB stores the feeds and the articles. A service worker
stores the app files and the images. Alpine and its Sort plugin, Readability, DOMPurify and the
two fonts are copied into `public/vendor/` by `npm run vendor`, and the page does not load any
file from another origin.

`docs/` has the requirements, the design decisions and the build plan.

## Running it

Node 26 (see `.nvmrc`).

```sh
npm install
npm run dev      # http://localhost:8787
npm test
npm run deploy   # to Cloudflare, as the Worker "kiosque"
```

## Credits

The screenshots show made-up feeds, articles and addresses. The photos come from Wikimedia
Commons:

- [Point Reyes Lighthouse in December 2019](https://commons.wikimedia.org/wiki/File:Point_Reyes_Lighthouse_in_December_2019.jpg), Frank Schulenburg, CC BY-SA 4.0
- [C Class Tram, Melbourne - Jan 2008](https://commons.wikimedia.org/wiki/File:C_Class_Tram,_Melbourne_-_Jan_2008.jpg), Diliff, CC BY 3.0
- [Jeseník train station 2025.01](https://commons.wikimedia.org/wiki/File:Jesen%C3%ADk_train_station_2025.01.jpg), Pudelek, CC BY-SA 4.0
- [Boats - harbour of Frontignan 001](https://commons.wikimedia.org/wiki/File:Boats_-_harbour_of_Frontignan_001.jpg), Christian Ferrer, CC BY 4.0
- [Man riding a bicycle in a snowstorm in Quebec city](https://commons.wikimedia.org/wiki/File:Man_riding_a_bicycle_in_a_snowstorm_in_Quebec_city,_Quebec,_Canada.jpg), Wilfredo Rodríguez, CC0
- [Vegetable market in Heraklion](https://commons.wikimedia.org/wiki/File:Vegetable_market_in_Heraklion.jpg), Hans Hillewaert, CC BY-SA 3.0
