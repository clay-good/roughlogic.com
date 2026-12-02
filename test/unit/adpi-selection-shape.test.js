// ASHRAE ADPI selection table: shape hold (calc-hvacairside.js).
//
// _ADPI_TABLE is the ASHRAE Air Diffusion Performance Index selection guide: for
// each outlet type and cooling load it gives the optimal throw/length ratio, the
// maximum achievable ADPI, the above-threshold ADPI, and the acceptable T/L band.
// The mutation screen (docs/table-mutation-screen.md) found 85 of its ~91 numbers
// held by no test -- its largest survivor. The exact values are from the ASHRAE
// Handbook (Fundamentals), which is paywalled, so they are NOT value-pinned here;
// this test holds the structure the table must have, which catches a transcription
// error that breaks a bound or an ordering:
//   - the maximum ADPI is a percentage in [0, 100];
//   - a lighter cooling load never caps the ADPI lower (max is non-decreasing as
//     the load drops 80 -> 60 -> 40 -> 20);
//   - the optimal T/L is positive and lies within its acceptable band;
//   - the above-threshold ADPI never exceeds the maximum ADPI.
//
// Driven through the public computeAdpiSelection.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAdpiSelection } from "../../calc-hvacairside.js";

const TYPES = ["high-sidewall", "circular-ceiling", "sill-straight", "sill-spread", "ceiling-slot"];
const LOADS = [80, 60, 40, 20]; // Btu/hr per ft^2, heaviest first

const sel = (diffuser_type, cooling_load) =>
  computeAdpiSelection({ diffuser_type, cooling_load, throw_ft: 8, char_length_ft: 10 });

test("ADPI table: max ADPI is in [0,100] and never falls as the cooling load drops", () => {
  for (const type of TYPES) {
    let prevMax = -Infinity;
    for (const load of LOADS) {
      const r = sel(type, load);
      assert.ok(r.max_adpi >= 0 && r.max_adpi <= 100, `${type} @${load}: max ADPI ${r.max_adpi} outside [0,100]`);
      assert.ok(r.max_adpi >= prevMax, `${type}: max ADPI ${r.max_adpi} fell as the load dropped (prev ${prevMax})`);
      prevMax = r.max_adpi;
    }
  }
});

test("ADPI table: the optimal T/L is positive and inside its acceptable band", () => {
  for (const type of TYPES) {
    for (const load of LOADS) {
      const r = sel(type, load);
      assert.ok(r.opt_ratio > 0, `${type} @${load}: optimal T/L ${r.opt_ratio} not positive`);
      if (r.has_band) {
        assert.ok(r.band_lo <= r.opt_ratio && r.opt_ratio <= r.band_hi,
          `${type} @${load}: optimal ${r.opt_ratio} outside band [${r.band_lo}, ${r.band_hi}]`);
      }
    }
  }
});

test("ADPI table: the above-threshold ADPI never exceeds the maximum ADPI", () => {
  for (const type of TYPES) {
    for (const load of LOADS) {
      const r = sel(type, load);
      if (r.threshold != null) {
        assert.ok(r.threshold <= r.max_adpi, `${type} @${load}: threshold ${r.threshold} exceeds max ${r.max_adpi}`);
      }
    }
  }
});
