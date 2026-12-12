// "HOW MANY CUBIC FEET IN A 10X10X8 ROOM" ANSWERS (spec-v2048, 2026-12-08).
//
// No calculator turned three plain sides into a volume, and no fill rule read
// three sides at once: "10x10x8" and "3 ft by 2 ft by 2 ft" filled two of a
// tile's length, width and height, or none. On a tile with one length, one
// width and one height (or depth) box, an A x B x C in the question now fills
// them in that order, in the units written or else the tile's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: room volume from three sides", async () => {
  const r = await answerQuery({ query: "how many cubic feet in a 10x10x8 room" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "room-volume");
  assert.equal(r.result.cubic_feet, 800);
  const box = await answerQuery({ query: "volume of a box 3 ft by 2 ft by 2 ft" });
  assert.equal(box.result.cubic_feet, 12);
});

test("door: three sides in inches fill an inch tile", async () => {
  const r = await answerQuery({ query: "how much epoxy for a 48x24x2 river table" });
  assert.equal(r.id, "epoxy-pour-volume");
  assert.deepEqual([r.inputs.length_in, r.inputs.width_in, r.inputs.depth_in].map(Number), [48, 24, 2]);
});

// "a 48x13x21 aquarium" read 48 by 13 FEET as a floor-load footprint, dropped
// the 21 and answered "within 40 psf" (2026-12-12): two sides of three are a
// plan only where a depth, thickness or height box takes the third. With no
// calculator for the box, saying so beats that answer.
test("door: two of three sides are not a plan", async () => {
  const r = await answerQuery({ query: "how many gallons in a 48x13x21 aquarium" });
  assert.notEqual(r.status, "OK", JSON.stringify(r.inputs));
});
