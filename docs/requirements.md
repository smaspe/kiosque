# Kiosque — requirements

Kiosque is an RSS reader (name: answer 15).

Status: requirements gathered. Design: [design.md](design.md). Build plan: [build-plan.md](build-plan.md), approved by the user on 2026-12-17. The build started on 2026-12-17; the build plan lists the steps that are done.

## Goal

A simple RSS reader that replaces Flym, which fails to read some feeds.

## Process

1. Gather requirements, one question at a time. Record each answer here.
2. Design the screens with Claude design.
3. Delegate the implementation to subagents.

## Decided

- Track the read status of each article.
- Custom categories for feeds.
- Mark an article as favourite / read later (name and exact behaviour: open question 8).
- Pre-fetch articles so that they are available offline.
- PWA, not a native app.
- All data is local, on the device.
- Mobile first.
- **Hosting: Cloudflare Workers, free plan** (user, 2026-12-17). One Worker serves the app files and the relay. Facts from the Cloudflare Workers documentation ("Limits", updated 2026-12-15; "Static Assets, Billing and Limitations", updated 2026-11-12), read on 2026-12-17:
  - The free plan allows 100 Workers per account.
  - Requests for static files are free and unlimited. Requests that run the Worker (the relay) count.
  - The free plan allows 100,000 Worker requests per day for the whole account, so the relay shares the allowance with every other Worker of the account. Above the limit, the relay answers with an error until midnight UTC.
  - The free plan allows 10 ms of CPU time per request. The time that the Worker waits for the remote site does not count. Not measured: the CPU time of the relay.
  - The free plan allows 50 subrequests per request. The relay makes one per request, plus one per redirect.
  - Not done: the deploy. It is step 16 of the build plan.
- **Feed fetching goes through our own small relay** (answer 1). The relay receives a feed URL and returns the feed unchanged. It does not store any data of the user: no accounts, no subscriptions, no read status. A cache in front of it stores the answers of the remote sites for as long as their `Cache-Control` allows, and for at least 5 minutes (1 hour for a page). During the build, the relay is a Cloudflare Worker under `npx wrangler dev`: the Worker serves the app files and answers `/api` on one origin (build plan, decision 1). The hosted app uses the same Worker on the Cloudflare free plan.

