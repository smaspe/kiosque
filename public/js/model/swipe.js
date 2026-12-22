// A swipe: a finger moves a row of the article list to the left or to the right.

// The distance, in px, from which a movement is a swipe. A shorter movement does not do
// anything: the row returns to its place.
export const SWIPE_DISTANCE = 80;

// What a movement of `distance` px means. A negative distance is a movement to the left. The
// result is "read" for a swipe to the left, "save" for a swipe to the right, or null.
export const swipeOf = (distance) => {
  if (distance <= -SWIPE_DISTANCE) return "read";
  if (distance >= SWIPE_DISTANCE) return "save";
  return null;
};
