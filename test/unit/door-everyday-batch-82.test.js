import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing question FRAMES, 2026-12-09. A short multi-word curated term is
// matched whenever it is contained in a question, so a frame with no subject
// of its own ("how many people", "cost to run") claims every subject a
// maintainer did not write a longer term for. These are the two that were
// reaching a categorically wrong tile.

// "how many people" targeted occupant-load, a building-code tile, so a boat's
// capacity -- which is a Coast Guard capacity plate, not an egress count --
// reached it for every phrasing except the one curated term that existed.
test("a boat's capacity reaches the boat tile, not the building code one", async () => {
  for (const q of [
    "how many people can my boat hold",
    "how many people fit in my boat",
    "how many people fit in a boat",
    "how many people can a 16 foot boat hold",
    "how many people in a boat",
    "how many passengers in a boat",
    "how many people can a boat hold",
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "boat-persons-capacity", `${q} reached ${r.id}`);
  }
});

// The frame keeps its own subject: a room and a restaurant are occupant load,
// which is why the frame was left in place rather than removed.
test("a room's occupant load is untouched", async () => {
  for (const q of ["how many people in a room", "how many people in a restaurant"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "occupant-load", `${q} reached ${r.id}`);
  }
});

// The "cost to run" frames were tried as a removal and put back: without them
// the door answered "a motor" and "a refrigerator" with NO MATCH, and read the
// 5 in "a 5 hp motor" as hours per year -- a wrong number, which is worse than
// a generic answer. These pin that decision, so the frames are not removed
// again without reading this.
test("the cost-to-run frames still answer, and never with a wrong number", async () => {
  for (const q of [
    "how much does it cost to run a motor",
    "how much does it cost to run a refrigerator",
    "how much does it cost to run a 5 hp motor",
    "how much does it cost to run a freezer",
    "how much does it cost to run a space heater",
  ]) {
    const r = await answerQuery({ query: q });
    assert.ok(r.id, `${q} reached nothing`);
    // Whatever tile answers, no input may be filled from the horsepower.
    assert.notEqual(String(r.inputs?.hours_per_year ?? ""), "5", `${q} read "5 hp" as hours`);
  }
  // A pump names its own subject and has a longer term, so it still wins.
  assert.equal((await answerQuery({ query: "how much does it cost to run a well pump" })).id, "motor-operating-cost");
});
