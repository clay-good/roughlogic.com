// Bearing dynamic equivalent load: value-pin (calc-machining.js).
//
// computeBearingEquivalentLoad is the ISO 281 dynamic equivalent load for a
// single-row deep-groove ball bearing: P = X*Fr + Y*Fa, with X/Y and the e-ratio
// interpolated on Fa/C0. At or below e the radial load governs (X=1, Y=0, P=Fr);
// above e the thrust is carried with X=0.56 and the interpolated Y, and P is
// floored at Fr. Only the generic bounds sweeps drove it; no test pinned the
// values. They are the ISO 281 table/relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBearingEquivalentLoad } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { radial_load_lbf: 1000, thrust_load_lbf: 500, static_rating_lbf: 5000 };

test("Above e the thrust governs: P = 0.56*Fr + Y*Fa with interpolated e and Y", () => {
  const r = computeBearingEquivalentLoad(base);
  // Fa/C0 = 0.1, between table rows (0.084, .28, 1.55) and (0.110, .30, 1.45)
  assert.ok(Math.abs(r.e_ratio - 0.292308) < 1e-5, `e ~0.2923, got ${r.e_ratio}`);
  assert.ok(Math.abs(r.y_factor - 1.488462) < 1e-5, `Y ~1.4885, got ${r.y_factor}`);
  assert.ok(near(r.fa_over_fr, 0.5), "Fa/Fr = 0.5");
  assert.equal(r.thrust_governs, true, "0.5 > e -> thrust governs");
  assert.equal(r.x_factor, 0.56, "X = 0.56 above e");
  assert.ok(near(r.equivalent_load_lbf, 0.56 * 1000 + r.y_factor * 500), "P = 0.56 Fr + Y Fa");
  assert.ok(Math.abs(r.equivalent_load_lbf - 1304.23) < 0.01, `~1304 lbf, got ${r.equivalent_load_lbf}`);
});

test("With no thrust, P = Fr exactly (X=1, Y=0)", () => {
  const r = computeBearingEquivalentLoad({ ...base, thrust_load_lbf: 0 });
  assert.equal(r.thrust_governs, false, "no thrust");
  assert.equal(r.x_factor, 1, "X = 1");
  assert.equal(r.y_factor, 0, "Y = 0");
  assert.equal(r.equivalent_load_lbf, 1000, "P = Fr");
});

test("Light thrust at or below e: the radial load governs and floors P at Fr", () => {
  // Fa = 100 -> Fa/Fr = 0.1, below e (~0.21 at Fa/C0 = 0.02)
  const r = computeBearingEquivalentLoad({ ...base, thrust_load_lbf: 100 });
  assert.ok(r.fa_over_fr <= r.e_ratio, "Fa/Fr at or below e");
  assert.equal(r.thrust_governs, false, "radial governs");
  assert.equal(r.equivalent_load_lbf, 1000, "P floored at Fr");
});

test("Equivalent load never drops below the radial load", () => {
  for (const Fa of [0, 50, 200, 500, 1500]) {
    const r = computeBearingEquivalentLoad({ ...base, thrust_load_lbf: Fa });
    assert.ok(r.equivalent_load_lbf >= 1000 - 1e-9, `P >= Fr at Fa=${Fa}, got ${r.equivalent_load_lbf}`);
  }
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBearingEquivalentLoad({ ...base, radial_load_lbf: 0 }).error, "Fr <= 0");
  assert.ok(computeBearingEquivalentLoad({ ...base, thrust_load_lbf: -1 }).error, "Fa < 0");
  assert.ok(computeBearingEquivalentLoad({ ...base, static_rating_lbf: 0 }).error, "C0 <= 0");
});
