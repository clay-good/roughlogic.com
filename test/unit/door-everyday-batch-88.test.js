import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

// Probing everyday trade questions at the agent door, 2026-12-12.

// "how many gallons of water in 100 feet of 2 inch pipe" came back as a pipe's
// maximum flow through a 1,200 INCH pipe: the 100 feet was converted into the
// inside-diameter box while the 2 inch, already in that box's unit, went
// unread. A conversion now yields to a figure written in the box's own unit.
test("a conversion yields to a figure already in the box's own unit", () => {
  const rows = [
    { d: "flow_gpm", l: "Flow", u: "gpm", k: "number" },
    { d: "diameter_in", l: "Inside diameter", u: "in", k: "number" },
  ];
  const f = queryFill("how many gallons of water in 100 feet of 2 inch pipe", rows);
  assert.equal(f.filled.diameter_in, "2");
  assert.ok(!(f.converted || []).includes("diameter_in"));
});

// ...and with the 100 ft left unread, the runner-up that reads both numbers
// takes the question. It had been held back because the first pick's mode
// dropdown, which no number set, counted as a fill.
test("water held in a run of pipe reaches pipe volume; flow stays on velocity", async () => {
  const v = await answerQuery({ query: "how many gallons of water in 100 feet of 2 inch pipe" });
  assert.equal(v.id, "pipe-volume", JSON.stringify(v.inputs));
  assert.equal(Number(v.inputs.length_ft), 100);
  const f = await answerQuery({ query: "how much water can a 2 inch pipe carry" });
  assert.equal(f.id, "pipe-velocity");
  assert.equal(Number(f.inputs.diameter_in), 2);
});

// Three sides written together lost one each way. "Drywall for a 12x14x8 room"
// read "14x8 room" as the room and dropped the 12 -- a two-side rule started
// inside the longer size -- and then "8 ft room" read the 8 as a room box's.
// "A 10x20x5 pool" has two depth boxes, so its one depth went nowhere; and in
// "10x20x3 inch" the glued 3 never became a number at all.
test("a room's three sides fill length, width and wall height", async () => {
  for (const q of ["how many sheets of drywall for a 12x14x8 room", "how much paint for a 12x14x8 room"]) {
    const r = await answerQuery({ query: q });
    assert.deepEqual([r.inputs.room_length_ft, r.inputs.room_width_ft, r.inputs.wall_height_ft].map(Number), [12, 14, 8], q);
  }
});

test("a pool's one depth is both ends", async () => {
  const r = await answerQuery({ query: "how many gallons in a 10x20x5 pool" });
  assert.equal(r.id, "pool-volume");
  assert.deepEqual([r.inputs.length_ft, r.inputs.width_ft, r.inputs.shallow_ft, r.inputs.deep_ft].map(Number), [10, 20, 5, 5]);
});

test("a glued third side is the plan's depth", () => {
  const rows = [
    { d: "area_ft2", l: "Area", u: "ft2", k: "number" },
    { d: "depth_in", l: "Depth", u: "in", k: "number" },
  ];
  assert.deepEqual(queryFill("how much mulch for a 10x20x3 inch bed", rows).filled, { area_ft2: "200", depth_in: "3" });
});
