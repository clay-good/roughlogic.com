// Check-dam spacing in a channel (NRCS toe-to-crest rule): value-pin (calc-earthwork.js).
//
// computeCheckDamSpacing: the toe of each upper dam sits at the crest of the next one down, so the
//   spacing = dam height / channel slope (as a fraction): spacing = H / (slope%/100). The number of
//   dams = ceil(reach / spacing). Only the generic sweeps drove it. The spacing rule is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCheckDamSpacing } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 ft dam, 4% channel, 400 ft reach -> 50 ft spacing, 8 dams", () => {
  const r = computeCheckDamSpacing({ dam_height_ft: 2, channel_slope_pct: 4, reach_length_ft: 400 });
  assert.ok(near(r.spacing_ft, 2 / (4 / 100)), "spacing = H / (slope fraction)");
  assert.equal(r.spacing_ft, 50);
  assert.equal(r.dams, 8, "ceil(400 / 50)");
});

test("A steeper channel packs the dams closer; a partial reach rounds up", () => {
  const steep = computeCheckDamSpacing({ dam_height_ft: 2, channel_slope_pct: 8, reach_length_ft: 400 });
  assert.equal(steep.spacing_ft, 25, "double the slope, half the spacing");
  assert.equal(steep.dams, 16);
  const partial = computeCheckDamSpacing({ dam_height_ft: 2, channel_slope_pct: 4, reach_length_ft: 410 });
  assert.equal(partial.dams, 9, "410 / 50 = 8.2 rounds up to 9");
});

test("Guards: non-positive height/slope/reach, and the NRCS 3 ft height cap", () => {
  assert.ok(computeCheckDamSpacing({ dam_height_ft: 0, channel_slope_pct: 4, reach_length_ft: 400 }).error, "zero height refused");
  assert.ok(computeCheckDamSpacing({ dam_height_ft: 2, channel_slope_pct: 0, reach_length_ft: 400 }).error, "zero slope refused");
  assert.ok(computeCheckDamSpacing({ dam_height_ft: 2, channel_slope_pct: 4, reach_length_ft: 0 }).error, "zero reach refused");
  assert.ok(computeCheckDamSpacing({ dam_height_ft: 4, channel_slope_pct: 4, reach_length_ft: 400 }).error, "over 3 ft refused (NRCS)");
});
