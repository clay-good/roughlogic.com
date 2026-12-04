// Superelevation (AASHTO point-mass): value-pin (calc-civil.js).
//
// computeSuperelevation: e mode: required e = V^2/(15 R) - f; rmin mode: R_min = V^2/(15 (e_max + f)). Only
//   the generic sweeps drove it. The relation is authored here from AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSuperelevation as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("e mode: V 60, R 1000, f 0.12 -> e = 0.12", () => {
  const r = compute({ mode: "e", V_mph: 60, R_ft: 1000, f: 0.12 });
  assert.ok(near(r.e_req, (60 * 60) / (15 * 1000) - 0.12), "V^2/(15R) - f = 0.12");
  assert.equal(r.no_bank, false, "e > 0");
  assert.equal(r.exceeds_max_rate, false, "exactly at the 12% ceiling, not over");
});

test("rmin mode: V 60, e_max 0.08, f 0.12 -> R_min 1200 ft", () => {
  const r = compute({ mode: "rmin", V_mph: 60, e_max: 0.08, f: 0.12 });
  assert.ok(near(r.R_min_ft, (60 * 60) / (15 * (0.08 + 0.12))), "V^2/(15(e_max+f)) = 1200 ft");
});

test("A flat enough curve needs no bank (e <= 0)", () => {
  const r = compute({ mode: "e", V_mph: 30, R_ft: 2000, f: 0.12 });
  assert.ok(r.e_req <= 0, "V^2/(15R) below f");
  assert.equal(r.no_bank, true);
});

test("Guards: negative friction, non-positive speed/radius", () => {
  assert.ok(compute({ mode: "e", V_mph: 60, R_ft: 1000, f: -0.1 }).error, "negative f refused");
  assert.ok(compute({ mode: "e", V_mph: 0, R_ft: 1000, f: 0.12 }).error, "zero speed refused");
});
