import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// The question-frame sweep, third pass (2026-12-09).

// A round POOL and a round TANK were exactly swapped. "how many gallons in a
// round" targeted cylinder-volume, so it took the pool; and a curated term for
// "how many gallons in a round tank" pointed at pool-volume, which asks for a
// shallow and a deep end. cylinder-volume's own description names "a round
// tank" first, so that term was simply mis-targeted and is now retargeted.
test("a round pool and a round tank are no longer swapped", async () => {
  for (const q of ["how many gallons in a round pool", "gallons in a round pool", "how many gallons in a round above ground pool"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "pool-volume", `${q} reached ${r.id}`);
  }
  for (const q of ["how many gallons in a round tank", "gallons in a round tank"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "cylinder-volume", `${q} reached ${r.id}`);
  }
  // The diameter is read out of the question; the depths are still asked for
  // rather than assumed, which is why this is a MISS and not an answer.
  const sized = await answerQuery({ query: "how many gallons in a 24 foot round pool" });
  assert.equal(sized.id, "pool-volume");
  assert.equal(Number(sized.inputs.diameter_ft), 24);
});

// "how much will i save" targeted compound-interest, so an energy upgrade was
// answered with investment compounding. Each upgrade has a tile that states it:
// envelope-upgrade-savings is literally "what new windows or more insulation
// save a year and how long they take to pay back".
test("an energy upgrade's savings reach an energy tile, not compound interest", async () => {
  assert.equal((await answerQuery({ query: "how much will i save with a heat pump" })).id, "heat-pump-seasonal-energy");
  for (const q of ["how much will i save on insulation", "how much will i save on windows", "how much will i save with new windows"]) {
    assert.equal((await answerQuery({ query: q })).id, "envelope-upgrade-savings", q);
  }
  // The frame keeps its own subject: money over time is still compound interest.
  const r = await answerQuery({ query: "how much will i save in 10 years" });
  assert.equal(r.id, "compound-interest", `reached ${r.id}`);
  assert.equal(Number(r.inputs.years), 10);
});

// "how much chlorine" defaulted to a pool dose; a private well is a shock
// chlorination from the casing diameter and standing water column.
test("a well's chlorine is a shock dose, a pool's is not", async () => {
  for (const q of ["how much chlorine for a well", "how much chlorine to shock a well"]) {
    assert.equal((await answerQuery({ query: q })).id, "well-shock-chlorination", q);
  }
  assert.equal((await answerQuery({ query: "how much chlorine for a pool" })).id, "pool-chlorine-dose");
});
