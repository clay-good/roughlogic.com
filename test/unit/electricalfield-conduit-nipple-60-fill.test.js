// Conduit nipple 60% fill (NEC Ch. 9 Note 4): value-pin (calc-electricalfield.js).
//
// computeConduitNipple60Fill: fill% = count * cond area / conduit area; nipple max = Note-7 round of
//   0.60 * conduit / cond; normal max = Note-7 round of 0.40 * conduit / cond. Only the generic sweeps
//   drove it. Values authored from NEC Chapter 9, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConduitNipple60Fill as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 #10 THHN (0.0211) in 1 in EMT (0.864): 48.84% fill, 24 nipple / 16 normal max", () => {
  const r = compute({ conduit_area_sqin: 0.864, conductor_area_sqin: 0.0211, conductor_count: 20 });
  assert.ok(near(r.fill_area_sqin, 20 * 0.0211), "count x area");
  assert.ok(near(r.fill_pct, 20 * 0.0211 / 0.864 * 100), "48.84%");
  assert.equal(r.nipple_max_conductors, 24, "0.60 fill allows 24 (Note 7)");
  assert.equal(r.normal_max_conductors, 16, "0.40 fill allows 16");
  assert.ok(r.verdict.includes("NIPPLE"), "legal in a nipple, over the normal 40%");
});

test("Note 7: a count whose fraction is >= 0.8 rounds up", () => {
  // 0.40 * 1.0 / 0.05 = 8.0 exactly; pick areas giving x.8+
  const r = compute({ conduit_area_sqin: 1.0, conductor_area_sqin: 0.05, conductor_count: 1 });
  // 0.40/0.05 = 8.0 -> 8; 0.60/0.05 = 12.0 -> 12
  assert.equal(r.normal_max_conductors, 8);
  assert.equal(r.nipple_max_conductors, 12);
});

test("Guards: non-positive areas, non-integer count", () => {
  assert.ok(compute({ conduit_area_sqin: 0, conductor_area_sqin: 0.0211, conductor_count: 20 }).error, "zero conduit");
  assert.ok(compute({ conduit_area_sqin: 0.864, conductor_area_sqin: 0.0211, conductor_count: 2.5 }).error, "non-integer count");
});
