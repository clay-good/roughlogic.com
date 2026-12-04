// Compass-rule level-loop adjustment: value-pin (calc-survey.js).
//
// computeLevelLoopAdjustment: misclosure = last elev - known close; correction_i = -misclosure *
//   (cumulative distance_i / total distance); adjusted_i = elev_i + correction_i, and the last point
//   closes exactly. Only the generic sweeps drove it. Values authored from the compass rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLevelLoopAdjustment as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.04 ft misclosure over two equal 1000 ft legs distributes -0.02, -0.04", () => {
  const r = compute({ elevs: [100.10, 100.04], dists: [1000, 1000], known_close: 100 });
  assert.ok(near(r.misclosure, 0.04), "100.04 - 100");
  assert.ok(near(r.total_dist, 2000), "sum of legs");
  assert.ok(near(r.corrections[0], -0.02), "-misclosure * 1000/2000");
  assert.ok(near(r.corrections[1], -0.04), "-misclosure * 2000/2000");
  assert.ok(near(r.adjusted[0], 100.08), "100.10 - 0.02");
  assert.ok(near(r.last_adjusted, 100), "last point closes on the known elevation");
});

test("The last point takes the full correction (closes exactly)", () => {
  const r = compute({ elevs: [50, 60, 70.3], dists: [300, 300, 400], known_close: 70 });
  assert.ok(near(r.misclosure, 0.3), "70.3 - 70");
  assert.ok(near(r.corrections[2], -0.3), "last correction = -misclosure");
  assert.ok(near(r.last_adjusted, 70), "closes exactly");
});

test("Guards: mismatched list lengths, non-positive leg", () => {
  assert.ok(compute({ elevs: [1, 2], dists: [100], known_close: 2 }).error, "length mismatch");
  assert.ok(compute({ elevs: [1], dists: [0], known_close: 1 }).error, "zero leg refused");
  assert.ok(compute({ elevs: [1], dists: [100] }).error, "blank known close refused");
});
