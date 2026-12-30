# Kiosque — design

Status: phone screens, accepted by the user on 2026-12-16. The first five screens had three rounds of review. No code yet.

The user edits the canvas by hand. Read an artboard from the canvas before a change, and change it in place: a local copy can be out of date.

Canvas: <https://claude.ai/artifact/8zSgKa64g6mwwBMgAFsdHH> (private to its owner). The canvas files are the source of the design. This file records the decisions and what is missing.

## Look

A Parisian newsstand: newsprint paper, ink, and the dark green of a kiosk as the only accent. Square corners, hairline rules, a double rule under a masthead. Type does the work: the screens do not contain cards, shadows or gradients.

| Token | Light | Dark |
|---|---|---|
| Ground | `#F5F2EA` | `#262722` |
| Text | `#1B1B19` | `#F1EFE7` |
| Secondary text | `#4B4944` | `#C2BDAF` |
| Text of a read article | `#595650` | `#AFAB9E` |
| Hairline rule | `#D8D3C6` | `#3E3F38` |
| Strong rule | `#1B1B19` | `#6B6C63` |
| Accent (unread, saved, primary button) | `#1F5A44` | `#8CCBAE` |
| Error, destructive action | `#9A3B2E` | `#E39A8C` (user, 2026-12-17) |

The dark ground is a warm dark grey, not black: the first version (`#141513`) was too dark to be comfortable.

In each colour set, light and dark, the contrast against the ground is 13 or more for the text, 8 for the secondary text and 6.5 for the text of a read article (user, 2026-12-24: the first values, about 6 and 4.7 in the light theme, were too low to read well). The canvas has the first values.

Type:

- Newsreader (serif) for the masthead, headlines, feed names and article text. Article text is 20 px with a line height of 1.6. The app overrides the ascent of Newsreader (97.5% in place of the 74% of the file), so the capitals are in the middle of a line, as those of Inter are; without it, a text is 2 px above the middle of a row or of a field (user, 2026-12-18).
- Inter (sans) for small labels, counts and controls. Labels are 13 px, uppercase, with letter spacing. The date line of Home and the initials of a feed without a logo are 12 px, the smallest text of the app.
- The text of the app is 2 px larger than on the canvas, except the titles of 30 px or more, the date line and the initials (user, 2026-12-24: the text was a little too small).
- The canvas loads both from Google Fonts. The app must contain a copy of the font files (requirements: no file from a CDN when the app runs). Licences: to check when the files are copied.

## Rules

