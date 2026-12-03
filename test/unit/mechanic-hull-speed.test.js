// Displacement hull speed (Froude speed-length): value-pin (calc-mechanic.js).
//
// computeHullSpeed is the classic naval-architecture relation:
//   hull speed (kn) = 1.34 x sqrt(LWL in ft)
//   speed-length ratio = actual speed / sqrt(LWL)
//   regime: SL <= 1.34 displacement, 1.34-2.5 semi-displacement, > 2.5 planing
// Only the generic sweeps drove it. The 1.34 coefficient and the regime thresholds
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHullSpeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Hull speed = 1.34 x sqrt(LWL)", () => {
  const r = computeHullSpeed({ lwl_ft: 25 });
  assert.ok(near(r.hull_speed_kn, 1.34 * Math.sqrt(25)), "1.34 x sqrt(25) = 1.34 x 5 = 6.7 kn");
  assert.ok(near(r.hull_speed_kn, 6.7));
});

test("Quadrupling LWL doubles the hull speed (sqrt law)", () => {
  const short = computeHullSpeed({ lwl_ft: 25 });
  const long = computeHullSpeed({ lwl_ft: 100 });
  assert.ok(near(long.hull_speed_kn, 2 * short.hull_speed_kn), "4x LWL -> 2x hull speed");
});

test("Speed-length ratio = speed / sqrt(LWL)", () => {
  const r = computeHullSpeed({ lwl_ft: 25, actual_speed_kn: 6.7 });
  assert.ok(near(r.sl_ratio, 6.7 / Math.sqrt(25)), "6.7 / 5 = 1.34 at hull speed");
  assert.ok(near(r.sl_ratio, 1.34));
});

test("Regime bands fall at SL 1.34 and 2.5", () => {
  const disp = computeHullSpeed({ lwl_ft: 25, actual_speed_kn: 6.5 });   // SL 1.30
  assert.equal(disp.regime, "displacement", "SL 1.30 is displacement");
  const semi = computeHullSpeed({ lwl_ft: 25, actual_speed_kn: 10 });     // SL 2.0
  assert.equal(semi.regime, "semi-displacement", "SL 2.0 is semi-displacement");
  const plane = computeHullSpeed({ lwl_ft: 25, actual_speed_kn: 15 });    // SL 3.0
  assert.equal(plane.regime, "planing", "SL 3.0 is planing");
});

test("No actual speed means no SL ratio or regime", () => {
  const r = computeHullSpeed({ lwl_ft: 25, actual_speed_kn: 0 });
  assert.equal(r.sl_ratio, null, "no speed -> no SL ratio");
  assert.equal(r.regime, null, "no speed -> no regime");
});

test("Non-positive LWL and negative speed are refused", () => {
  assert.ok(computeHullSpeed({ lwl_ft: 0 }).error, "zero LWL refused");
  assert.ok(computeHullSpeed({ lwl_ft: 25, actual_speed_kn: -1 }).error, "negative speed refused");
});
