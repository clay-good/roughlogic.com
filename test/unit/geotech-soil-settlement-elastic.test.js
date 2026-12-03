// Theory-of-elasticity immediate settlement: value-pin (calc-geotech.js).
//
// computeSoilSettlementElastic: Se = q B (1 - nu^2) Is / Es, with the shape/rigidity influence factor Is
//   (~0.82 rigid square); reported in feet and inches with a 1 in serviceability read. Only the generic
//   sweeps drove it. The elastic settlement formula is authored here (Bowles), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilSettlementElastic as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("q 3 ksf, B 6 ft, Es 250 ksf, nu 0.3, Is 0.82 -> 0.0537 ft (0.645 in), within 1 in", () => {
  const r = compute({ q_ksf: 3, b_ft: 6, es_ksf: 250, nu: 0.3, is_f: 0.82 });
  assert.ok(near(r.se_ft, (3 * 6 * (1 - 0.3 * 0.3) * 0.82) / 250), "q B (1-nu^2) Is / Es");
  assert.ok(near(r.se_in, r.se_ft * 12), "ft -> in");
  assert.ok(near(r.se_in, 0.644717, 1e-5), "~0.645 in");
  assert.ok(/within/.test(r.verdict), "under the 1 in limit");
});

test("A softer soil (lower Es) settles more and trips the 1 in serviceability read", () => {
  const r = compute({ q_ksf: 3, b_ft: 6, es_ksf: 150, nu: 0.3, is_f: 0.82 });
  assert.ok(r.se_in > 1, "over 1 in on soft soil");
  assert.ok(/over/.test(r.verdict), "flagged over the limit");
});

test("Guards: non-positive q/B/Es, Poisson's ratio at or above 0.5", () => {
  assert.ok(compute({ q_ksf: 0, b_ft: 6, es_ksf: 250 }).error, "zero pressure refused");
  assert.ok(compute({ q_ksf: 3, b_ft: 0, es_ksf: 250 }).error, "zero width refused");
  assert.ok(compute({ q_ksf: 3, b_ft: 6, es_ksf: 0 }).error, "zero modulus refused");
  assert.ok(compute({ q_ksf: 3, b_ft: 6, es_ksf: 250, nu: 0.5 }).error, "nu 0.5 refused");
});
