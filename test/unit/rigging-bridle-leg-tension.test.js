// Two-leg bridle tension by static resolution: value-pin (calc-rigging.js).
//
// computeBridleLegTension resolves an apex load W between two legs given each leg's horizontal run and
// vertical rise. With unit direction cosines (a = run/L, b = rise/L) the two legs must satisfy
//   horizontal equilibrium:  T1 a1 = T2 a2   and   vertical equilibrium: T1 b1 + T2 b2 = W.
// Only the generic sweeps drove it. The equilibrium equations are authored here; the returned tensions are
// checked to satisfy them (and against the symmetric closed form), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBridleLegTension } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Symmetric 3-4-5 legs, 2000 lb apex -> 1250 lb each, 750 lb horizontal", () => {
  const r = computeBridleLegTension({ apex_load_lb: 2000, run1_ft: 3, rise1_ft: 4, run2_ft: 3, rise2_ft: 4 });
  // Symmetric closed form: each leg carries W/2 vertically; T = (W/2)/sin(th), sin(th) = rise/L = 4/5.
  assert.ok(near(r.t1_lb, (2000 / 2) / (4 / 5)), "T = (W/2)/sin(th) on a symmetric bridle");
  assert.equal(r.t1_lb, 1250);
  assert.equal(r.t2_lb, 1250);
  assert.ok(near(r.horizontal_lb, 1250 * (3 / 5)), "horizontal = T cos(th)");
  assert.equal(r.horizontal_lb, 750);
  assert.ok(near(r.l1_ft, 5), "3-4-5 leg length");
});

test("Uneven legs satisfy both equilibrium equations; the steeper leg carries more", () => {
  const r = computeBridleLegTension({ apex_load_lb: 2000, run1_ft: 6, rise1_ft: 4, run2_ft: 3, rise2_ft: 4 });
  const L1 = Math.hypot(6, 4), L2 = Math.hypot(3, 4);
  const a1 = 6 / L1, b1 = 4 / L1, a2 = 3 / L2, b2 = 4 / L2;
  assert.ok(near(r.t1_lb * a1, r.t2_lb * a2), "horizontal equilibrium: T1 a1 = T2 a2");
  assert.ok(near(r.t1_lb * b1 + r.t2_lb * b2, 2000), "vertical equilibrium: T1 b1 + T2 b2 = W");
  assert.ok(r.t2_lb > r.t1_lb, "the steeper leg (leg 2, closer to vertical) carries more");
  assert.ok(near(r.t2_lb, 1666.6666666666667));
  assert.ok(near(r.horizontal_lb, r.t1_lb * a1));
});

test("A shallow bridle multiplies leg tension above the hung load", () => {
  const shallow = computeBridleLegTension({ apex_load_lb: 2000, run1_ft: 10, rise1_ft: 2, run2_ft: 10, rise2_ft: 2 });
  assert.ok(shallow.t1_lb > 2000, "a near-horizontal leg exceeds the load it hangs");
});

test("Guards: non-positive apex load, non-positive run/rise", () => {
  assert.ok(computeBridleLegTension({ apex_load_lb: 0, run1_ft: 3, rise1_ft: 4, run2_ft: 3, rise2_ft: 4 }).error, "zero load refused");
  assert.ok(computeBridleLegTension({ apex_load_lb: 2000, run1_ft: 0, rise1_ft: 4, run2_ft: 3, rise2_ft: 4 }).error, "zero run refused");
  assert.ok(computeBridleLegTension({ apex_load_lb: 2000, run1_ft: 3, rise1_ft: 0, run2_ft: 3, rise2_ft: 4 }).error, "zero rise refused");
});
