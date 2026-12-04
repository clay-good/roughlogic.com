// Safe curve speed from superelevation (AASHTO point-mass): value-pin (calc-civil.js).
//
// computeSuperelevationSafeCurveSpeed: V = sqrt(15 R (e + f)) mph, the inverse of e + f = V^2/(15 R). Only
//   the generic sweeps drove it. The relation is authored here from AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSuperelevationSafeCurveSpeed as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R 1000 ft, e 0.08, f 0.12 -> 54.77 mph", () => {
  const r = compute({ R_ft: 1000, e: 0.08, f: 0.12 });
  assert.ok(near(r.v_mph, Math.sqrt(15 * 1000 * (0.08 + 0.12))), "sqrt(15 R (e+f)) = 54.77 mph");
  assert.ok(near(r.v_mph, 54.772255750516614), "pinned");
});

test("It is the inverse of the superelevation tile (that speed needs e+f on this radius)", () => {
  const r = compute({ R_ft: 1000, e: 0.08, f: 0.12 });
  assert.ok(near((r.v_mph * r.v_mph) / (15 * 1000), 0.08 + 0.12), "V^2/(15R) = e + f");
});

test("Guards: non-positive radius, e + f not positive", () => {
  assert.ok(compute({ R_ft: 0, e: 0.08, f: 0.12 }).error, "zero radius refused");
  assert.ok(compute({ R_ft: 1000, e: 0, f: 0 }).error, "e+f=0 refused");
});
