// The page loads this file before anything it draws, and waits for it.

// Before the first paint, so a stored theme or colour set never flashes another one.
const theme = localStorage.getItem("kiosque.theme");
if (theme) document.documentElement.dataset.theme = theme;
const colours = localStorage.getItem("kiosque.colours");
if (colours) document.documentElement.dataset.colours = colours;

// The page must not wait for the service worker, so the registration starts after the page has
// loaded. A page that the service worker controls also asks it to read the app files again:
// that is how the files of a new deploy reach this browser. The page asks when it opens and each
// time it comes back to the screen, because a browser can keep the page for days.
if ("serviceWorker" in navigator) {
  const look = () => navigator.serviceWorker.controller?.postMessage({ kiosque: "look" });
  addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js");
    look();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
  });
}
