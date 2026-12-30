// The name of the file states the version of Alpine, so a new version is a new file.
import Alpine from "./vendor/alpinejs-3.17.0.js";
import sort from "./vendor/alpinejs-sort-3.17.0.js";
import { parseBackup, savedImages, writeBackup } from "./js/backup.js";
import * as db from "./js/db.js";
import { discoverFeeds, readFeed, siteIcon, siteName } from "./js/discover.js";
import { imagesOf } from "./js/extract.js";
import { fetchFullText, runFetch } from "./js/fetcher.js";
import { ageOf, clockOf } from "./js/model/age.js";
import { autoFetchIsDue } from "./js/model/auto-fetch.js";
import { homeOf } from "./js/model/home.js";
import { initialsOf } from "./js/model/initials.js";
import { articlesOf, nextArticle, savedCount, unreadCount } from "./js/model/list.js";
import { backShowsBlankPage, routeOf, upEntry } from "./js/model/route.js";
import { parseOpml, writeOpml } from "./js/opml.js";
import { defineParts } from "./js/parts.js";
import { relayAddress, remoteAddress } from "./js/relay.js";
import { swipeable } from "./js/swipe.js";

// True when the service worker has stored the files of a newer deploy than the one that this page
// is drawn from. The page listens before its first `await`: the browser drops a message that
// comes when the page does not listen.
Alpine.store("renewed", false);
navigator.serviceWorker?.addEventListener("message", ({ data }) => {
  if (data?.kiosque === "renewed") Alpine.store("renewed", true);
});

// Each name is a file in parts/ and a tag: parts/home.html is <home-screen>. The parts load
// before Alpine starts, so Alpine finds the markup of each screen.
await defineParts(["home", "articles", "reader", "settings", "add-feed", "feeds", "feed-edit"]);

const database = await db.openDatabase();

// An id from the address or from a form is text, and a stored id is a number. A feed without
// a category has the category null: a form gives null or an empty text for it.
const idOf = (id) => (id == null || id === "" ? null : Number(id));

// What a fetch run and the discovery of a feed need from the page: a request to the app's own
// site, and the functions of db.js on the database of the app.
const request = (address) => fetch(address);
const storage = {
  readAll: () => db.readAll(database),
  // The store shows the new articles of a feed as soon as they are stored, while the run
  // fetches their full text.
  addItems: async (...args) => {
    const added = await db.addItems(database, ...args);
    await Alpine.store("app").load();
    return added;
  },
  // The service worker stores the images of the articles. It deletes the images of the
  // articles that the cleanup deletes.
  removeExpired: async (...args) => {
    const removed = await db.removeExpired(database, ...args);
    if (removed.length)
      navigator.serviceWorker?.controller?.postMessage({
        kiosque: "forget",
        images: imagesOf(removed),
      });
  },
  setFullText: (...args) => db.setFullText(database, ...args),
  setFeedFetched: (...args) => db.setFeedFetched(database, ...args),
};

// The storage key of the time at which the last fetch run over every feed ended, when at least
// one feed answered.
const LAST_FETCH = "kiosque.lastFetch";

// The storage key of the theme that the user chose. first.js reads it when the page opens.
const THEME = "kiosque.theme";
// The same for the colour set.
const COLOURS = "kiosque.colours";

// The page offers the undo of the last action for this time.
const UNDO_TIME = 8000;
let undoTimer;