- **Read status in a list.** An unread article has a green dot and a green source label. A read article is grey. Both have a semi-bold headline, and a row has the same height in both states: an article that becomes read does not move the rows under it (user, 2026-12-25). In the same way, a feed on Home keeps its weight when its articles are read. The artboards show a lighter weight for a read article. A row does not show the text of the article: the headline is enough (user, 2026-12-22). The artboards "Article list" show a description; `ArticlesHeadlines.dc.html` shows the rule.
- **Thumbnail.** A row of the article list shows a 72 px square thumbnail at the right when the article has an image. A row without an image uses the full width. The thumbnail of a read article is dimmed.
- **Feed logo.** A row of the feed list shows a 24 px logo before the name. The logo is the icon of the feed's site. A feed without a logo shows its initials in an outlined square: the first character of each of the first two words of its name, in upper case ("TL" for "The Local Germany"); a name with one word gives one initial (user, 2026-12-18). On the canvas, the filled squares with initials are stand-ins for real logos.
- **No short change of the layout.** An action of the user does not move the content of the screen for a short time when the content is not the object of the action. A mark of progress does not take a place of its own, also not an empty one that makes the rest look off centre: the progress bar of Home is drawn in the space between the double rule and "All unread" (user, 2026-12-18).
- **Age.** A row of the article list shows the age of an article for the first seven days ("25 min ago", "3 h ago", "2 d ago": without "ago", a small number of minutes looks like a reading time), then its date ("11 Dec", or "31 Dec 2025" for another year than the current one) (user, 2026-12-18).
- **Bottom bar of Home.** The bar stays fixed at the bottom of the window, and a long feed list scrolls behind it (user, 2026-12-18).
- **Filter.** "Unread" and "All" are two text tabs on a rule. The selected tab has a thick underline. "Unread" shows its count in the accent colour. The first version (two filled blocks in a frame) was rejected.
- **Settings contain only what the user must decide.** The fetch interval and the retention period are not settings.
- **Error.** An error always has an icon and a text in the error colour. The colour alone never gives the information.
- **Add a feed.** The user gives the address of a site or of a feed. The app looks for the feed, then shows its name, its address and its three latest articles before the user adds it. The user chooses the category on the same screen. When the site advertises several feeds, the app first shows the list of the feeds, and the user chooses one.
- **Settings and the feeds screen, against the artboards** (user, 2026-12-18). "Export feeds as OPML" is in the section "Feeds" of Settings, under "Import an OPML file"; the artboard has it in "Backup". The feeds screen has a row "Add a feed" above the categories; the add-feed screen then returns to the feeds screen. "Add feed" in the bottom bar of Home stays.
- **Order of the feeds** (user, 2026-12-24). On the feeds screen, each feed has a handle at the left (six dots). The user drags it to another place in its category or into another category, also an empty one. Home and the feeds screen show that order, and the OPML file and the backup file have it. A category in which the user did not place a feed is in alphabetical order, and the categories always are. A feed that is new in a category, or that gets its category from its own screen, goes after the feeds that have a place. An import of an OPML file does not give the feeds a place. "Uncategorised" is a target only while it has a feed; the screen of a feed always offers it. The keyboard does not move a feed. The artboards do not show the handle.
- **Colour sets** (user, 2026-12-19). The section "Reading" of Settings has a choice "Colours" under "Theme": Kiosque (the set above), Presse (ink blue), Bordeaux (wine red, amber for errors), Ardoise (slate paper, burnt ochre) and Encre (white paper, aubergine). Each set has light and dark values, and "Theme" selects between them. The backup file contains the choice. `docs/design/colour-sets.html` shows the five sets; the canvas does not have them.
- **Fetch in progress.** The home screen stays usable. The masthead shows "Fetching 3 of 7" and a thin progress bar under the double rule. The Refresh button is disabled. A feed whose fetch failed shows a warning icon and "Fetch failed" in place of its unread count.
- **Swipe on a row of the article list** (user, 2026-12-21). A swipe to the left marks the article as read, or as unread when it is read. A swipe to the right saves the article, or removes the save. The row moves with the finger and shows the name of the change at its side ("Read", "Unread", "Save", "Unsave"), in the accent colour from 80 px. A shorter movement does not do anything. The artboards do not show it.
- **Undo** (user, 2026-12-22). After an action that deletes or that marks as read, a line at the bottom of the window says what the action did, with "Undo": "Marked as read" and "Removed from Saved" (a swipe on a row), "12 articles marked as read" ("Mark all read"), "Article deleted" (the unsave of a saved article whose feed is removed), "Feed removed", "Category deleted". The line has the colours of the page inverted. It is over the content, so the content does not move. It stays 8 seconds, or until the next action that has an undo: the app can undo the last action only. The confirmation before "Remove feed" and before the deletion of a category stays. An article that the user opens becomes read without the line: the reader has "Mark unread". The artboards do not show the line.
- **New version** (user, 2026-12-22). When the files of a new deploy are stored, a line with the look and the place of the undo line says "A new version is ready", with "Reload" and "Later". It stays until the user answers: the app does not reload by itself. The undo line goes first. The artboards do not show the line.
- **A row that becomes read leaves the tab "Unread" with a movement** (user, 2026-12-22 and 2026-12-27). After a swipe, the row continues to the left from where the finger left it, and fades out. The rows under it come up at the same time, without a wait, and the movement takes 0.2 s. The app stores the change after the movement, so the number of articles does not delay it (user, 2026-12-30). After a return from the reader, the row is still at its place, grey. After 0.3 s it closes in 0.25 s, and the rows under it come up. With the setting "reduce motion" of the device, it closes at once. "Mark all read" empties the tab at once, without the movement.
- **The way up** (user, 2026-12-25). The link at the top of a screen goes back in the history to the last visit of the screen above, over each screen between the two: from the third article that the user read with "Next in News", one press shows the list, and one more shows Home. The Back button of the device then does not return to the screens below. The end of "Add a feed" and of "Remove this feed" goes up in the same way. When the app opened on a lower screen, the upper screen takes its place in the history. The Back button of the device goes back one screen at a time. On Home, it closes the installed app. In Firefox for Android before version 164, it does not do anything on Home, because that browser shows a blank page in place of closing the app (user, 2026-12-27).
- **Refresh without a network.** After a fetch run in which no request reached the app's own site, the masthead shows "No network" in the place of "Updated 08:12", until a run reaches the site. The feeds keep their state (user, 2026-12-19).
- **Reader, state of the article.** The bar of the reader shows the text "Mark unread" at the left of the two icons. After a press, it shows the dot of the list and "Unread" in the accent colour, and a second press makes the article read. The artboard has a ring icon there: a symbol alone does not say "unread" (user, 2026-12-21).
- **Reader, line under the headline.** The line shows the date and the time of the article, and nothing else. The artboard shows an "Available offline" mark there; the app does not have it (user, 2026-12-18).
- **Reader, image of an article.** When the full text of an article does not contain an image, the reader shows the image that the page of the article declares (`og:image`), above the text (user, 2026-12-19).
- **Reader without the full article.** The reader shows the text from the feed. While the fetch of the full article is in progress, the line of the date shows "Fetching…" at the right. When the fetch fails, a notice under the text says that the full article is not available, with "Try again" and "Open the original page". The text does not move when one of them appears or disappears (user, 2026-12-21). The artboard has the notice under the headline.

