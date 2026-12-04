// Air-receiver pump-up and draw-down time: value-pin (calc-millwright.js).
//
// computeReceiverPumpUpTime: ideal gas in shop units with ATM = 14.7 -- pump-up = V(p2-p1)/(14.7*scfm),
//   draw-down = V*band/(14.7*demand), receiver required = cover*14.7*demand/band. Only the generic sweeps
//   drove it. Values authored from the ideal-gas storage relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReceiverPumpUpTime as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ATM = 14.7;

test("120 cu ft receiver, fill 0->175 at 42 scfm, 35 psi band, 30 scfm net demand, 2 min cover", () => {
  const r = compute({ receiver_volume_ft3: 120, fill_start_psig: 0, fill_end_psig: 175, compressor_scfm: 42, cut_out_psig: 175, cut_in_psig: 140, net_demand_scfm: 30, required_cover_minutes: 2 });
  assert.ok(near(r.pump_up_minutes, 120 * 175 / (ATM * 42)), "pump-up 34.0 min");
  assert.ok(near(r.band_psi, 35), "band = cut-out - cut-in");
  assert.ok(near(r.usable_free_air_ft3, 120 * 35 / ATM), "285.7 cu ft of free air");
  assert.ok(near(r.draw_down_minutes, 120 * 35 / (ATM * 30)), "9.52 min of cover");
  assert.ok(near(r.receiver_required_ft3, 2 * ATM * 30 / 35), "25.2 cu ft would cover 2 min");
});

test("Widening the band doubles the usable storage from the same tank", () => {
  const narrow = compute({ receiver_volume_ft3: 120, cut_out_psig: 160, cut_in_psig: 140, net_demand_scfm: 30 });
  const wide = compute({ receiver_volume_ft3: 120, cut_out_psig: 180, cut_in_psig: 140, net_demand_scfm: 30 });
  assert.ok(near(wide.usable_free_air_ft3, 2 * narrow.usable_free_air_ft3), "40 psi band = twice the 20 psi band");
});

test("Guards: cut-in at or above cut-out, neither fill nor draw-down", () => {
  assert.ok(compute({ receiver_volume_ft3: 120, cut_out_psig: 140, cut_in_psig: 175, net_demand_scfm: 30 }).error, "cut-in below cut-out");
  assert.ok(compute({ receiver_volume_ft3: 120 }).error, "nothing to compute");
});
