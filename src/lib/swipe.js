// Swipe-to-clear maths for the toasts (AppToaster). Pure, so it can be tested.

const START_PX = 6; // finger movement before it counts as a swipe, not a tap
const FLICK_SPEED = 0.45; // px per ms
const FLICK_MIN_PX = 16; // a flick still has to move a little

/** Which way the finger is going: "x", "y", or null while it could still be a tap. */
export const swipeAxis = (dx, dy) => {
  if (Math.hypot(dx, dy) < START_PX) return null;
  return Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
};

/** How far the toast moves for a finger movement. Down is not a way out, so it only gives a little. */
export const swipeOffset = (axis, dx, dy) => {
  if (axis === "x") return { x: dx, y: 0 };
  return { x: 0, y: dy <= 0 ? dy : Math.min(14, dy * 0.18) };
};

/** Distance after which letting go clears the toast. */
export const swipeLimit = (axis, { width, height }) =>
  axis === "x" ? Math.min(110, width * 0.3) : Math.min(44, height * 0.6);

/** Where the toast leaves when the finger lets go: "left", "right", "up", or null to spring back. */
export const swipeExit = (axis, { x, y }, velocity, size) => {
  const moved = axis === "x" ? x : y;
  const far = Math.abs(moved) >= swipeLimit(axis, size);
  // A flick counts only in the direction the toast already moved: pulling it back keeps it.
  const flicked =
    Math.abs(moved) >= FLICK_MIN_PX && Math.abs(velocity) >= FLICK_SPEED && Math.sign(velocity) === Math.sign(moved);
  const pulledBack = Math.abs(velocity) >= FLICK_SPEED && Math.sign(velocity) !== Math.sign(moved);

  if (axis === "y" && moved >= 0) return null;
  if ((!far && !flicked) || pulledBack) return null;
  if (axis === "y") return "up";
  return moved < 0 ? "left" : "right";
};
