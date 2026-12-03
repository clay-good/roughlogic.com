// Stormwater detention volume (Rational method): value-pin (calc-plumbing.js).
//
// computeStormwaterDetentionVolume: peak inflow Q = C i A (cfs); required storage = (Q - allowable
//   release) x duration x 60 (cubic feet); acre-feet = cf / 43,560; gallons = cf x 1728/231. Only the
//   generic sweeps drove it. The C i A inflow and the storage volume are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStormwaterDetentionVolume } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("C 0.9, i 4 in/hr, 5 ac, 10 cfs release, 30 min", () => {
  const r = computeStormwaterDetentionVolume({ runoff_c: 0.9, intensity_in_hr: 4, area_ac: 5, q_allow_cfs: 10, duration_min: 30 });
  assert.ok(near(r.q_in_cfs, 0.9 * 4 * 5), "Q = C i A");
  assert.equal(r.q_in_cfs, 18);
  assert.ok(near(r.storage_cf, (18 - 10) * 30 * 60), "(Q - release) x duration x 60");
  assert.equal(r.storage_cf, 14400);
  assert.ok(near(r.storage_ac_ft, 14400 / 43560), "cf -> acre-feet");
  assert.ok(near(r.storage_gal, 14400 * (1728 / 231)), "cf -> gallons");
});

test("A longer storm stores more at the same inflow and release", () => {
  const a = computeStormwaterDetentionVolume({ runoff_c: 0.9, intensity_in_hr: 4, area_ac: 5, q_allow_cfs: 10, duration_min: 30 });
  const b = computeStormwaterDetentionVolume({ runoff_c: 0.9, intensity_in_hr: 4, area_ac: 5, q_allow_cfs: 10, duration_min: 60 });
  assert.ok(near(b.storage_cf, a.storage_cf * 2), "double duration, double storage");
});

test("Guards: release >= inflow (no detention), C over 1, non-positive inputs", () => {
  assert.ok(computeStormwaterDetentionVolume({ runoff_c: 0.9, intensity_in_hr: 4, area_ac: 5, q_allow_cfs: 20, duration_min: 30 }).error, "release exceeds inflow refused");
  assert.ok(computeStormwaterDetentionVolume({ runoff_c: 1.5, intensity_in_hr: 4, area_ac: 5, q_allow_cfs: 10, duration_min: 30 }).error, "C over 1 refused");
  assert.ok(computeStormwaterDetentionVolume({ runoff_c: 0.9, intensity_in_hr: 0, area_ac: 5, q_allow_cfs: 10, duration_min: 30 }).error, "zero intensity refused");
});
