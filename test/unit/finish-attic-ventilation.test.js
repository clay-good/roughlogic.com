// Attic ventilation net free area: value-pin (calc-finish.js).
//
// computeAtticVentilation: net free area = attic floor area / divisor (150 or 300), converted to sq in at
//   144 sq in/sq ft; split half intake, half exhaust (the balanced 50/50 rule); intake vents = ceil(intake
//   / per-vent NFA); ridge lf = exhaust / ridge NFA per lf. Only the generic sweeps drove it. The IRC ratio
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAtticVentilation as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1500 sqft attic, 1/150, 9 sqin intake, 18 sqin/lf ridge -> 10 sqft NFA, 720 sqin each way, 80 vents, 40 lf ridge", () => {
  const r = compute({ attic_floor_area_sqft: 1500, ratio: "150", intake_vent_nfa_sqin: 9, ridge_nfa_per_lf_sqin: 18 });
  assert.ok(near(r.nfa_sqft, 1500 / 150), "area / 150 = 10 sq ft");
  assert.ok(near(r.nfa_sqin, 10 * 144), "x144 = 1440 sq in");
  assert.ok(near(r.intake_sqin, 720) && near(r.exhaust_sqin, 720), "split 50/50");
  assert.equal(r.intake_vents, Math.ceil(720 / 9 - 1e-9), "80 intake vents");
  assert.ok(near(r.ridge_lf, 720 / 18), "40 lf of ridge vent");
});

test("The 1/300 ratio needs half the net free area of 1/150", () => {
  const r150 = compute({ attic_floor_area_sqft: 1500, ratio: "150" }).nfa_sqin;
  const r300 = compute({ attic_floor_area_sqft: 1500, ratio: "300" }).nfa_sqin;
  assert.ok(near(r300, r150 / 2), "1/300 is half of 1/150");
});

test("Guards: non-positive attic area, bad ratio, negative vent NFA", () => {
  assert.ok(compute({ attic_floor_area_sqft: 0, ratio: "150" }).error, "zero area refused");
  assert.ok(compute({ attic_floor_area_sqft: 1500, ratio: "200" }).error, "unsupported ratio refused");
  assert.ok(compute({ attic_floor_area_sqft: 1500, ratio: "150", intake_vent_nfa_sqin: -1 }).error, "negative NFA refused");
});
