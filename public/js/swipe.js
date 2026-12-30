// The swipe of a row, on the page. model/swipe.js states what a movement means.

import { swipeOf } from "./model/swipe.js";

// The movement, in px, from which a touch is not a tap: the row does not open its link.
const TAP_DISTANCE = 10;

// A finger that moves on `element` to the left or to the right moves the element with it.
// When the finger leaves the screen after a swipe, `act` gets "read" or "save", and the element
// returns to its place. The styles can instead move the element out of the list, with the
// animation `swipe-out`. `act` then waits for its end: the page draws the list again after a
// change, and with many articles this stops the animation or delays its start.
//
// kiosque.css gives the element `touch-action: pan-y`: a vertical movement scrolls the page,
// and the browser then cancels the pointer. The styles read three values of the element: the
// distance in `--swipe`, `data-swiping` while a finger moves the element, and the meaning of
// the movement in `data-swipe`. An element that moves out keeps the first and the last one until
// the promise of `act` ends.
//
// A mouse does not swipe: a movement of a mouse on a row selects text or drags the link.
export const swipeable = (element, act) => {
  // The horizontal position of the finger when it touched the element, or null.
  let start = null;
  let distance = 0;

  const end = () => {
    start = null;
    element.style.removeProperty("--swipe");
    delete element.dataset.swiping;
    delete element.dataset.swipe;
  };

  element.addEventListener("pointerdown", (event) => {
    distance = 0;
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    start = event.clientX;
  });
  element.addEventListener("pointermove", (event) => {
    if (start === null) return;
    distance = event.clientX - start;
    element.style.setProperty("--swipe", `${distance}px`);
    element.dataset.swiping = "";
    const action = swipeOf(distance);
    if (action) element.dataset.swipe = action;
    else delete element.dataset.swipe;
  });
  element.addEventListener("pointerup", async () => {
    if (start === null) return;
    start = null;
    delete element.dataset.swiping;
    const action = swipeOf(distance);
    const out = element.getAnimations().find((other) => other.animationName === "swipe-out");
    if (!out) {
      end();
      if (action) act(action);
      return;
    }
    // The promise fails when the page leaves the screen before the end of the animation.
    await out.finished.catch(() => {});
    await act(action);
    end();
  });
  element.addEventListener("pointercancel", end);
  // The browser can send a click after a movement. Only a tap opens the link of the element.
  element.addEventListener("click", (event) => {
    if (Math.abs(distance) > TAP_DISTANCE) event.preventDefault();
    distance = 0;
  });
};
