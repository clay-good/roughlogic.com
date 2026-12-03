// OSHA 29 CFR 1926 Subpart P excavation protection triggers: value-pin
// (calc-construction.js).
//
// computeExcavationProtectionTrigger screens the two trench rules at their two
// different depths: egress (651(c)(2)) is required at 4 ft or more with no more
// than 25 ft of lateral travel, and cave-in protection (652(a)(1)) is required
// unless the dig is entirely in stable rock OR it is less than 5 ft deep AND a
// competent person's examination shows no cave-in potential. Only the generic
// bounds sweeps drove it; no test pinned the values. These thresholds are from
// the federal regulation, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeExcavationProtectionTrigger } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("The two triggers sit at different depths: 4 ft egress, 5 ft cave-in", () => {
  // 4.5 ft, examined: egress REQUIRED (>= 4), cave-in NOT required (< 5 and examined).
  const r = computeExcavationProtectionTrigger({ depth_ft: 4.5, trench_length_ft: 120, egress_points: 2, stable_rock: "no", competent_person_exam: "yes" });
  assert.equal(r.egress_required, true, "4.5 ft >= 4 ft -> egress required");
  assert.equal(r.protection_required, false, "4.5 ft < 5 ft and examined -> no cave-in protection");
  assert.equal(r.shallow_exception, true, "the 652(a)(1) second exception applies");
  assert.equal(r.max_lateral_travel_ft, 25, "25 ft lateral travel limit");
});

test("Below 4 ft neither trigger fires (when examined)", () => {
  const r = computeExcavationProtectionTrigger({ depth_ft: 3.5, trench_length_ft: 120, egress_points: 0, stable_rock: "no", competent_person_exam: "yes" });
  assert.equal(r.egress_required, false, "3.5 ft < 4 ft -> no egress requirement");
  assert.equal(r.protection_required, false, "under 5 ft and examined -> no cave-in protection");
});

test("At 5 ft or deeper, cave-in protection is required regardless of examination", () => {
  const r = computeExcavationProtectionTrigger({ depth_ft: 6, trench_length_ft: 100, egress_points: 2, stable_rock: "no", competent_person_exam: "yes" });
  assert.equal(r.egress_required, true, "6 ft -> egress required");
  assert.equal(r.protection_required, true, "6 ft >= 5 ft -> cave-in protection required");
  assert.equal(r.shallow_exception, false, "no shallow exception at 6 ft");
});

test("The shallow exception needs BOTH conditions, not just depth", () => {
  // 4 ft, NOT examined, not rock -> protection still required.
  const r = computeExcavationProtectionTrigger({ depth_ft: 4, trench_length_ft: 100, egress_points: 2, stable_rock: "no", competent_person_exam: "no" });
  assert.equal(r.shallow_but_unexamined, true, "under 5 ft but unexamined");
  assert.equal(r.protection_required, true, "depth alone exempts nothing -> protection required");
});

test("Stable rock removes the cave-in requirement", () => {
  const r = computeExcavationProtectionTrigger({ depth_ft: 10, trench_length_ft: 100, egress_points: 2, stable_rock: "yes", competent_person_exam: "no" });
  assert.equal(r.stable_rock, true);
  assert.equal(r.protection_required, false, "entirely in stable rock -> no protective system on that basis");
});

test("Egress points = ceil(L/50); shortfall and worst-case travel reported", () => {
  // 120 ft: each point serves 25 ft each way = 50 ft, so ceil(120/50) = 3 points.
  const r = computeExcavationProtectionTrigger({ depth_ft: 8, trench_length_ft: 120, egress_points: 2, stable_rock: "no", competent_person_exam: "no" });
  assert.equal(r.egress_points_needed, 3, "ceil(120/50) = 3 egress points");
  assert.equal(r.egress_ok, false, "2 entered < 3 needed -> SHORT");
  assert.ok(near(r.worst_travel_ft, 120 / (2 * 2)), "2 points evenly spaced -> 30 ft worst travel");
  // Supplying the third point satisfies the spacing.
  const ok = computeExcavationProtectionTrigger({ depth_ft: 8, trench_length_ft: 120, egress_points: 3, stable_rock: "no", competent_person_exam: "no" });
  assert.equal(ok.egress_ok, true, "3 points meets the requirement");
});

test("Non-positive depth, negative length, and a non-integer point count are refused", () => {
  assert.ok(computeExcavationProtectionTrigger({ depth_ft: 0 }).error, "zero depth refused");
  assert.ok(computeExcavationProtectionTrigger({ depth_ft: 6, trench_length_ft: -1 }).error, "negative length refused");
  assert.ok(computeExcavationProtectionTrigger({ depth_ft: 6, trench_length_ft: 100, egress_points: 2.5 }).error, "fractional point count refused");
});
