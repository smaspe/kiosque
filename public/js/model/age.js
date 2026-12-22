// What a row of an article list shows for the time of an article: its age for the first seven
// days ("25 min ago", "3 h ago", "2 d ago"), then its date ("11 Dec"). A date of another year
// than the current one has the year ("31 Dec 2025"). `time` and `now` are in milliseconds.
export const ageOf = (time, now) => {
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  if (minutes < 7 * 1440) return `${Math.floor(minutes / 1440)} d ago`;
  const date = new Date(time);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric",
  });
};

// What the home screen shows for the time of the last fetch run: "20:31" for a run of today,
// "21 Dec" for a run of another day. The date with the time is too wide for a phone, next to
// the date of today.
export const clockOf = (time, now) => {
  const date = new Date(time);
  return date.toDateString() === new Date(now).toDateString()
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
