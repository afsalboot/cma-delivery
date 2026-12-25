import assert from "node:assert/strict";
import { test } from "node:test";

import { swipeAxis, swipeExit, swipeLimit, swipeOffset } from "./swipe.js";

const size = { width: 300, height: 50 };

test("a tap or tiny movement is not a swipe", () => {
  assert.equal(swipeAxis(3, 3), null);
  assert.equal(swipeAxis(12, 4), "x");
  assert.equal(swipeAxis(-4, -12), "y");
});

test("far enough sideways clears it that way, less springs back", () => {
  assert.equal(swipeLimit("x", size), 90);
  assert.equal(swipeExit("x", { x: 95, y: 0 }, 0, size), "right");
  assert.equal(swipeExit("x", { x: -95, y: 0 }, 0, size), "left");
  assert.equal(swipeExit("x", { x: 60, y: 0 }, 0.1, size), null);
});

test("a quick flick clears it, pulling back keeps it", () => {
  assert.equal(swipeExit("x", { x: 30, y: 0 }, 0.8, size), "right");
  assert.equal(swipeExit("x", { x: 8, y: 0 }, 0.8, size), null);
  assert.equal(swipeExit("x", { x: 120, y: 0 }, -0.8, size), null);
});

test("up clears it, down only gives a little", () => {
  assert.equal(swipeExit("y", { x: 0, y: -35 }, 0, size), "up");
  assert.equal(swipeExit("y", swipeOffset("y", 0, 300), 2, size), null);
  assert.deepEqual(swipeOffset("y", 0, 300), { x: 0, y: 14 });
  assert.deepEqual(swipeOffset("x", -40, 9), { x: -40, y: 0 });
});
