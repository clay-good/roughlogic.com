// Static rollover threshold (static stability factor): value-pin (calc-trucking.js).
//
// computeStaticRolloverThreshold: SRT = half-track / CG-height, the lateral g that lifts the inside wheels;
//   on a steady curve rollover impends at v^2/R = SRT x g, so v = sqrt(SRT x 32.174 x R) ft/s x (15/22) mph.
//   Only the generic sweeps drove it. The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStaticRolloverThreshold as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("72 in track, 80 in CG, 500 ft curve -> SRT 0.45 g, ~58.0 mph rollover speed", () => {
  const r = compute({ track_width_in: 72, cg_height_in: 80, curve_radius_ft: 500 });
  assert.ok(near(r.srt_g, (72 / 2) / 80), "half-track / CG = 0.45 g");
  assert.ok(near(r.rollover_speed_mph, Math.sqrt(0.45 * 32.174 * 500) * (15 / 22)), "sqrt(SRT g R), ft/s to mph");
  assert.ok(near(r.rollover_speed_mph, 58.01, 0.01), "~58 mph on a 500 ft radius");
});

test("A higher CG lowers the SRT (a tanker is less stable than a low flatbed)", () => {
  const low = compute({ track_width_in: 72, cg_height_in: 60 }).srt_g;
  const high = compute({ track_width_in: 72, cg_height_in: 100 }).srt_g;
  assert.ok(high < low, "taller CG -> lower rollover threshold");
});

test("Without a curve radius the rollover speed is not computed", () => {
  const r = compute({ track_width_in: 72, cg_height_in: 80 });
  assert.equal(r.rollover_speed_mph, null, "SRT alone, no speed");
  assert.ok(near(r.srt_g, 0.45));
});

test("Guards: non-positive track/CG, negative radius", () => {
  assert.ok(compute({ track_width_in: 0, cg_height_in: 80 }).error, "zero track refused");
  assert.ok(compute({ track_width_in: 72, cg_height_in: 0 }).error, "zero CG refused");
  assert.ok(compute({ track_width_in: 72, cg_height_in: 80, curve_radius_ft: -1 }).error, "negative radius refused");
});
