// ASTM C33 fine-aggregate grading: value-pin (calc-soilproperties.js).
//
// computeFineAggregateGrading: a sand conforms only if all 7 sieves fall within their C33 6.1
//   bands (3/8 100, #4 95-100, #8 80-100, #16 50-85, #30 25-60, #50 5-30, #100 0-10), no more
//   than 45% is retained between consecutive sieves (6.2), and the fineness modulus is 2.3-3.1.
//   Authored from ASTM C33 6, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFineAggregateGrading as compute } from "../../calc-soilproperties.js";

test("a conforming concrete sand (all 7 sieves in band)", () => {
  const r = compute({ p38: 100, p4: 98, p8: 85, p16: 65, p30: 42, p50: 18, p100: 5 });
  assert.equal(r.band_ok, true, "every sieve within its C33 band");
  assert.equal(r.consecutive_ok, true, "widest gap 24% <= 45%");
  assert.equal(r.fm_ok, true, "FM 2.87 in 2.3-3.1");
  assert.equal(r.conforms, true);
});

test("a #50 above its 5-30 band fails the grading", () => {
  // Everything else conforms; only the #50 (35%) is out of its 5-30 band.
  const r = compute({ p38: 100, p4: 98, p8: 85, p16: 65, p30: 42, p50: 35, p100: 5 });
  assert.equal(r.band_ok, false, "#50 35% is over the 30% ceiling");
  assert.equal(r.conforms, false);
});

test("a partial sieve analysis (a missing sieve) does not earn a verdict", () => {
  const r = compute({ p38: 100, p4: 98, p8: 85, p16: 65, p30: 42, p50: 18 });
  assert.ok(r.error, "all seven sieves are required");
});
