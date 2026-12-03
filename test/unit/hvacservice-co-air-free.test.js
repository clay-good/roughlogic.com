// Air-free CO correction (dilution normalization): value-pin (calc-hvacservice.js).
//
// computeCoAirFree: as-measured CO is diluted by excess and dilution air, so it is scaled to a
//   no-dilution basis by CO_air_free = CO x 20.9 / (20.9 - O2), with O2 the flue oxygen (%). The
//   air-free figure is compared to the 400 ppm ANSI Z21 limit and the under-100 ppm field target.
//   Only the generic sweeps drove it. The 20.9% oxygen normalization is authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoAirFree } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 ppm measured at 9% O2 -> ~87.8 ppm air-free, under both thresholds", () => {
  const r = computeCoAirFree({ measured_co_ppm: 50, measured_o2_pct: 9 });
  assert.ok(near(r.co_air_free_ppm, 50 * 20.9 / (20.9 - 9)), "CO_af = CO x 20.9 / (20.9 - O2)");
  assert.ok(near(r.co_air_free_ppm, 87.81512605042016));
  assert.equal(r.over_ansi, false, "under the 400 ppm ANSI limit");
  assert.equal(r.over_field, false, "under the 100 ppm field target");
});

test("Correction grows as the flue oxygen rises (more dilution to undo)", () => {
  const lo = computeCoAirFree({ measured_co_ppm: 100, measured_o2_pct: 3 });
  const hi = computeCoAirFree({ measured_co_ppm: 100, measured_o2_pct: 15 });
  assert.ok(hi.co_air_free_ppm > lo.co_air_free_ppm, "higher O2 means a larger air-free figure");
  assert.ok(near(lo.co_air_free_ppm, 100 * 20.9 / (20.9 - 3)));
});

test("A high air-free figure trips the ANSI and field flags", () => {
  const r = computeCoAirFree({ measured_co_ppm: 300, measured_o2_pct: 9 });
  assert.ok(near(r.co_air_free_ppm, 300 * 20.9 / 11.9));
  assert.equal(r.over_ansi, true, "526 ppm exceeds 400");
  assert.equal(r.over_field, true, "and exceeds 100");
});

test("Guards: missing O2, O2 at or above 20.9%, negative CO or O2", () => {
  assert.ok(computeCoAirFree({ measured_co_ppm: 50, measured_o2_pct: null }).error, "missing O2 refused");
  assert.ok(computeCoAirFree({ measured_co_ppm: 50, measured_o2_pct: 20.9 }).error, "O2 at 20.9% refused");
  assert.ok(computeCoAirFree({ measured_co_ppm: -1, measured_o2_pct: 9 }).error, "negative CO refused");
  assert.ok(computeCoAirFree({ measured_co_ppm: 50, measured_o2_pct: -1 }).error, "negative O2 refused");
});
