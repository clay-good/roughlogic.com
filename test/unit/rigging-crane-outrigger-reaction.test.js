// Crane outrigger reaction over a corner (moment balance, three/four-point): value-pin (calc-rigging.js).
//
// computeCraneOutriggerReaction: net overturning moment M = W*R - Wc*Rc; even share = (W+Wc)/4; the corner
//   outriggers sit sp/sqrt(2) from center. While the far pad stays down, the loaded corner carries
//   even + M/(2 x half_diagonal) and the far corner even - M/(2 x half_diagonal). Once the far pad would go
//   negative it lifts, the crane stands on three, and the loaded corner carries M/half_diagonal. The crane
//   overturns if M >= total x half_diagonal. Only the generic sweeps drove it. The moment balance is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCraneOutriggerReaction } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Four-point: 40 kip load at 20 ft, 40 kip CW at 15 ft, 30 ft spread", () => {
  const r = computeCraneOutriggerReaction({ gross_load_kip: 40, counterweight_kip: 40, load_radius_ft: 20, cw_radius_ft: 15, outrigger_spread_ft: 30 });
  assert.ok(near(r.even_share_kip, (40 + 40) / 4), "even share = total / 4");
  assert.equal(r.even_share_kip, 20);
  assert.ok(near(r.overturning_kipft, 40 * 20 - 40 * 15), "M = W R - Wc Rc");
  assert.equal(r.overturning_kipft, 200);
  const halfDiag = 30 / Math.SQRT2;
  assert.ok(near(r.reaction_max_kip, 20 + 200 / (2 * halfDiag)), "loaded corner = even + M/(2 x half diagonal)");
  assert.ok(near(r.reaction_max_kip, 24.714045207910317));
  assert.ok(near(r.far_reaction_kip, 20 - 200 / (2 * halfDiag)), "far corner = even - M/(2 x half diagonal)");
  assert.equal(r.far_outrigger_lifted, false);
  assert.equal(r.loaded_side, "load");
});

test("Three-point: a big moment lifts the far pad; the loaded corner carries M/half_diagonal", () => {
  const r = computeCraneOutriggerReaction({ gross_load_kip: 60, counterweight_kip: 20, load_radius_ft: 30, cw_radius_ft: 10, outrigger_spread_ft: 30 });
  assert.equal(r.far_outrigger_lifted, true, "the far outrigger has lifted");
  assert.equal(r.far_reaction_kip, 0);
  const halfDiag = 30 / Math.SQRT2;
  assert.ok(near(r.reaction_max_kip, 1600 / halfDiag), "on three points the loaded corner = M / half diagonal");
  assert.ok(near(r.reaction_max_kip, 75.42472332656507));
});

test("A moment that puts the resultant past the corner overturns the crane (error)", () => {
  const r = computeCraneOutriggerReaction({ gross_load_kip: 100, counterweight_kip: 40, load_radius_ft: 30, cw_radius_ft: 15, outrigger_spread_ft: 24 });
  assert.ok(r.error, "overturning is an error, not a reaction");
});

test("Guards: non-positive load, radius, spread", () => {
  assert.ok(computeCraneOutriggerReaction({ gross_load_kip: 0, load_radius_ft: 20, outrigger_spread_ft: 30 }).error, "zero load refused");
  assert.ok(computeCraneOutriggerReaction({ gross_load_kip: 40, load_radius_ft: 0, outrigger_spread_ft: 30 }).error, "zero radius refused");
  assert.ok(computeCraneOutriggerReaction({ gross_load_kip: 40, load_radius_ft: 20, outrigger_spread_ft: 0 }).error, "zero spread refused");
});