- **Target browsers: Firefox on Android and Firefox on desktop** (answer 2). Other browsers are not excluded, but the app does not contain workarounds for their limits (for example, Safari's deletion of local data).
- **Offline, an article shows everything that it shows online** (answer 4): the full article text and its images. For each new article, the app requests the article page through the relay, extracts the readable content, and stores the text and the images. So the relay also fetches article pages and images, not only feeds.
- **The reader view shows the content from the feed at once, and fetches the full article when it is not stored on the device** (design review). The pre-fetch of full articles at each fetch stays (answer 4, confirmed on 2026-12-16), so the fetch from the reader view is the fallback.
- **The article list shows a thumbnail for an article that has one. The feed list shows the logo of a feed that has one** (design review). A feed without a logo shows its initial. The app stores thumbnails and logos for offline use. The logo of a feed is the icon of its site (the favicon), not the image that the feed declares (user, 2026-12-18): a feed image is often a wide wordmark, and the Guardian's 250×40 image was unreadable in the 24 px square.
- **"Add feed" is an action of the home screen, not of the settings** (design review).
- **When a site has several feeds, "Add a feed" shows the list of the feeds and the user chooses one** (build plan, decision 7).
- **The app fetches automatically when it opens, and on a manual refresh** (answer 5). The app does not have a setting for this (design review). The app skips the automatic fetch when the last fetch is less than 15 minutes old; the manual refresh always fetches (build plan, decision 8).
- **Categories are flat, and each feed is in exactly one category** (answer 6). A feed without a category is "uncategorised". When the user deletes a category, its feeds become uncategorised (build plan, decision 6). At the import of an OPML file with folders inside folders, the top-level folder of a feed is its category, and the app ignores the deeper levels (finding 6; build plan, decision 9).
- **An article becomes read when the user opens it** (answer 7). A scroll in the list does not change the read status. Assumed with the question and not contested: a manual read/unread toggle per article, "mark all as read" per feed and per category, and an "unread only" filter on every list.
- **One flag, "Saved"** (answer 8). It covers favourite and read later. The app has a "Saved" list. A saved article stays until the user removes the flag: the retention cleanup never deletes it.
- **When the user removes a feed, the app deletes the articles of the feed and keeps its saved articles** (build plan, decision 5). A kept article stays in "Saved" with the name of the feed.
- **The app deletes an article 30 days after the fetch, read or unread** (answer 9). The app does not have a setting for the number of days (design review). The cleanup after 30 days stays, with a fixed value (confirmed on 2026-12-16). The first version did not contain the cleanup; it is built since 2026-12-21 (code-review.md, finding 3). The cleanup of a feed runs at each fetch in which the feed answers. Saved articles stay. An article that the feed still lists also stays (assumption of the main session, 2026-12-21, not yet confirmed by the user): without its record, the next fetch adds the item again as a new, unread article. So an article of a feed that fails stays until the feed answers again. The stored images of a deleted article are deleted with it. Assumed with the question and not contested: the app asks Firefox for persistent storage (finding 7).
- **The app shows an article in its own reader view** (consequence of answer 4: the app stores the extracted text and images). Assumed, to confirm in the design step: the reader view has a link that opens the original page.
- **Import subscriptions from an OPML file**, categories included (answer 3b). The first use is the export from Flym.
- **Export: an OPML file and a backup file** (answer 11). The OPML file contains the feeds and the categories. The backup file also contains the read status, the saved articles and the settings, and the app can import it on another device. The backup file does not contain the images of the saved articles: after an import, the app fetches them again (build plan, decision 10).
- **The frontend does not have a build step or a packaging step** (answer 14b, first part). The browser runs the files as they are in the repo: HTML, CSS and JavaScript modules. Consequences:
  - The frontend is JavaScript, not TypeScript: a browser does not run TypeScript. The first version does not have type checks through JSDoc comments (build plan, decision 11).
  - JSX and Svelte are excluded: both need a compiler.
  - Assumed: a library is a file copied into the repo, not a file loaded from a CDN when the app runs. The app must work offline and must not depend on a third party.
  - This constraint applies to the frontend. The relay is not covered.
- **The frontend uses Alpine, without a build step** (answer 14b, second part; finding 9). A copy of Alpine is in the repo, in `public/vendor/`. Preact with HTM is rejected: the user finds HTM ugly and the framework too much.
- **A screen is a part file, loaded as a custom tag; a row is plain markup** (answer 14c; finding 10). Each screen (feed list, article list, reader view, settings) is an HTML file that the loader `js/parts.js` mounts as a custom element. A screen reads its data from a shared Alpine store. A repeated item inside an `x-for` (an article row, a feed row) is markup in the file of its screen, not a part.
- **The look is print-like** (answer 12): a newsstand. A serif for headlines and article text, a paper-coloured light theme and a dark theme, one accent colour, a lot of white space. Assumed with the question and not contested: the theme follows the system, with a manual switch.
- **No search in the first version** (answer 13).
- **No sync between devices.** Each device has its own data. The backup file is the only way to copy data from one device to another.

## Findings

1. **A web page cannot read most feeds directly.** Test on 2026-12-16: a page on `example.com` called `fetch` on 10 well-known feeds. 9 were reachable but not readable, because the feed's server does not allow other sites to read it (CORS). Blocked: hnrss.org, theverge.com, arstechnica.com, lemonde.fr, xkcd.com, theguardian.com, github.blog, lwn.net, bbc.co.uk. Readable: nasa.gov. A native app such as Flym does not have this limit. A PWA does, so it needs something between the app and the feeds.
2. **Public relays are not a usable base.** Test on 2026-12-16: a page on `example.com` requested `https://xkcd.com/rss.xml` through 7 public relays, without an account.
   - Failed: allorigins.win (timeout after 20 s), codetabs.com, thingproxy.freeboard.io, proxy.cors.sh (no readable answer), cors-anywhere demo (403, manual opt-in), corsproxy.io (401, API key required).
   - Worked: rss2json.com. It does not return the feed: it returns its own JSON conversion. Its plans page states for the free plan: 20 feeds, each feed updated every 24 h. Its docs state: 10 items per feed by default, and `count` needs an API key.

3. **Firefox cannot refresh feeds while the app is closed.** MDN browser-compat data, read on 2026-12-16: Firefox on desktop and on Android does not support Periodic Background Sync (`PeriodicSyncManager`), Background Sync (`SyncManager`) or Background Fetch (`BackgroundFetchManager`). Chrome on Android supports all three. So on the target browsers, the app fetches feeds only while it is open.
4. **Firefox supports what offline storage needs.** Same source: service workers (Firefox 44), IndexedDB, and `StorageManager.persist()` (Firefox 57), on desktop and on Android.
5. **Firefox does not install the app as a separate app.** MDN, "Making PWAs installable", read on 2026-12-16: Firefox on desktop does not install a PWA from a manifest. Firefox on Android adds a home-screen shortcut that opens the site in the browser.
6. **OPML supports flat lists, nested folders and several categories per feed.** OPML 2.0 spec (`https://opml.org/spec2.opml`), read on 2026-12-16:
   - A feed is an `<outline type="rss">` with the required attributes `text` and `xmlUrl`, and the optional attributes `title`, `htmlUrl`, `description`, `language`, `version`.
   - An `<outline>` can contain `<outline>` elements to any depth. A folder is an outline that contains feed outlines. The spec states that most subscription lists are flat and that some processors do not preserve the structure.
   - The optional `category` attribute contains comma-separated values. A value with slashes is a path (`/Boston/Weather`). A value without slashes is a tag.
   - A processor ignores the attributes that it does not understand.
   - Not checked: what Flym writes in its export.
7. **Firefox's storage limit is large.** MDN, "Storage quotas and eviction criteria", read on 2026-12-16: by default (best-effort), an origin can store the smaller of 10% of the disk and 10 GiB, and Firefox can delete this data when the device lacks space. With persistent storage (`navigator.storage.persist()`), the limit is 50% of the disk and only the user can delete the data. Firefox asks the user for permission in a popup.
8. **Preact documents a workflow without a build step.** Preact guide, "No-Build Workflows", read on 2026-12-16: the page loads Preact as JavaScript modules through an import map, and components use HTM tagged templates in place of JSX (`` html`<button onClick=${action}>` ``). Hooks work as in React. Preact must exist as one copy only in the app. MDN browser-compat data, same day: Firefox supports JavaScript modules since version 60, import maps since version 108, and module service workers since version 147, on desktop and on Android.
9. **An Alpine app without a build step** (2026-12-16):
   - The files in `public/` are the files that the browser runs.
   - Alpine 3.17.0 is a file in `public/vendor/`, with its licence. The page loads code and fonts from its own origin only.
   - The URL hash is the route.
   - `public/sw.js` is the service worker. `public/first.js` registers it: the page does not contain any inline script, because the Content-Security-Policy is `script-src 'self' 'unsafe-eval'` (`'unsafe-eval'` is for Alpine).
   - One Cloudflare Worker serves `public/` and answers `/api/*`. The page and the API have the same origin, so CORS does not apply between them. The relay is an `/api` route.
   - Tests run with `node --test`, without a dependency, on the files in `public/js/model/`.
10. **Alpine templates as files, loaded as custom tags** (2026-12-16): a loader fetches each `parts/<name>.html` and defines a custom element that puts the markup into itself. It does not use shadow DOM, so the page's CSS applies and Alpine initialises the markup.
11. **Risk to check: article content is third-party HTML.** The Content-Security-Policy does not stop an Alpine expression that reaches the page in injected markup. The reader view shows HTML from article pages. So the app must sanitise that HTML and must stop Alpine from reading it. How (Alpine's `x-ignore`, Alpine's CSP build, a sandboxed frame): not checked.
12. **Ars Technica does not split the articles of its current feed into pages.** Test on 2026-12-16: the 20 articles of `https://arstechnica.com/feed/` were fetched. None contains a `link rel="next"`, a link to the same path with a page number, or a `page=` link. The longest page has about 2,500 words. So none of the test feeds needs support for articles on several pages today. If a feed needs it: when a page declares its next page, the extractor can request the next pages and join the text. A site without such a marker needs its own rule.

## Test cases

Each feed was read in the browser on 2026-12-16, from a page on the feed's own host. All are valid RSS 2.0. The lengths are those of the first item.

| Outlet | Feed URL | Items | Text in the feed | Images in the feed |
|---|---|---|---|---|
| The Local Germany | `https://feeds.thelocal.com/rss/de` (the home page advertises `https://feeds.thelocal.com/rss/builder/de`, same content) | 20 | `description`, 233 characters | `enclosure` |
| The Guardian, world news | `https://www.theguardian.com/world/rss` | 45 | `description`, 801 characters | `media:content` |
| The Georgia Straight | `https://www.straight.com/rss.xml` (the home page does not advertise a feed) | 100 | `description`, 54 characters | `media:content` |
| Ars Technica | `https://feeds.arstechnica.com/arstechnica/index` | 20 | `description`, 105 characters; `content:encoded`, 1004 characters | `media:content` |
| France 24 (French) | `https://www.france24.com/fr/rss` | 24 | `description`, 612 characters | `enclosure`, `media` |
| franceinfo | `https://www.franceinfo.fr/titres.rss` (per section: `https://www.franceinfo.fr/monde.rss`) | 30 | `description`, 235 characters | `enclosure` |

- The Guardian fails in Flym (answer 3). Flym's error: not known.
- No feed contains the full article. So the full-text extraction is needed for every test case.
- The Georgia Straight tests feed discovery: the home page does not contain a `link rel="alternate"` for the feed.
- Not checked: Le Monde and RFI (the browser tool needs the user to request these sites by name).

## Open questions (queue, in order)

None. Details that are not decided are marked "not decided" or "to check" in the sections above. Each decision of the section "Decisions needed" of [build-plan.md](build-plan.md) has an answer. What stays open:

- two checks of the sanitising of article HTML, which step 5 of the build plan tests (finding 11).

## Answers log

1. (2026-12-16) How does the app fetch feeds that block browser requests? → Own small relay. Public relays rejected: finding 2.
2. (2026-12-16) Which devices and browsers? → Firefox on Android and Firefox on desktop. Other browsers: not excluded, no workarounds for their limits.
3. (2026-12-16) Which feeds fail in Flym? → The Guardian at least. Others: not sure.
3b. (2026-12-16) Import the Flym subscriptions from an OPML file? → Yes.
4. (2026-12-16) Offline, what must an article show? → Everything, as if online: full text and images.
5. (2026-12-16) When does the app fetch new articles? → Automatically on open, plus manual refresh.
6. (2026-12-16) Shape of categories? → Flat, one category per feed.
7. (2026-12-16) When does an article become read? → On open.
8. (2026-12-16) One flag or two for favourite / read later? → One flag, "Saved".
9. (2026-12-16) How long does the app keep an article that is not saved? → 30 days, adjustable.
10. Not asked: answer 4 decides it (reader view in the app).
11. (2026-12-16) What does the app export for backup? → An OPML file and a backup file.
13. (2026-12-16) Search in the first version? → No.
14. (2026-12-16) Language and framework? → A lighter framework than React. Which one: question 14b.
14b. (2026-12-16) Which lighter framework? → First part: no build step and no packaging step for the frontend. Second part: Alpine. HTM is ugly, and Preact is more framework than needed.
14c. (2026-12-16) Part files or one `index.html`? → Part files for screens, plain markup for rows.
15. (2026-12-16) Name of the app? → Kiosque. Not checked against existing apps.
12. (2026-12-16) Which look does the design step start from? → Print-like.
- (2026-12-16) Design review, first round: the dark background is too dark; the Unread / All control is ugly; the article list shows a thumbnail if available; the feed list shows a logo if available.
- (2026-12-16) Design review, second round: "Add feed" does not need to be in the settings; drop "Fetch on open, if older than" (confusing); leave out "Keep articles for"; the article page shows the content from the feed and fetches the full article if it is not present locally; question about articles on several pages, like Ars Technica (finding 12).
- (2026-12-16) Does the app still pre-fetch full articles at each fetch? → Yes.
- (2026-12-16) Design review, third round: the line "30 articles ready offline · updated 08:12" under the article list is not needed.
- (2026-12-16) Does the app still delete an article after a fixed 30 days? → Yes, although the first version does not need it.
- (2026-12-16) Design the "Add feed" flow, "Manage feeds and categories" and the states before the build plan? → Yes. The desktop layout can wait.
- (2026-12-16) Are the eight new screens good as they are? → Yes. Next: the build plan ([build-plan.md](build-plan.md)).
- (2026-12-16) Build plan, decision 1: how does the relay run during the build? → A Cloudflare Worker under wrangler.
- (2026-12-16) Build plan, decision 2: make the folder a git repository now? → No git yet.
- (2026-12-16) Build plan, decision 3: may the tests use `jsdom` and `fake-indexeddb` as test-only dependencies? → Yes, both.
- (2026-12-16) Build plan, decision 4: approve the copy of Alpine and the downloads of Readability, DOMPurify, Newsreader and Inter into `public/vendor/`? → Yes, all of them.
- (2026-12-16) Build plan, decision 5: when the user removes a feed, does the app delete its articles and keep the saved ones? → Yes, keep saved.
- (2026-12-16) Build plan, decision 6: when the user deletes a category, do its feeds become uncategorised? → Yes.
- (2026-12-16) Build plan, decision 7: for a site with several feeds, does the app take the first feed? → No: show a list.
- (2026-12-17) Build plan, decision 8: does the app skip the fetch on open when the last fetch is less than 15 minutes old? → Yes, 15 minutes.
- (2026-12-17) Build plan, decision 9: in a nested OPML file, is the top-level folder of a feed its category? → Yes, top level.
- (2026-12-17) Build plan, decision 10: does the backup file leave out the images of the saved articles? → Yes, no images.
- (2026-12-17) Build plan, decision 11: does the first version go without type checks on the JavaScript? → Yes, no type checks.
- (2026-12-17) Do you approve the build plan? → Approve the plan. The approval covers the technical choices, the steps, and three assumptions (a fetch run in which every feed failed does not count for the 15 minutes; at an OPML import, a feed outside every folder is uncategorised; the import does not read the `category` attribute). The approval does not start the build.
- (2026-12-17) Hosting, stated by the user: the Cloudflare free plan.
- (2026-12-16) Test cases given by the user: The Local Germany, The Guardian world news, The Georgia Straight, Ars Technica, plus French outlets to suggest. Suggested and checked: France 24, franceinfo.
