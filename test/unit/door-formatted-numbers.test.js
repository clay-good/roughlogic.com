// FORMATTED NUMBERS AT THE AGENT DOOR (added 2026-12-08).
//
// An agent copying a figure from a document passes "1,200" or "$250,000".
// Number() reads both as NaN, so until 2026-12-08 the door handed the raw
// string to the compute, which answered with a misleading refusal
// ("Volume must be positive"). A numeric field now reads comma thousands
// grouping and a leading dollar sign, and a percent-named field reads a
// trailing percent sign. A unit suffix ("1200 ft") is still not stripped:
// the unit may not be the one the field means.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../../mcp/catalog.mjs";

test("door: a comma-grouped number reads as that number", async () => {
  const a = await run({ id: "concrete-weight", inputs: { cubic_yards: "1,200" } });
  const b = await run({ id: "concrete-weight", inputs: { cubic_yards: 1200 } });
  assert.deepEqual(a.result, b.result);
  assert.equal(a.inputs.cubic_yards, 1200);
});

test("door: dollars and a percent sign on a percent field read as numbers", async () => {
  const typed = await run({ id: "lease-vs-buy", inputs: { vehicle_price: "$35,000", apr_pct: "6.5%", resale_pct: "55%" } });
  const plain = await run({ id: "lease-vs-buy", inputs: { vehicle_price: 35000, apr_pct: 6.5, resale_pct: 55 } });
  assert.deepEqual(typed.result, plain.result);
});

test("door: an ambiguous or unit-bearing string is left for the compute to refuse", async () => {
  for (const v of ["1,20", "1200 ft", "12.5%"]) {
    const r = await run({ id: "concrete-weight", inputs: { cubic_yards: v } });
    assert.equal(r.inputs.cubic_yards, v, v);
    assert.ok("error" in r.result, v);
  }
});
