import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing everyday questions at the website ranker, 2026-12-09.
// "how much propane does a 20 lb tank hold" was answered by recovery-cylinder,
// an HVAC REFRIGERANT cylinder, because it also explains an 80% fill rule. The
// tile that answers it is propane-fill-outage, which works from a tank's water
// capacity. (At the door that query is still NO_MATCH, correctly: "20 lb" is a
// product fact, not the gallon water capacity the tile asks for.)
test("a propane tank's capacity reaches the tank-capacity tile", async () => {
  const r = await answerQuery({ query: "how much propane in a 500 gallon tank" });
  assert.equal(r.id, "propane-fill-outage", `reached ${r.id}`);
  assert.equal(Number(r.inputs.water_capacity_gal), 500);
});

// ... and must not steal the question about how long the tank LASTS, which is
// a different tile and was already right.
test("how long a tank lasts still reaches the run-time tile", async () => {
  const r = await answerQuery({ query: "how long will a 20 lb propane tank last on a grill" });
  assert.equal(r.id, "fuel-burn-rate", `reached ${r.id}`); // spec-v2070
});

// "how much lumber in a tree" reached lumber-spans, a span table. timber-cruise
// is the tile: board feet per log by Doyle, Scribner Decimal C or
// International 1/4.
test("the lumber in a log reaches the log rules", async () => {
  for (const q of ["how much lumber in a tree", "board feet in a log"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "timber-cruise", `${q} reached ${r.id}`);
  }
});

// Those terms carry "log" or "tree" so they cannot take dimensional lumber's
// board footage, which is a different tile and was already right.
test("a 2x4's board footage is untouched", async () => {
  const r = await answerQuery({ query: "how many board feet in a 2x4" });
  assert.equal(r.id, "board-footage", `reached ${r.id}`);
  assert.equal(Number(r.inputs.thickness_in), 2);
  assert.equal(Number(r.inputs.width_in), 4);
});