## Screens on the canvas

| Artboard | Shows |
|---|---|
| Home (`Main.dc.html`) | Masthead with the date and the time of the last fetch. "All unread" and "Saved". Categories as section headings with their feeds, logos and unread counts. The heading "Uncategorised" opens its list and has a count too (user, 2026-12-22). Bottom bar: Refresh, Add feed, Settings. |
| Article list (`Articles.dc.html`) | One category. "Mark all read". The tabs "Unread / All". Rows with source, age, headline, excerpt, thumbnail and the saved mark. The list does not have a status line about offline copies (rejected in review). |
| Article list, dark (`ArticlesDark.dc.html`) | The same screen in the dark theme. |
| Reader (`Reader.dc.html`) | Top bar: back, Save, Mark as unread, Open the original page. Source label, headline, standfirst, an "Available offline" line, a figure with a caption, article text with a drop capital, and a "Next in News" link. |
| Settings (`Settings.dc.html`) | Manage feeds and categories, import OPML. Theme (System / Light / Dark). Export OPML, export and import a backup file. |

Row "Add a feed, manage feeds":

| Artboard | Shows |
|---|---|
| Add a feed (`AddFeed.dc.html`) | An address field for a site or a feed, "Find the feed", and "Import an OPML file". |
| Add a feed, several feeds found (`AddFeedChoose.dc.html`) | "3 feeds found" for `example.org`, and one row per feed with its name and its address. A row opens the "feed found" screen for that feed. On the canvas, this artboard is at the end of the row. Not reviewed. |
| Add a feed, feed found (`AddFeedFound.dc.html`) | The feed that the app found for `straight.com`: logo, name, feed address, three latest articles. A category select with "New category…". "Add this feed". |
| Add a feed, error (`AddFeedError.dc.html`) | "No feed at this address", what the app tried, "Try again", and a hint to paste the address of an RSS or Atom link. |
| Feeds (`ManageFeeds.dc.html`) | Every category with "Rename" and "Delete", and its feeds. "New category". "Uncategorised" does not have any action. A feed row opens the feed. |
| One feed (`FeedEdit.dc.html`) | Name, category, feed address (read only), "Remove this feed". |

