// Fluoride feed dose: value-pin (calc-water.js).
//
// computeFluorideFeedDose: net dose = target - raw background fluoride; the pure fluoride = net x
//   flow(MGD) x 8.34; the product feed = pure / (available-fluoride-ion fraction x purity). AFI is
//   0.792 for fluorosilicic acid. Only the generic sweeps drove it. The subtraction of the background,
//   the pounds formula, and the AFI/purity division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFluorideFeedDose } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.7 target, 0.1 raw, 2 MGD, FSA AFI 0.792 at 25% -> ~50.55 lb/day, 10.0 lb F ion", () => {
  const r = computeFluorideFeedDose({ target_dose_mg_l: 0.7, raw_fluoride_mg_l: 0.1, flow_mgd: 2, afi_fraction: 0.792, purity_fraction: 0.25 });
  assert.ok(near(r.pure_fluoride_lb_day, 0.6 * 2 * 8.34), "net 0.6 x 2 x 8.34 = 10.008");
  assert.ok(near(r.feed_lb_day, (0.6 * 2 * 8.34) / (0.792 * 0.25)), "pure / (AFI x purity)");
});

test("Background fluoride is subtracted before dosing", () => {
  const none = computeFluorideFeedDose({ target_dose_mg_l: 0.7, raw_fluoride_mg_l: 0, flow_mgd: 2, afi_fraction: 0.792, purity_fraction: 0.25 });
  assert.ok(near(none.pure_fluoride_lb_day, 0.7 * 2 * 8.34), "full 0.7 when raw is 0");
});

test("Guards: target below raw background, out-of-range AFI/purity, non-positive flow", () => {
  assert.ok(computeFluorideFeedDose({ target_dose_mg_l: 0.1, raw_fluoride_mg_l: 0.5, flow_mgd: 2 }).error, "target below raw refused");
  assert.ok(computeFluorideFeedDose({ target_dose_mg_l: 0.7, raw_fluoride_mg_l: 0.1, flow_mgd: 2, afi_fraction: 1.5 }).error, "AFI over 1 refused");
  assert.ok(computeFluorideFeedDose({ target_dose_mg_l: 0.7, raw_fluoride_mg_l: 0.1, flow_mgd: 0 }).error, "zero flow refused");
});
