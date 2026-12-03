// Drip zone flow and valve utilization: value-pin (calc-agriculture.js).
//
// computeDripZoneFlow: inline mode counts emitters = floor(length ft x 12 / spacing in); point-source
//   mode takes the count directly. zone gph = emitters x rated gph; zone gpm = gph / 60; utilization =
//   zone gpm / valve gpm x 100. Only the generic sweeps drove it. The flow budget is authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDripZoneFlow as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Inline: 300 ft at 18 in spacing, 0.9 gph emitters, 12 gpm valve -> 200 emitters, 3 gpm, 25%", () => {
  const r = compute({ mode: "inline", tubing_ft: 300, spacing_in: 18, emitter_gph: 0.9, valve_gpm: 12 });
  assert.equal(r.emitters, Math.floor(300 * 12 / 18), "floor(length x 12 / spacing) = 200");
  assert.ok(near(r.zone_gph, 200 * 0.9), "180 gph");
  assert.ok(near(r.zone_gpm, 180 / 60), "3.0 gpm");
  assert.ok(near(r.utilization, 3 / 12 * 100), "25% of the valve limit");
  assert.equal(r.over_limit, false, "within limit");
});

test("Point-source takes the count directly; over the valve limit flags", () => {
  const r = compute({ mode: "point", emitter_count: 50, emitter_gph: 1.0, valve_gpm: 12 });
  assert.equal(r.emitters, 50, "count used as-is");
  assert.ok(near(r.zone_gph, 50), "50 gph");
  assert.ok(near(r.zone_gpm, 50 / 60), "0.833 gpm");
  const over = compute({ mode: "point", emitter_count: 1000, emitter_gph: 1.0, valve_gpm: 12 });
  assert.ok(near(over.zone_gpm, 1000 / 60), "16.67 gpm");
  assert.equal(over.over_limit, true, "16.67 > 12 gpm valve limit");
});

test("Guards: bad mode, non-integer point count, non-positive emitter flow / valve / spacing", () => {
  assert.ok(compute({ mode: "soaker", emitter_gph: 0.9, valve_gpm: 12 }).error, "bad mode refused");
  assert.ok(compute({ mode: "point", emitter_count: 2.5, emitter_gph: 1, valve_gpm: 12 }).error, "fractional count refused");
  assert.ok(compute({ mode: "inline", tubing_ft: 300, spacing_in: 18, emitter_gph: 0, valve_gpm: 12 }).error, "zero emitter flow refused");
  assert.ok(compute({ mode: "inline", tubing_ft: 300, spacing_in: 0, emitter_gph: 0.9, valve_gpm: 12 }).error, "zero spacing refused");
});