// Each screen reads this store. `route` is the route of the address. `categories`, `feeds` and
// `articles` are the stored records, without the text of the articles. An action writes the
// database, then reads the records again, so the store is equal to the database. An action
// accepts an id as a number or as text.
Alpine.store("app", {
  route: routeOf(location.hash),
  categories: [],
  feeds: [],
  articles: [],
  // The list that the articles screen shows, as model/list.js describes a list, and its
  // filter. The reader screen keeps them: "next article" is the next article of that list.
  list: { kind: "all", id: null },
  unreadOnly: true,
  // The tab "Unread" still shows an article that became read in the reader screen, until the
  // row has left the list (kiosque.css): the id of each such article is a key.
  kept: {},
  // The last action that the user can undo, `{ text, run }`, or null. `text` says what the
  // action did, and `run` undoes it in the database.
  undo: null,
  // `fetching` is true while a fetch run over every feed is in progress. `progress` counts the
  // feeds of that run: "Fetching 3 of 7" is `done` 3 and `total` 7. `fetchAgain` is true when
  // an action asked for a run while a run was in progress.
  fetching: false,
  fetchAgain: false,
  progress: { done: 0, total: 0 },
  // The time at which the last fetch run over every feed ended, when at least one feed
  // answered, or null when no such run has ended.
  lastFetch: Number(localStorage.getItem(LAST_FETCH)) || null,
  // True when the last fetch run over every feed did not reach the app's own site: the device
  // is without a network.
  offline: false,
  // The state of `fetchFullText` per article id: "fetching", then "available" or
  // "unavailable". An article that the reader screen did not ask for does not have a state.
  fullTextState: {},
  // The theme that the user chose: "light", "dark", or null to follow the system.
  theme: localStorage.getItem(THEME),
  // The colour set that the user chose: a name of kiosque.css, or null for the first set.
  colours: localStorage.getItem(COLOURS),

  async load() {
    Object.assign(this, await db.readAll(database));
  },

  // The categories with their feeds, then the uncategorised feeds.
  get home() {
    return homeOf(this);
  },

  // The address of a remote image for an `img`. A feed logo uses it: a fetch run requests the
  // logo at the same address.
  relayAddress,

  // What a feed without a logo shows in place of the logo.
  initialsOf,

  // What a row of an article list shows for the time of an article.
  ageOf,

  // What the home screen shows for the time of the last fetch run.
  clockOf,

  // A row of an article list answers to a swipe of a finger.
  swipeable,

  // The unread count of a list: `unreadOf("all")`, `unreadOf("feed", id)`,
  // `unreadOf("category", id)`, and `unreadOf("category", null)` for the uncategorised feeds.
  unreadOf(kind, id) {
    return unreadCount(this, { kind, id: idOf(id) });
  },

  get savedCount() {
    return savedCount(this);
  },

  // The title of the list: a text of the app, the name of the feed or the name of the category.
  get listTitle() {
    const { kind, id } = this.list;
    if (kind === "all") return "All unread";
    if (kind === "saved") return "Saved";
    if (kind === "feed") return this.feeds.find((feed) => feed.id === id)?.title;
    if (id === null) return "Uncategorised";
    return this.categories.find((category) => category.id === id)?.name;
  },

  get listArticles() {
    return articlesOf(this, this.list, this.unreadOnly, this.kept);
  },

  // The tab of the articles screen: "Unread" or "All". A list that opens and a change of tab
  // start without a kept article.
  showUnreadOnly(unreadOnly) {
    this.unreadOnly = unreadOnly;
    this.kept = {};
  },

  // The page offers the undo of this action until the time is over or until the next action
  // that has an undo.
  offerUndo(text, run) {
    clearTimeout(undoTimer);
    this.undo = { text, run };
    undoTimer = setTimeout(() => (this.undo = null), UNDO_TIME);
  },

  async undoLast() {
    const { run } = this.undo;
    clearTimeout(undoTimer);
    this.undo = null;
    await run();
    await this.load();
  },

  nextArticle(article) {
    return nextArticle(this, this.list, this.unreadOnly, article);
  },

  // The result is the new feed, or null when the app already has a feed with this address.
  async addFeed(feed) {
    const added = await db.addFeed(database, { ...feed, categoryId: idOf(feed.categoryId) });
    await this.load();
    // With the first feed, the app has data to keep: without this permission, the browser
    // can delete the data of the app when the device lacks space.
    if (added && this.feeds.length === 1) navigator.storage.persist();
    return added;
  },

  async removeFeed(feedId) {
    const removed = await db.removeFeed(database, idOf(feedId));
    await this.load();
    this.offerUndo("Feed removed", () => db.restore(database, removed));
  },

  // The name of a feed or of a category does not have a space at its start or at its end. An
  // action that receives an empty name does not change anything.
  async renameFeed(feedId, title) {
    title = title.trim();
    if (!title) return;
    await db.renameFeed(database, idOf(feedId), title);
    await this.load();
  },

  async moveFeed(feedId, categoryId) {
    await db.moveFeed(database, idOf(feedId), idOf(categoryId));
    await this.load();
  },

  // The end of a drag on the feeds screen: the feed goes to the place `index` of the category.
  async placeFeed(feedId, categoryId, index) {
    await db.placeFeed(database, idOf(feedId), idOf(categoryId), index);
    await this.load();
  },

  // The result is the category with this name, new or stored, or null when the name is empty.
  async addCategory(name) {
    name = name.trim();
    if (!name) return null;
    const category = await db.addCategory(database, name);
    await this.load();
    return category;
  },

  async renameCategory(categoryId, name) {
    name = name.trim();
    if (!name) return;
    await db.renameCategory(database, idOf(categoryId), name);
    await this.load();
  },

  async deleteCategory(categoryId) {
    const deleted = await db.deleteCategory(database, idOf(categoryId));
    await this.load();
    this.offerUndo("Category deleted", () => db.restore(database, deleted));
  },

  // The tab "Unread" keeps an article that becomes read.
  async setRead(articleId, read) {
    const id = idOf(articleId);
    if (read) this.kept[id] = true;
    await db.setRead(database, id, read);
    await this.load();
  },

  // The result states whether the action deleted the article: db.js describes that case.
  async setSaved(articleId, saved) {
    const deleted = await db.setSaved(database, idOf(articleId), saved);
    await this.load();
    if (deleted) this.offerUndo("Article deleted", () => db.restore(database, deleted));
    return Boolean(deleted);
  },

  // A swipe on a row of the article list: `action` is "read" or "save", and it changes that
  // state of the article. The page offers the undo of a change that can take the row out of
  // the list: the article becomes read, or it is not saved any more. The tab "Unread" does not
  // keep an article that becomes read here: its row has already left the list.
  async swipeRow({ id, read, saved }, action) {
    if (action === "read") {
      await db.setRead(database, id, !read);
      await this.load();
      delete this.kept[id];
      if (!read) this.offerUndo("Marked as read", () => db.setRead(database, id, false));
    } else {
      const deleted = await this.setSaved(id, !saved);
      if (saved && !deleted)
        this.offerUndo("Removed from Saved", () => db.setSaved(database, id, true));
    }
  },

  // "Mark all read" of the articles screen. The rows leave the tab "Unread" at once.
  async markAllRead() {
    const marked = await db.markAllRead(database, this.list);
    await this.load();
    if (!marked.length) return;
    const text = marked.length === 1 ? "1 article" : `${marked.length} articles`;
    this.offerUndo(`${text} marked as read`, () => db.markUnread(database, marked));
  },

  // The text of an article, `{ id, html, fullHtml }`. The store does not contain it.
  readBody(articleId) {
    return db.readBody(database, idOf(articleId));
  },

  // One fetch run over every feed. A run contains the feeds that the app has at its start. So
  // a call while a run is in progress asks for one more run, which starts when that run ends:
  // the feeds of an import get their articles. After each feed, the store shows the new
  // articles and whether the feed failed. A run that an error stops is not in progress any
  // more, so the next call starts a run.
  async refresh() {
    if (this.fetching) {
      this.fetchAgain = true;
      return;
    }
    this.fetching = true;
    let answered = false;
    try {
      do {
        this.fetchAgain = false;
        const run = await runFetch(this.feeds, {
          request,
          storage,
          onProgress: (progress) => {
            this.progress = progress;
            this.load();
          },
        });
        answered ||= run.answered;
        this.offline = run.offline;
        await this.load();
      } while (this.fetchAgain);
    } finally {
      this.fetching = false;
    }
    if (answered) {
      this.lastFetch = Date.now();
      localStorage.setItem(LAST_FETCH, this.lastFetch);
    }
  },

  // One fetch run over one feed. It does not change `fetching`, `progress` or the time of the
  // last run, and it does not wait for a run that is in progress.
  async fetchFeed(feedId) {
    const feeds = this.feeds.filter((feed) => feed.id === idOf(feedId));
    await runFetch(feeds, { request, storage, onProgress() {} });
    await this.load();
  },

  // The reader screen calls this for an article without full text, and reads `fullTextState`. A
  // fetch that an error stops gives "unavailable".
  async fetchFullText(articleId) {
    const id = idOf(articleId);
    this.fullTextState[id] = "fetching";
    const article = this.articles.find((article) => article.id === id);
    let available = false;
    try {
      available = await fetchFullText(article, { request, storage });
    } finally {
      this.fullTextState[id] = available ? "available" : "unavailable";
    }
  },

  // The feeds at what the user types: an array of `{ address, title }`.
  discover(input) {
    return discoverFeeds(input, request);
  },

  // The feed at an address, with its `address` and its `items`, or null. Its `logo` is the icon
  // of its site, or null. A feed without a title gets the name of its site as its title, else
  // the host name of its address.
  async readFeed(address) {
    const feed = await readFeed(address, request);
    if (!feed) return null;
    const site = feed.link ?? address;
    const title = feed.title || (await siteName(site, request)) || new URL(address).hostname;
    return { ...feed, title, logo: await siteIcon(site, request) };
  },

  // The way up goes back in the history, so the Back button of the device does not return to the
  // screens below. A page that opened on a lower screen does not have the upper one in its
  // history: the upper screen then takes the place of the current one. The promise ends when the
  // address has changed.
  goUp(hash) {
    const entry = upEntry(navigation.entries(), navigation.currentEntry.index, hash);
    const change = entry
      ? navigation.traverseTo(entry.key)
      : navigation.navigate(hash, { history: "replace" });
    return change.finished;
  },

  // The choice applies at once and is stored. kiosque.css reads the attribute of `html`.
  // Without the attribute and without the stored choice, the theme follows the system.
  setTheme(theme) {
    this.theme = theme;
    if (theme) {
      document.documentElement.dataset.theme = theme;
      localStorage.setItem(THEME, theme);
    } else {
      delete document.documentElement.dataset.theme;
      localStorage.removeItem(THEME);
    }
  },

  // As `setTheme`, for the colour set. Without a choice, the app has the first set of
  // kiosque.css.
  setColours(colours) {
    this.colours = colours ?? null;
    if (colours) {
      document.documentElement.dataset.colours = colours;
      localStorage.setItem(COLOURS, colours);
    } else {
      delete document.documentElement.dataset.colours;
      localStorage.removeItem(COLOURS);
    }
  },

  // The feeds of the text of an OPML file. The result is `{ added, known }`, the number of new
  // feeds and the number of feeds that the app had, or null when the text is not an OPML file.
  // A fetch run starts for the new feeds, and the action does not wait for it. With new feeds,
  // the app has data to keep, as in `addFeed`.
  async importOpml(text) {
    const feeds = parseOpml(text);
    if (!feeds) return null;
    const counts = await db.importFeeds(database, feeds);
    await this.load();
    if (counts.added) navigator.storage.persist();
    this.refresh();
    return counts;
  },

  // The text of an OPML file with the feeds and the categories.
  opmlText() {
    return writeOpml(this);
  },

  // The text of a backup file, as js/backup.js describes it.
  async backupText() {
    return writeBackup(await db.readBackup(database), {
      theme: this.theme,
      colours: this.colours,
      exportedAt: Date.now(),
    });
  },

  // The content of the text of a backup file. The app gets what it does not have, and the theme
  // and the colour set of the file. The result is `{ added, known, articles }`, the number of
  // new feeds, the number of feeds that the app had and the number of new articles, or null
  // when the text is not a Kiosque backup. The file does not contain any image, so the action
  // requests each image of the saved articles once, as a fetch run does: it reads the whole
  // answer and does not keep it, and an image that fails is not an error. Then a fetch run
  // starts. The action does not wait for the images or for the run.
  async importBackup(text) {
    const backup = parseBackup(text);
    if (!backup) return null;
    const counts = await db.importBackup(database, backup);
    this.setTheme(backup.settings.theme);
    this.setColours(backup.settings.colours);
    await this.load();
    if (counts.added) navigator.storage.persist();
    for (const address of savedImages(backup))
      request(address)
        .then((answer) => answer.arrayBuffer())
        .catch(() => {});
    this.refresh();
    return counts;
  },
});

