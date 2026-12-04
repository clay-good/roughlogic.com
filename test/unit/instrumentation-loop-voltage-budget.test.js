// 2-wire loop voltage budget: value-pin (calc-instrumentation.js).
//
// computeLoopVoltageBudget: at the 20 mA worst case, max total loop resistance = (supply - min)/0.020;
//   voltage left at the transmitter = supply - 0.020 x total series R; margin = that - min. Authored
//   from the DC loop Ohm's-law budget, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLoopVoltageBudget as compute } from "../../calc-instrumentation.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 V, 250 ohm sense + 50 ohm wire, 10.5 V min: 18 V left, OK", () => {
  const r = compute({ supply_v: 24, transmitter_min_v: 10.5, load_resistance_ohms: 250, wire_resistance_ohms: 50 });
  assert.ok(near(r.max_loop_resistance_ohms, (24 - 10.5) / 0.020), "675 ohm cap");
  assert.ok(near(r.voltage_at_transmitter_v, 24 - 0.020 * 300), "24 - 6 = 18 V");
  assert.ok(near(r.margin_v, 18 - 10.5), "7.5 V margin");
  assert.ok(near(r.headroom_ohms, 675 - 300), "375 ohm headroom");
  assert.equal(r.within_spec, true);
});

test("A 600 ohm wire run (850 ohm total) starves the transmitter at 7 V", () => {
  const r = compute({ supply_v: 24, transmitter_min_v: 10.5, load_resistance_ohms: 250, wire_resistance_ohms: 600 });
  assert.ok(near(r.voltage_at_transmitter_v, 24 - 0.020 * 850), "24 - 17 = 7 V");
  assert.ok(near(r.margin_v, 7 - 10.5), "-3.5 V");
  assert.equal(r.within_spec, false);
});

test("Guards: supply not above the minimum, negative wire resistance", () => {
  assert.ok(compute({ supply_v: 10, transmitter_min_v: 10.5 }).error, "supply > min");
  assert.ok(compute({ supply_v: 24, transmitter_min_v: 10.5, wire_resistance_ohms: -1 }).error, "wire R >= 0");
});