Row "States":

| Artboard | Shows |
|---|---|
| Home, first run (`HomeEmpty.dc.html`) | "Your kiosk is empty", "Add a feed", "Import an OPML file". The Refresh button is disabled. |
| Home, fetch in progress (`HomeFetching.dc.html`) | The home screen with "Fetching 3 of 7", the progress bar, and one feed with "Fetch failed". |
| Reader, feed text only (`ReaderFeedOnly.dc.html`) | The reader with the notice "Full article not available", and under the article the same notice in its "Fetching the full article…" state. |

Row "Article list without the description" (user, 2026-12-22: the variation is chosen, and the app has it):

| Artboard | Shows |
|---|---|
| Today, with the description (`ArticlesDescriptions.dc.html`) | Not chosen. The description of an unread article has at most two lines. |
| Variation, headline only (`ArticlesHeadlines.dc.html`) | The same articles without the description. Nothing else is different. Unread and read articles differ by the dot, the green source label, the weight and the colour of the headline. |

The variation was tried on 150 real rows of the category "News", in the preview browser at 390 × 844 px, with a style that hides the description: 6 full rows fit in place of 4, the median height of a row is 114 px in place of 160 px, and each headline has two lines or more. A larger headline (21 px) was tried too and not drawn: more headlines take four lines, and 5 full rows fit.

The screens are linked: in Play mode, a feed opens the article list, a row opens the reader, and the back links return. "Add feed" on the home screen opens the add-feed flow. "Manage feeds and categories" in the settings opens the feeds screen.

## Not in this version

- Desktop layout (Firefox on desktop is a target). In a wide window, the phone layout is a column of at most 720 px in the centre (user, 2026-12-21). The space inside the column increases with the window (user, 2026-12-21; canvas artboards "768 px window" and "1280 px window"): the side padding is 20 px on a phone (24 px in the reader), 40 px from 600 px and 56 px from 1024 px. The top padding, the height of the rows, the titles, the thumbnail (72 px, then 96 px) and the reader text (20, 21, 22 px) increase too. From 600 px, the rule of the reader bar and the rule above a footer end at the side padding.
- The confirmation before "Remove this feed" and before "Delete" on a category, and the dialogs of "Rename" and "New category".
- The detail of a failed fetch: the home screen shows "Fetch failed" and does not show the reason.
- The OPML import flow and the backup import flow.
- The offline state.
- The "Saved" list and the "All unread" list (same layout as the article list).
- The dark theme of the other screens (same tokens).

## App icon

The icon is option A of the canvas (`IconKGreen.dc.html`; user, 2026-12-17): a slab K in the light ground colour `#F5F2EA` on the accent green `#1F5A44`. The ground fills the square, and the K is inside the centre circle of 80% of the width, so a mask of any shape keeps the whole letter. The browser tab uses `public/icon.svg`. The manifest uses `public/icon-512.png`, a copy of it: Firefox for Android cannot read an SVG icon when it installs an app, and draws a white letter on the manifest's `background_color` in its place. After a change to the SVG file, make the copy again with `magick -background none public/icon.svg -resize 512x512 public/icon-512.png`. The options B (`IconMasthead.dc.html`) and C (`IconKiosk.dc.html`) were not chosen. The manifest colours are the light ground.

## Notes

- The headlines, the article text and the thumbnails on the canvas are invented sample content. No outlet published them.
- The Theme control in the settings still has the style of the rejected filter (filled blocks in a frame). It was not part of the review.
- "Fetch failed" stays on the feed row after the fetch ends: assumed, not confirmed. When it disappears is not decided.
- The design was checked by reading the source of each artboard for overflow. It was not checked as a rendered page: the canvas needs a sign-in that the session's browser does not have.
