import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// The question-frame sweep, continued (2026-12-09). Four more subjects a frame
// was answering with its default when a specialist tile existed. The frames
// themselves are right for their own subjects and stay; each test pins both.

// The most consequential: abyc-dc-wire's own description is "why a dockside
// NEC wire size undersizes on a boat" -- ABYC E-11 sizes on the ROUND-TRIP
// length. "what size wire for a" was handing boats the NEC answer, which that
// tile exists to warn against.
test("a boat's wire size reaches the ABYC tile, not the NEC one", async () => {
  for (const q of ["what size wire for a boat", "wire size for a boat", "what size wire on a boat", "what size wire for a boat battery", "boat wire size"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "abyc-dc-wire", `${q} reached ${r.id}`);
  }
  // Fixed wiring is still NEC, and still reads the amps out of the question.
  const r = await answerQuery({ query: "what size wire for a 50 amp run" });
  assert.equal(r.id, "conductor-size-for-amps", `reached ${r.id}`);
  assert.equal(Number(r.inputs.load_a), 50);
});

// "what size breaker" defaulted to breaker-sizing for heat trace, but the
// heat-trace tile derives the circuit from the cable's own watts per foot.
test("heat trace sizes its own circuit", async () => {
  for (const q of ["what size breaker for heat trace", "breaker for heat trace"]) {
    assert.equal((await answerQuery({ query: q })).id, "heat-trace-sizing", q);
  }
  // The other subjects of that frame keep their specialists.
  assert.equal((await answerQuery({ query: "what size breaker for a motor" })).id, "motor-branch-protection");
  assert.equal((await answerQuery({ query: "what size breaker for an ev charger" })).id, "ev-charger-load");
});

// "how much paint" defaulted to wall coverage; pavement marking is paint AND
// glass beads over a stripe area, which is a different calculation.
test("pavement striping reaches the marking tile, and a room does not", async () => {
  for (const q of ["how much paint for parking lot striping", "paint for parking lot striping", "how much paint for striping"]) {
    assert.equal((await answerQuery({ query: q })).id, "striping-paint-quantity", q);
  }
  for (const q of ["how much paint for a room", "how much paint to cover a deck"]) {
    assert.equal((await answerQuery({ query: q })).id, "paint-coverage", q);
  }
});

// "how many acres" answered square-footage, an area conversion; carrying
// capacity is forage and animal-unit-months. At the door this one was NO MATCH
// rather than a wrong tile, so it was headroom, not a misroute.
test("cattle per acre reaches the stocking-rate tile", async () => {
  for (const q of ["how many cows per acre", "how many cattle per acre", "cows per acre"]) {
    assert.equal((await answerQuery({ query: q })).id, "cattle-stocking-rate", q);
  }
  assert.equal((await answerQuery({ query: "how many acres in a field" })).id, "square-footage");
});
