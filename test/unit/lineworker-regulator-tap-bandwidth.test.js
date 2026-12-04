// Step voltage regulator tap and bandwidth: value-pin (calc-lineworker.js).
//
// computeRegulatorTapBandwidth: ANSI C57.15 32-step ranging -- volts per step = 0.00625 x base,
//   +/-10% full range; output = base x (1 + 0.00625 x tap); line drop compensation drop =
//   (I / CT rating) x (R cos phi + X sin phi), R/X in volts at rated CT secondary current. Only the
//   generic sweeps drove it. Values authored from the ranging relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRegulatorTapBandwidth as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 V base, 2.0 V bandwidth, tap +6, 200 A at 0.9 pf, R3/X6 on a 200 A CT", () => {
  const r = compute({ base_voltage_v: 120, bandwidth_v: 2.0, tap_position: 6, load_current_a: 200, power_factor: 0.9, ldc_r_volts: 3, ldc_x_volts: 6, ct_rating_a: 200 });
  assert.ok(near(r.volts_per_step, 0.00625 * 120), "0.75 V per step");
  assert.ok(near(r.full_range_v, 16 * 0.75), "12 V either way = 10%");
  assert.ok(near(r.bandwidth_steps, 2.0 / 0.75), "2.67 steps");
  assert.ok(near(r.output_voltage_v, 120 * (1 + 0.00625 * 6)), "124.5 V at tap 6");
  assert.equal(r.hunting_risk, false, "above the one-step limit");
});

test("Line drop compensation scales with the CT current ratio and power factor", () => {
  const r = compute({ base_voltage_v: 120, bandwidth_v: 2.0, tap_position: 6, load_current_a: 200, power_factor: 0.9, ldc_r_volts: 3, ldc_x_volts: 6, ct_rating_a: 200 });
  const sinphi = Math.sqrt(1 - 0.9 * 0.9);
  assert.ok(near(r.simulated_drop_v, (200 / 200) * (3 * 0.9 + 6 * sinphi)), "5.32 V simulated drop");
});

test("Guards: non-positive bandwidth, tap beyond +/-16", () => {
  assert.ok(compute({ base_voltage_v: 120, bandwidth_v: 0, tap_position: 6 }).error, "bandwidth positive");
  assert.ok(compute({ base_voltage_v: 120, bandwidth_v: 2.0, tap_position: 20 }).error, "tap within 32 steps");
});
