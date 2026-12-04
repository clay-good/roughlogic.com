// Wenner 4-pin soil resistivity: value-pin (calc-electricalfield.js).
//
// computeSoilResistivityWenner: rho = 2 pi a R with a in meters (probe spacing ft * 0.3048); ohm-cm =
//   ohm-m * 100. Only the generic sweeps drove it. Values authored from the Wenner equal-spacing array,
//   not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilResistivityWenner as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft spacing, 5 ohm reading -> 95.8 ohm-m (9576 ohm-cm)", () => {
  const am = 10 * 0.3048;
  const r = compute({ probe_spacing_ft: 10, meter_resistance_ohm: 5 });
  assert.ok(near(r.resistivity_ohm_m, 2 * Math.PI * am * 5), "rho = 2 pi a R");
  assert.ok(near(r.resistivity_ohm_cm, 2 * Math.PI * am * 5 * 100), "x100 for ohm-cm");
});

test("Resistivity is linear in both spacing and the meter reading", () => {
  const a = compute({ probe_spacing_ft: 10, meter_resistance_ohm: 5 });
  const b = compute({ probe_spacing_ft: 20, meter_resistance_ohm: 5 });
  assert.ok(near(b.resistivity_ohm_m, 2 * a.resistivity_ohm_m), "double spacing -> double rho");
});

test("Guards: non-positive spacing or reading", () => {
  assert.ok(compute({ probe_spacing_ft: 0, meter_resistance_ohm: 5 }).error, "zero spacing");
  assert.ok(compute({ probe_spacing_ft: 10, meter_resistance_ohm: 0 }).error, "zero reading");
});
