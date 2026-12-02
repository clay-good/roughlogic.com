// Distribution capacitor-bank voltage rise: value-pin (calc-lineworker.js).
//
// computeCapacitorBankVoltageRise is the distribution relation
// percent_rise = bank_kVAR * X / (10 * kV^2), the leading current
// kVAR/(sqrt(3)*kV), and the ANSI C84.1 Range A light-load check; the binding
// case is light load, and the largest bank that still fits is recovered by
// working the relation backward. Only the generic bounds sweeps drove it; no
// test pinned the values. They are the voltage-rise relation, not read from the
// code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCapacitorBankVoltageRise } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { bank_kvar: 600, line_voltage_kv: 12.47, reactance_to_source_ohm: 2.4, peak_load_voltage_v: 118, light_load_voltage_v: 124, upper_limit_v: 126 };

test("Percent rise = kVAR * X / (10 * kV^2), and the 120 V-base rise is rise% * 1.2", () => {
  const r = computeCapacitorBankVoltageRise(base);
  assert.ok(near(r.rise_pct, 600 * 2.4 / (10 * 12.47 * 12.47)), "rise% formula");
  assert.ok(Math.abs(r.rise_pct - 0.9261) < 0.001, `~0.926%, got ${r.rise_pct}`);
  assert.ok(near(r.rise_volts_120_base, r.rise_pct * 120 / 100), "V = rise% * 1.2");
});

test("Leading current = kVAR / (sqrt(3) * kV)", () => {
  const r = computeCapacitorBankVoltageRise(base);
  assert.ok(near(r.leading_current_a, 600 / (Math.sqrt(3) * 12.47)), "I = kVAR/(sqrt(3) kV)");
  assert.ok(Math.abs(r.leading_current_a - 27.78) < 0.01, `~27.8 A, got ${r.leading_current_a}`);
});

test("Each pre-switching voltage gets the same rise; the light-load margin is upper - result", () => {
  const r = computeCapacitorBankVoltageRise(base);
  assert.ok(near(r.peak_load_result_v, 118 + r.rise_volts_120_base), "peak + rise");
  assert.ok(near(r.light_load_result_v, 124 + r.rise_volts_120_base), "light + rise");
  assert.ok(near(r.light_load_margin_v, 126 - r.light_load_result_v), "margin = upper - light result");
  assert.equal(r.within_limit_light, true, "125.1 V < 126 V");
});

test("The largest compliant bank drives the light-load result exactly to the limit", () => {
  const r = computeCapacitorBankVoltageRise(base);
  // headroom = upper - light pre-switching = 2 V; back out the bank kVAR.
  assert.ok(near(r.max_bank_kvar, (126 - 124) / 120 * 100 * 10 * 12.47 * 12.47 / 2.4), "max bank formula");
  // Self-consistency: that bank lands light-load result on the limit.
  const atMax = computeCapacitorBankVoltageRise({ ...base, bank_kvar: r.max_bank_kvar });
  assert.ok(Math.abs(atMax.light_load_result_v - 126) < 1e-6, `light result -> 126, got ${atMax.light_load_result_v}`);
});

test("An oversized bank goes over the limit at light load", () => {
  const big = computeCapacitorBankVoltageRise({ ...base, bank_kvar: 2000 });
  assert.equal(big.within_limit_light, false, "over at light load");
  assert.ok(big.light_load_result_v > 126, "result above the limit");
  assert.match(big.verdict, /OVER/);
});

test("Invalid inputs are refused", () => {
  assert.ok(computeCapacitorBankVoltageRise({ ...base, line_voltage_kv: 0 }).error, "kV <= 0");
  assert.ok(computeCapacitorBankVoltageRise({ ...base, reactance_to_source_ohm: 0 }).error, "X <= 0");
  assert.ok(computeCapacitorBankVoltageRise({ ...base, bank_kvar: -1 }).error, "kVAR < 0");
  assert.ok(computeCapacitorBankVoltageRise({ ...base, light_load_voltage_v: 0 }).error, "light voltage <= 0");
});
