// Capacitor discharge time (NEC 460.6 / 460.28): value-pin (calc-electricalanalysis.js).
//
// computeCapacitorDischargeTime sizes the bleed path for a capacitor bank:
// V(t) = V0*e^(-t/RC), so t = R*C*ln(V0/Vsafe) and the largest compliant
// resistor is R_max = t_limit/(C*ln(V0/Vsafe)); the continuous burn is V0^2/R.
// The code time limit is 60 s at 1,000 V nominal or less (460.6) and 300 s
// above (460.28). Only the generic bounds sweeps drove it; no test pinned the
// values. They are the RC relations and the NEC limits, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCapacitorDischargeTime } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Solve for R_max: t = limit exactly, and R_max = t_limit/(C*ln(V0/Vsafe))", () => {
  const r = computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 50, time_limit_s: 0, resistor_ohm: 0 });
  const C = 100e-6, ln = Math.log(600 / 50);
  assert.ok(near(r.ln_ratio, ln), "ln(V0/Vsafe) = ln(12)");
  assert.equal(r.limit_s, 60, "600 V bank -> 60 s (NEC 460.6)");
  assert.ok(near(r.r_max_ohm, 60 / (C * ln)), "R_max = t/(C ln)");
  assert.ok(near(r.r_used_ohm, r.r_max_ohm), "R=0 uses R_max");
  assert.ok(near(r.t_discharge_s, 60), "at R_max the discharge just meets the limit");
  assert.equal(r.meets_code, true);
  // R_max ~ 241 kohm for this bank.
  assert.ok(Math.abs(r.r_max_ohm - 241459) < 5, `~241 kohm, got ${r.r_max_ohm}`);
});

test("Supplied resistor: t = R*C*ln(V0/Vsafe), continuous burn = V0^2/R", () => {
  const r = computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 50, resistor_ohm: 100000 });
  const C = 100e-6, ln = Math.log(600 / 50);
  assert.ok(near(r.t_discharge_s, 100000 * C * ln), "t = R C ln");
  assert.ok(near(r.p_continuous_w, 600 * 600 / 100000), "P = V0^2/R");
  // 100 kohm is below R_max, so it discharges inside 60 s.
  assert.equal(r.meets_code, true, "faster than the limit");
});

test("A resistor larger than R_max overruns the limit and fails the code check", () => {
  const solved = computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 50, resistor_ohm: 0 });
  const tooBig = computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 50, resistor_ohm: solved.r_max_ohm * 2 });
  assert.ok(near(tooBig.t_discharge_s, 2 * solved.t_discharge_s), "double R -> double time");
  assert.equal(tooBig.meets_code, false, "over the 60 s limit");
});

test("The 1,000 V threshold picks 60 vs 300 s, keyed on the nominal rating not V0", () => {
  // A dc bank above 1,000 V gets the 5-minute allowance.
  assert.equal(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 1100, safe_voltage: 50, resistor_ohm: 0 }).limit_s, 300, "1,100 V -> 300 s");
  // At the boundary, 1,000 V is still 1 minute.
  assert.equal(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 1000, safe_voltage: 50, resistor_ohm: 0 }).limit_s, 60, "1,000 V -> 60 s");
  // A 1,061 V peak dc bus whose nominal (rms) rating is 750 V keys on the rating: 60 s, not 300.
  assert.equal(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 1061, safe_voltage: 50, rated_voltage_v: 750, resistor_ohm: 0 }).limit_s, 60, "rated 750 V -> 60 s");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeCapacitorDischargeTime({ capacitance_uf: 0, initial_voltage: 600, safe_voltage: 50 }).error, "C <= 0");
  assert.ok(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 0, safe_voltage: 50 }).error, "V0 <= 0");
  assert.ok(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 600 }).error, "Vsafe not below V0");
  assert.ok(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 0 }).error, "Vsafe <= 0");
  assert.ok(computeCapacitorDischargeTime({ capacitance_uf: 100, initial_voltage: 600, safe_voltage: 50, resistor_ohm: -1 }).error, "negative R");
});
