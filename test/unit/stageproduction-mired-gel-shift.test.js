// Color-temperature correction in mireds (Rosco CTB/CTO): value-pin (calc-stageproduction.js).
//
// computeMiredGelShift: mireds = 1e6/K; shift needed = target - source; nearest standard sheet by mired
//   magnitude. Only the generic sweeps drove it. Values authored from the mired scale and Rosco's figures,
//   not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMiredGelShift as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3200 K tungsten to 5600 K daylight", () => {
  const r = compute({ source_k: 3200, target_k: 5600, applied_shift: 0 });
  assert.ok(near(r.source_mired, 1e6 / 3200), "312.5 mireds");
  assert.ok(near(r.target_mired, 1e6 / 5600), "178.6 mireds");
  assert.ok(near(r.shift_needed, 1e6 / 5600 - 1e6 / 3200), "-133.9 mireds (blue)");
  assert.equal(r.nearest_name, "Full CTB", "Full CTB at -131 is nearest");
  assert.ok(near(r.nearest_shift, -131), "Rosco Full CTB = -131 mireds");
});

test("Daylight 5600 K to 3200 K lands on the 3/4 CTO, not the full", () => {
  const r = compute({ source_k: 5600, target_k: 3200, applied_shift: 0 });
  assert.equal(r.nearest_name, "3/4 CTO", "+131, not the +167 full CTO");
});

test("Guards: thousands-of-kelvin input, non-positive source", () => {
  assert.ok(compute({ source_k: 3.2, target_k: 5.6 }).error, "enter kelvin, not thousands");
  assert.ok(compute({ source_k: 0, target_k: 5600 }).error, "source positive");
});
