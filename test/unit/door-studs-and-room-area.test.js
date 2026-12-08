// "HOW MANY 2X4 STUDS FOR A 40 FOOT WALL" AND "HOW MANY SQUARE FEET IS A 12
// BY 15 ROOM" ANSWER (2026-12-08).
//
// Both were NO_MATCH: "how many studs" and "how many square feet in a room"
// are curated, but a "2x4" or an "is a" between the words broke the match.
// "studs for a" and "square feet is a" now reach the stud takeoff and square
// footage. And on a tile with no box for a stick's size, "2x4 studs" only
// describes the studs, so its 2 and 4 are not unread values that refuse the
// answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: a stud count with the stud size named answers", async () => {
  const r = await answerQuery({ query: "how many 2x4 studs for a 40 foot wall" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "wood-stud-wall-takeoff");
  assert.equal(Number(r.inputs.wall_length_ft), 40);
});

test("door: 'how many square feet is a 12 by 15 room' is 180 sq ft", async () => {
  const r = await answerQuery({ query: "how many square feet is a 12 by 15 room" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "square-footage");
  assert.equal(Number(r.inputs.length_ft) * Number(r.inputs.width_ft), 180);
});
