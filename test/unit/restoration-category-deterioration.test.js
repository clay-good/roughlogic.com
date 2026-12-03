// Water-category deterioration over time (IICRC S500): value-pin (calc-restoration.js).
//
// computeCategoryDeterioration: contact with a contaminant escalates to Category 3 regardless of
//   the clock; otherwise clean (Cat 1) water reclassifies to Cat 2 once elapsed >= threshold,
//   where the threshold is 48 h, or 24 h in a warm environment.
// Only the generic sweeps drove it. The 48 h / 24 h amplification thresholds are authored here
// from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCategoryDeterioration } from "../../calc-restoration.js";

test("Cat 1, 72 h warm -> reclassifies to Category 2 (past the 24 h warm threshold)", () => {
  const r = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 72, warm_environment: 1, contacted_contaminant: 0 });
  assert.match(r.origin_category, /Category 1/);
  assert.match(r.likely_category, /Category 2/);
});

test("Cat 1, 36 h, not warm -> stays Category 1 (under the 48 h threshold)", () => {
  const r = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 36, warm_environment: 0 });
  assert.match(r.likely_category, /Category 1/, "36 h cold is inside the amplification window");
});

test("The warm threshold is 24 h, the normal threshold 48 h", () => {
  const coldUnder = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 47, warm_environment: 0 });
  const coldOver = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 48, warm_environment: 0 });
  assert.match(coldUnder.likely_category, /Category 1/, "47 h cold still Cat 1");
  assert.match(coldOver.likely_category, /Category 2/, "48 h cold reclassifies");
  const warmUnder = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 23, warm_environment: 1 });
  const warmOver = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 24, warm_environment: 1 });
  assert.match(warmUnder.likely_category, /Category 1/, "23 h warm still Cat 1");
  assert.match(warmOver.likely_category, /Category 2/, "24 h warm reclassifies");
});

test("Contaminant contact escalates straight to Category 3, clock aside", () => {
  const r = computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: 1, contacted_contaminant: 1 });
  assert.match(r.likely_category, /Category 3/, "contamination overrides the clock");
});

test("Guards: an unknown origin category and a negative elapsed time", () => {
  assert.ok(computeCategoryDeterioration({ origin_category: "bogus", elapsed_hours: 10 }).error, "unknown category refused");
  assert.ok(computeCategoryDeterioration({ origin_category: "cat1", elapsed_hours: -5 }).error, "negative time refused");
});
