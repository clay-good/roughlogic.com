import { test } from "node:test";
import assert from "node:assert/strict";
import { computeThinsetCoverage } from "../../calc-finish.js";

// The page states a blank bag weight is a 50-lb bag; the door sends null.
test("thinset: a blank bag weight is the 50-lb bag the page states", () => {
  const r = computeThinsetCoverage({ area_sqft: 200, trowel: "half", bag_weight_lb: null });
  assert.equal(r.cov_per_bag, 45);
  assert.equal(r.bags, Math.ceil(220 / 45));
  assert.match(computeThinsetCoverage({ area_sqft: 200, bag_weight_lb: 0 }).error, /Bag weight/);
});
