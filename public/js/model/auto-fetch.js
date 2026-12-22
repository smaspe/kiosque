// When the app opens, it starts a fetch run by itself, unless the last run is recent.

const RECENT = 15 * 60 * 1000;

// `lastFetch` is the time at which the last fetch run with an answer ended, or null when no
// such run has ended. `now` is the time at which the app opens.
export const autoFetchIsDue = (lastFetch, now) => lastFetch === null || now - lastFetch >= RECENT;
