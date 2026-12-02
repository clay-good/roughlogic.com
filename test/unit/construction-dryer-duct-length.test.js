// IRC M1502.4 clothes-dryer exhaust duct length: value-pin (calc-construction.js).
//
// computeDryerDuctLength sums the developed length = straight run + the equivalent
// length of every fitting (count * per-fitting equivalent), compares it to the max
// allowable length, flags M1502.4.7 labeling above 35 ft of equivalent length, and
// flags a transition duct over the M1502.4.3 8 ft limit (the transition is NOT part
// of the duct length). Only the generic bounds sweeps drove it; no test pinned the
// values. These are the M1502.4 relations and limits, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDryerDuctLength } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { straight_run_ft: 22, elbow_90_count: 3, elbow_45_count: 2, eq_len_90_ft: 5, eq_len_45_ft: 2.5, max_length_ft: 35, transition_duct_ft: 6 };

test("Example: 22 ft run + 20 ft of fittings = 42 ft, over the 35 ft ceiling by 7", () => {
  const r = computeDryerDuctLength(EX);
  assert.ok(near(r.fitting_equivalent_ft, 3 * 5 + 2 * 2.5), "fittings = 3*5 + 2*2.5 = 20 ft");
  assert.ok(near(r.developed_length_ft, 22 + 20), "developed = run + fittings = 42 ft");
  assert.equal(r.within, false, "42 > 35 -> over");
  assert.ok(near(r.over_by_ft, 42 - 35), "over by 7 ft");
  assert.ok(near(r.remaining_straight_ft, 0), "no remaining straight run when over");
  assert.ok(Math.abs(r.fitting_share_pct - 47.6) < 0.1, `fittings ~47.6% of the total, got ${r.fitting_share_pct}`);
  assert.equal(r.label_required, true, "42 > 35 -> M1502.4.7 label required");
  assert.equal(r.transition_over, false, "6 ft transition is within the 8 ft limit");
});

test("A short run within the ceiling leaves remaining straight run", () => {
  const r = computeDryerDuctLength({ straight_run_ft: 10, elbow_90_count: 1, elbow_45_count: 0, eq_len_90_ft: 5, eq_len_45_ft: 2.5, max_length_ft: 35, transition_duct_ft: 0 });
  assert.ok(near(r.fitting_equivalent_ft, 5), "one 90 at 5 ft");
  assert.ok(near(r.developed_length_ft, 15), "10 + 5 = 15 ft");
  assert.equal(r.within, true, "15 <= 35");
  assert.ok(near(r.remaining_straight_ft, 20), "35 - 15 = 20 ft of straight run left");
  assert.ok(near(r.over_by_ft, 0), "not over");
});

test("The developed length is the straight run plus each fitting's equivalent", () => {
  const r = computeDryerDuctLength({ straight_run_ft: 8, elbow_90_count: 2, elbow_45_count: 3, eq_len_90_ft: 6, eq_len_45_ft: 3, max_length_ft: 35, transition_duct_ft: 0 });
  assert.ok(near(r.fitting_equivalent_ft, 2 * 6 + 3 * 3), "2*6 + 3*3 = 21 ft");
  assert.ok(near(r.developed_length_ft, 8 + 21), "29 ft developed");
});

test("The 35 ft labeling threshold is strict", () => {
  // developed exactly 35 -> no label; 36 -> label
  const at35 = computeDryerDuctLength({ straight_run_ft: 30, elbow_90_count: 1, elbow_45_count: 0, eq_len_90_ft: 5, eq_len_45_ft: 0, max_length_ft: 50, transition_duct_ft: 0 });
  assert.ok(near(at35.developed_length_ft, 35), "exactly 35 ft developed");
  assert.equal(at35.label_required, false, "35 ft does not require a label");
  const at36 = computeDryerDuctLength({ straight_run_ft: 31, elbow_90_count: 1, elbow_45_count: 0, eq_len_90_ft: 5, eq_len_45_ft: 0, max_length_ft: 50, transition_duct_ft: 0 });
  assert.equal(at36.label_required, true, "36 ft requires the M1502.4.7 label");
});

test("The transition duct is flagged over 8 ft and the elbow-with-zero-equivalent warning fires", () => {
  assert.equal(computeDryerDuctLength({ ...EX, transition_duct_ft: 8 }).transition_over, false, "8 ft transition is allowed");
  assert.equal(computeDryerDuctLength({ ...EX, transition_duct_ft: 9 }).transition_over, true, "9 ft transition exceeds the 8 ft limit");
  // elbows entered but their equivalent left at 0 -> optimistic total flagged
  const opt = computeDryerDuctLength({ straight_run_ft: 20, elbow_90_count: 2, elbow_45_count: 0, eq_len_90_ft: 0, eq_len_45_ft: 0, max_length_ft: 35, transition_duct_ft: 0 });
  assert.equal(opt.equivalents_entered, false, "an elbow with a zero equivalent is flagged as not entered");
  assert.equal(opt.has_elbows, true, "elbows are present");
});

test("Non-positive run, fractional counts, and a non-positive ceiling are refused", () => {
  assert.ok(computeDryerDuctLength({ ...EX, straight_run_ft: 0 }).error, "zero run refused");
  assert.ok(computeDryerDuctLength({ ...EX, elbow_90_count: 2.5 }).error, "fractional 90 count refused");
  assert.ok(computeDryerDuctLength({ ...EX, elbow_45_count: -1 }).error, "negative 45 count refused");
  assert.ok(computeDryerDuctLength({ ...EX, max_length_ft: 0 }).error, "zero ceiling refused");
});
