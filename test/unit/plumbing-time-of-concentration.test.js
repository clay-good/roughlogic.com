// Time of concentration (Kirpich): value-pin (calc-plumbing.js).
//
// computeTimeOfConcentration: the Kirpich formula tc (min) = 0.0078 L^0.77 S^-0.385 (L in ft, S in
//   ft/ft); tc_hr = tc_min / 60. Only the generic sweeps drove it. The Kirpich exponents and
//   coefficient are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTimeOfConcentration } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 ft path at 2% slope -> ~7.2 min", () => {
  const r = computeTimeOfConcentration({ l_ft: 1000, s_slope: 0.02 });
  assert.ok(near(r.tc_min, 0.0078 * Math.pow(1000, 0.77) * Math.pow(0.02, -0.385)), "Kirpich formula");
  assert.ok(near(r.tc_hr, r.tc_min / 60), "min -> hr");
  assert.ok(r.tc_min > 7.1 && r.tc_min < 7.3, "~7.2 min");
});

test("A steeper slope shortens the time of concentration", () => {
  const flat = computeTimeOfConcentration({ l_ft: 1000, s_slope: 0.02 });
  const steep = computeTimeOfConcentration({ l_ft: 1000, s_slope: 0.08 });
  assert.ok(steep.tc_min < flat.tc_min, "steeper, faster");
});

test("Guards: slope in ft/ft (>1 refused), non-positive length/slope", () => {
  assert.ok(computeTimeOfConcentration({ l_ft: 1000, s_slope: 2 }).error, "slope over 1 refused");
  assert.ok(computeTimeOfConcentration({ l_ft: 0, s_slope: 0.02 }).error, "zero length refused");
  assert.ok(computeTimeOfConcentration({ l_ft: 1000, s_slope: 0 }).error, "zero slope refused");
});