const app = Alpine.store("app");
await app.load();

// When the app opens with a network, it starts a fetch run, unless the last run is recent or a
// run is in progress. The app opens when the page loads, and each time the page comes back to
// the screen: a browser can keep the page for days.
const fetchWhenDue = () => {
  if (navigator.onLine && !app.fetching && autoFetchIsDue(app.lastFetch, Date.now())) app.refresh();
};
fetchWhenDue();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") fetchWhenDue();
});

// The relay cannot get every image. An image that fails at the relay loads from its own site:
// the browser requests it there, and the request does not state the address of the app. The
// service worker does not store such an image. The event of an image does not go up to the
// document, so the listener takes it on the way down.
document.addEventListener(
  "error",
  ({ target }) => {
    if (!(target instanceof HTMLImageElement)) return;
    const remote = remoteAddress(target.getAttribute("src") ?? "");
    if (!/^https?:\/\//i.test(remote ?? "")) return;
    target.referrerPolicy = "no-referrer";
    target.src = remote;
  },
  true,
);

// The address of the articles screen states its list.
Alpine.effect(() => {
  const { screen, kind, id } = app.route;
  if (screen === "articles") app.list = { kind, id: idOf(id) };
});

// The title of the page is the heading of the screen, so the tab and the history of the browser
// say which list or article an address shows. The heading of Home is the name of the app.
const showTitle = () => {
  const heading = document.querySelector(`${app.route.screen}-screen h1`)?.textContent;
  document.title = !heading || heading === "Kiosque" ? "Kiosque" : `${heading} · Kiosque`;
};

// A link, Back, Forward and an address that the reader types each change the hash.
//
// Every screen is in the same page, so the page sets the scroll position itself. A return from
// the reader shows the list at the position that it had. Every other change of screen starts
// at the top.
history.scrollRestoration = "manual";
let listPosition = 0;
addEventListener("hashchange", async () => {
  const from = app.route.screen;
  if (from === "articles") listPosition = scrollY;
  app.route = routeOf(location.hash);
  await Alpine.nextTick();
  showTitle();
  scrollTo(0, from === "reader" && app.route.screen === "articles" ? listPosition : 0);
});

// The link at the top of a screen is the way up. With a key such as Ctrl, the browser opens the
// link in another tab.
document.addEventListener("click", (event) => {
  const link = event.target.closest("a.back");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  app.goUp(link.hash);
});

// Where Back on the first entry of the history shows a blank page, the app does not let the user
// stay on that entry: the first tap adds a second entry with the same address, and a return to
// the first entry goes forward again. So Back on Home stays on Home. The entry waits for a tap,
// because Back can skip an entry that the user did not touch.
if (
  matchMedia("(display-mode: standalone)").matches &&
  backShowsBlankPage(navigator.userAgent)
) {
  const onFirstEntry = () => navigation.currentEntry.index === 0;
  // The listener takes the tap on the way down, before a link changes the address.
  document.addEventListener("click", () => onFirstEntry() && history.pushState(null, ""), true);
  addEventListener("popstate", () => onFirstEntry() && history.forward());
}

// A drag with a finger moves a copy of the row (`sortable-drag`), and the browser reports it to
// Alpine as a new element. The copy is a drawing of the row: it is not an item of a list, and
// Alpine must not run its markup, which needs the feed of the row.
Alpine.plugin(sort);
Alpine.interceptInit((el, skipChildren) => {
  if (!el.classList.contains("sortable-drag")) return;
  el.removeAttribute("x-sort:item");
  skipChildren();
});
Alpine.start();
Alpine.nextTick(showTitle);
