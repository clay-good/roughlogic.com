import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing everyday trade questions at the agent door, 2026-12-12 (third batch).

// Each of these was NO_MATCH at the door while the website ranked the right
// tile first: "6 ft" missed the curated "6 foot opening", and nothing curated
// "btu needed to heat" or "how much gravel for a".
test("a header for a bare opening reaches header sizing with its span", async () => {
  for (const q of ["what size header for a 6 ft opening", "what size header for an 8 foot opening"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "header-sizing", q);
    assert.ok(Number(r.inputs.header_span_ft) > 0, q);
  }
});

test("btu needed to heat a house reaches the heating load, with the floor area", async () => {
  const r = await answerQuery({ query: "btu needed to heat a 1500 sq ft house" });
  assert.equal(r.id, "manual-j-heating");
  assert.equal(Number(r.inputs.floor_area_ft2), 1500);
});

// ...but a pool or a hot tub is not a house: the longer term keeps them on the
// pool heater (the website's first pick for both).
test("btu to heat a pool or hot tub stays on the pool heater", async () => {
  for (const q of ["how many btu to heat a pool", "btu needed to heat a hot tub"]) {
    assert.equal((await answerQuery({ query: q })).id, "pool-heater-btu", q);
  }
});

// Gravel for a driveway went to the mulch/topsoil volume; the gravel tile
// answers in tons as well as yards.
test("how much gravel for a driveway reaches the gravel tile", async () => {
  const r = await answerQuery({ query: "how much gravel for a 20x30 driveway 6 inches deep" });
  assert.equal(r.id, "aggregate");
  assert.equal(Number(r.inputs.area_ft2), 600);
  assert.equal(Number(r.inputs.depth_in), 6);
});

// "to R38" left the target R-value unread and asked for it. Read only where
// exactly one box asks for an R-value; two-box tiles keep asking.
test("R38 and R-38 fill the one R-value box", async () => {
  for (const [q, r38] of [["how much insulation for a 1000 sq ft attic to R38", 38], ["blown insulation to R-49 for 800 sq ft", 49]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "blown-insulation-coverage", q);
    assert.equal(Number(r.inputs.target_r), r38, q);
  }
});
