// Searcher-hours for a grid segment: value-pin (calc-rescue.js).
//
// computeSearcherHours: total track = 43,560 ft2/acre x area / track spacing; track-line miles
//   = track/5,280; searcher-hours = track / (speed x 5,280); team clock = searcher-hours /
//   searchers. Authored from the grid-walking geometry, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSearcherHours as compute } from "../../calc-rescue.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 acres, 100 ft spacing, 1 mph, 4 searchers", () => {
  const r = compute({ area_acres: 40, track_spacing_ft: 100, speed_mph: 1, searchers: 4 });
  const track = 43560 * 40 / 100;
  assert.ok(near(r.track_line_mi, track / 5280), "17,424 ft = 3.3 mi of track line");
  assert.ok(near(r.searcher_hours, track / (1 * 5280)), "3.3 searcher-hours at 1 mph");
  assert.ok(near(r.team_clock_hr, (track / 5280) / 4), "3.3/4 = 0.825 clock hours");
});

test("tighter spacing is more track and more hours", () => {
  const wide = compute({ area_acres: 40, track_spacing_ft: 100, speed_mph: 1, searchers: 4 });
  const tight = compute({ area_acres: 40, track_spacing_ft: 50, speed_mph: 1, searchers: 4 });
  assert.ok(tight.searcher_hours > wide.searcher_hours, "half the spacing doubles the track");
});
