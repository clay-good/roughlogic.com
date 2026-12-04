// Two-transmitter intermodulation screen (2f1-f2, etc.): value-pin (calc-stageproduction.js).
//
// computeWirelessIntermod: third-order pair = 2 lo - hi and 2 hi - lo; fifth-order = |3 lo - 2 hi| and
//   3 hi - 2 lo. Only the generic sweeps drove it. Values authored from the two-tone IM products, not the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWirelessIntermod as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("542 and 545 MHz, third channel 539 MHz", () => {
  const r = compute({ f1_mhz: 542.0, f2_mhz: 545.0, test_freq_mhz: 539.0 });
  assert.ok(near(r.spacing_mhz, 3), "3 MHz spacing");
  assert.ok(near(r.third_low_mhz, 2 * 542 - 545), "third-order low 539 MHz");
  assert.ok(near(r.third_high_mhz, 2 * 545 - 542), "third-order high 548 MHz");
  assert.ok(near(r.fifth_low_mhz, Math.abs(3 * 542 - 2 * 545)), "fifth-order low 536 MHz");
  assert.ok(near(r.fifth_high_mhz, 3 * 545 - 2 * 542), "fifth-order high 551 MHz");
  assert.ok(near(r.test_margin_mhz, 0), "539 sits right on the third-order product");
});

test("Guards: equal carriers, an octave apart, out-of-band", () => {
  assert.ok(compute({ f1_mhz: 542, f2_mhz: 542 }).error, "must differ");
  assert.ok(compute({ f1_mhz: 470, f2_mhz: 950 }).error, "an octave apart is not one band");
  assert.ok(compute({ f1_mhz: 0.5, f2_mhz: 0.6 }).error, "enter MHz, not kHz");
});
