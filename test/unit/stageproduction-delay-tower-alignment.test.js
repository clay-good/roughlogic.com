// Delay-tower alignment (geometric delay + Haas offset, temp-scaled c): value-pin (calc-stageproduction.js).
//
// computeDelayTowerAlignment: c = 49.03 sqrt(T+459.67) ft/s; geometric = dist/c x1000; set = geo + Haas.
//   Only the generic sweeps drove it. Values authored from the propagation + precedence relation, not the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDelayTowerAlignment as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const c = (f) => 49.03 * Math.sqrt(f + 459.67);

test("180 ft downfield, 70 F, 15 ms Haas, compared at 90 F", () => {
  const r = compute({ distance_ft: 180, temp_f: 70, haas_offset_ms: 15, compare_temp_f: 90 });
  assert.ok(near(r.speed_ft_s, c(70)), "c ~1128 ft/s at 70 F");
  assert.ok(near(r.geometric_ms, 180 / c(70) * 1000), "geometric 159.5 ms");
  assert.ok(near(r.set_delay_ms, 180 / c(70) * 1000 + 15), "set = geometric + Haas 174.5 ms");
  assert.ok(near(r.drift_ms, 180 / c(90) * 1000 - 180 / c(70) * 1000), "drift -2.93 ms at 90 F");
});

test("Guards: non-positive distance, blank temperature", () => {
  assert.ok(compute({ distance_ft: 0, temp_f: 70 }).error, "distance must be positive");
  assert.ok(compute({ distance_ft: 180, temp_f: "" }).error, "temperature required");
});
