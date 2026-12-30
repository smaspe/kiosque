// The address says which screen is on the page: `#/list/feed/12`, `#/article/40`. The `screen`
// of a route is the name of a file in parts/. An id is the text that the address contains. The
// `kind` and the id of the articles screen say which list it shows, as in list.js: the list of
// the uncategorised feeds is the category `null`.
// The add-feed screen returns to the screen `from`, or to the home screen. The first pattern
// that matches gives the route, so `#/feeds/add` is not the feed with the id "add".
const ROUTES = [
  [/^#\/list\/(all|saved)$/, (kind) => ({ screen: "articles", kind })],
  [/^#\/list\/uncategorised$/, () => ({ screen: "articles", kind: "category", id: null })],
  [/^#\/list\/(category|feed)\/([^/]+)$/, (kind, id) => ({ screen: "articles", kind, id })],
  [/^#\/article\/([^/]+)$/, (id) => ({ screen: "reader", id })],
  [/^#\/add$/, () => ({ screen: "add-feed" })],
  [/^#\/feeds$/, () => ({ screen: "feeds" })],
  [/^#\/feeds\/add$/, () => ({ screen: "add-feed", from: "feeds" })],
  [/^#\/feeds\/([^/]+)$/, (id) => ({ screen: "feed-edit", id })],
  [/^#\/settings$/, () => ({ screen: "settings" })],
];

// An address that does not match any route is the home screen.
export const routeOf = (hash) => {
  for (const [pattern, route] of ROUTES) {
    const match = pattern.exec(hash);
    if (match) return route(...match.slice(1));
  }
  return { screen: "home" };
};

// The entry of the history that the way up to the screen at `hash` goes back to: the last entry
// before the current one that shows this screen, or undefined. `entries` and `index` are those
// of the Navigation API. The address of the first page of the app does not have a hash, and it
// shows the home screen.
export const upEntry = (entries, index, hash) =>
  entries.slice(0, index).findLast((entry) => (new URL(entry.url).hash || "#/") === hash);

// In an installed app, Firefox for Android before version 164 shows a blank page when the user
// presses Back on the first entry of the history. Every other browser closes the app.
// TODO(https://bugzilla.mozilla.org/show_bug.cgi?id=2079243): remove this function and the code
// in app.js that uses it when Firefox 164 is out.
export const backShowsBlankPage = (userAgent) =>
  Number(/Android.*Firefox\/(\d+)/.exec(userAgent)?.[1]) < 164;
