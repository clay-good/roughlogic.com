// Rough-opening size for windows and prehung doors: value-pin (calc-finish.js).
//
// computeRoughOpeningSize: RO = unit size + adder; the default adders are 0.5 in each way for a window and
//   2.0 in wide / 2.5 in tall for a prehung door; header length = RO width + 3 in (two 1.5-in jack studs).
//   Only the generic sweeps drove it. The framing convention is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoughOpeningSize as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36x80 prehung door, default adders -> 38 x 82.5 RO, 41 in header", () => {
  const r = compute({ opening_type: "prehung-door", unit_width_in: 36, unit_height_in: 80, width_adder_in: -1, height_adder_in: -1 });
  assert.ok(near(r.ro_width_in, 36 + 2.0), "door width adder 2.0 in");
  assert.ok(near(r.ro_height_in, 80 + 2.5), "door height adder 2.5 in");
  assert.ok(near(r.header_length_in, r.ro_width_in + 3), "RO width + 3 in for two jack studs");
});

test("36x48 window, default adders -> 36.5 x 48.5 RO", () => {
  const r = compute({ opening_type: "window", unit_width_in: 36, unit_height_in: 48, width_adder_in: -1, height_adder_in: -1 });
  assert.ok(near(r.ro_width_in, 36 + 0.5), "window width adder 0.5 in");
  assert.ok(near(r.ro_height_in, 48 + 0.5), "window height adder 0.5 in");
});

test("Explicit adders override the type default", () => {
  const r = compute({ opening_type: "window", unit_width_in: 36, unit_height_in: 48, width_adder_in: 1, height_adder_in: 1.25 });
  assert.ok(near(r.ro_width_in, 37) && near(r.ro_height_in, 49.25), "entered adders win");
});

test("Guards: non-positive unit size, bad opening type", () => {
  assert.ok(compute({ opening_type: "window", unit_width_in: 0, unit_height_in: 48 }).error, "zero width refused");
  assert.ok(compute({ opening_type: "skylight", unit_width_in: 36, unit_height_in: 48 }).error, "bad type refused");
});
