// Smallest conductor for a voltage-drop target: value-pin (calc-electrical.js).
//
// computeMinConductorForVd: allowed drop = target% / 100 x source V; then the smallest standard size
//   whose K-model drop stays at or below it (copper K 12.9, aluminum 21.2 ohm-cmil/ft). Authored from
//   the drop model and NEC Ch.9 conductor areas, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMinConductorForVd as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 A, 150 ft, 120 V, 3% single-phase: #6 Cu / #4 Al", () => {
  const r = compute({ phase: "single", material: "copper", current_A: 20, length_ft: 150, source_voltage_V: 120, target_percent: 3 });
  assert.ok(near(r.allowed_drop_V, 3.6), "3% of 120 = 3.6 V");
  assert.equal(r.min_awg_copper, "6", "#6 Cu is the smallest at or under 3.6 V");
  assert.equal(r.min_awg_aluminum, "4", "aluminum needs one size larger");
  assert.ok(r.resulting_percent <= 3 + 1e-9, "the chosen copper size stays within 3%");
});

test("Guards: nonpositive current, target over 100%", () => {
  assert.ok(compute({ current_A: 0, length_ft: 150, source_voltage_V: 120, target_percent: 3 }).error, "current > 0");
  assert.ok(compute({ current_A: 20, length_ft: 150, source_voltage_V: 120, target_percent: 150 }).error, "target <= 100%");
});
