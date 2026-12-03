// Hydronic baseboard active length for a load (inverse of baseboard-output): value-pin (calc-hvac.js).
//
// computeBaseboardLengthForLoad: length = target_load / (btu_per_ft x flow_factor), where
//   btu_per_ft is the manufacturer table value interpolated at the average water temperature
//   (via computeBaseboardOutput) and flow_factor is its flow correction.
// Only the generic sweeps drove it. The target/(btu_per_ft x flow_factor) inversion is authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBaseboardLengthForLoad } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4800 BTU/hr at 180 F water, 1 gpm -> 8.28 ft of 580 BTU/hr-ft baseboard", () => {
  const r = computeBaseboardLengthForLoad({ target_btuhr: 4800, water_temp_F: 180, flow_gpm: 1, model: "slant_fin_baseline" });
  assert.equal(r.btu_per_ft, 580, "table value at 180 F");
  assert.equal(r.flow_factor, 1, "1 gpm is the baseline flow");
  assert.ok(near(r.length_ft, 4800 / (580 * 1)), "length = target / (btu_per_ft x flow_factor)");
  assert.ok(near(r.length_ft, 8.275862068965518));
});

test("Length is inverse in the load's per-foot output: a bigger load needs more length", () => {
  const small = computeBaseboardLengthForLoad({ target_btuhr: 4800, water_temp_F: 180, flow_gpm: 1 });
  const big = computeBaseboardLengthForLoad({ target_btuhr: 9600, water_temp_F: 180, flow_gpm: 1 });
  assert.ok(near(big.length_ft, small.length_ft * 2), "twice the load, twice the length at the same water temp");
});

test("Hotter water raises output per foot and shortens the run", () => {
  const hot = computeBaseboardLengthForLoad({ target_btuhr: 4800, water_temp_F: 200, flow_gpm: 1 });
  const cool = computeBaseboardLengthForLoad({ target_btuhr: 4800, water_temp_F: 160, flow_gpm: 1 });
  assert.ok(hot.btu_per_ft > cool.btu_per_ft, "hotter water, more BTU/hr per foot");
  assert.ok(hot.length_ft < cool.length_ft, "so a shorter run carries the same load");
});

test("Guard: a non-positive target load is refused", () => {
  assert.ok(computeBaseboardLengthForLoad({ target_btuhr: 0, water_temp_F: 180, flow_gpm: 1 }).error, "zero load refused");
});
