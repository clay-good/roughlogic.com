// OSHA 29 CFR 1926.451(g)(4) scaffold guardrail check: value-pin
// (calc-construction.js).
//
// computeScaffoldGuardrailCheck screens the guardrail dimensions and capacities:
// the top edge sits 38-45 in above the platform; the midrail is "approximately
// midway" (target = top/2); the toeboard is at least 3.5 in; and the capacities
// are paired -- a non-suspension scaffold needs 200 lbf top / 150 lbf mid, a
// single/two-point suspension scaffold 100 lbf top / 75 lbf mid
// (1926.451(g)(4)(xv)). Only the generic bounds sweeps drove it; no test pinned
// the values. These figures are from the federal regulation, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeScaffoldGuardrailCheck } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Top rail is in range only between 38 and 45 in", () => {
  const ok = computeScaffoldGuardrailCheck({ top_rail_height_in: 40 });
  assert.equal(ok.top_ok, true, "40 in is in range");
  const low = computeScaffoldGuardrailCheck({ top_rail_height_in: 35 });
  assert.equal(low.top_ok, false, "35 in is below 38 in");
  assert.equal(low.top_low, true);
  const just = computeScaffoldGuardrailCheck({ top_rail_height_in: 37 });
  assert.equal(just.top_ok, false, "37 in is still below the 38 in minimum");
  const high = computeScaffoldGuardrailCheck({ top_rail_height_in: 47 });
  assert.equal(high.top_ok, false, "47 in is above 45 in");
  // Exact endpoints pass.
  assert.equal(computeScaffoldGuardrailCheck({ top_rail_height_in: 38 }).top_ok, true, "38 in on the line");
  assert.equal(computeScaffoldGuardrailCheck({ top_rail_height_in: 45 }).top_ok, true, "45 in on the line");
});

test("Midrail target is top/2 and moves with the top rail", () => {
  const r = computeScaffoldGuardrailCheck({ top_rail_height_in: 44, midrail_height_in: 22, midrail_tolerance_in: 3 });
  assert.ok(near(r.midrail_target_in, 44 / 2), "target = top/2 = 22 in");
  assert.ok(near(r.midrail_offset_in, 22 - 22), "22 in is on target");
  assert.equal(r.midrail_ok, true, "within the 3 in band");
  // A midrail sized for a 44 in rail (22) is off under a 38 in rail (target 19).
  const mismatched = computeScaffoldGuardrailCheck({ top_rail_height_in: 38, midrail_height_in: 22, midrail_tolerance_in: 3 });
  assert.ok(near(mismatched.midrail_target_in, 19), "target drops to 19 in at a 38 in rail");
  assert.ok(near(mismatched.midrail_offset_in, 22 - 19), "3 in high");
  assert.equal(mismatched.midrail_ok, true, "3 in is just inside the 3 in band");
  const tooHigh = computeScaffoldGuardrailCheck({ top_rail_height_in: 38, midrail_height_in: 23, midrail_tolerance_in: 3 });
  assert.equal(tooHigh.midrail_ok, false, "4 in off exceeds the 3 in band");
});

test("Toeboard must be at least 3.5 in", () => {
  assert.equal(computeScaffoldGuardrailCheck({ top_rail_height_in: 42, toeboard_height_in: 3.5 }).toeboard_ok, true, "3.5 in on the line");
  assert.equal(computeScaffoldGuardrailCheck({ top_rail_height_in: 42, toeboard_height_in: 3 }).toeboard_ok, false, "3 in is short");
});

test("Capacities are paired: 200/150 non-suspension, 100/75 suspension", () => {
  const other = computeScaffoldGuardrailCheck({ top_rail_height_in: 42, toprail_capacity_lb: 200, midrail_capacity_lb: 150, scaffold_type: "other" });
  assert.equal(other.toprail_cap_ok, true, "200 lbf meets the non-suspension top rail");
  assert.equal(other.midrail_cap_ok, true, "150 lbf meets the paired midrail");
  const shortMid = computeScaffoldGuardrailCheck({ top_rail_height_in: 42, toprail_capacity_lb: 200, midrail_capacity_lb: 100, scaffold_type: "other" });
  assert.equal(shortMid.midrail_cap_ok, false, "100 lbf is short of the 150 required with a 200 lbf top rail");
  const susp = computeScaffoldGuardrailCheck({ top_rail_height_in: 42, toprail_capacity_lb: 100, midrail_capacity_lb: 75, scaffold_type: "suspension" });
  assert.equal(susp.toprail_cap_ok, true, "100 lbf meets the suspension top rail");
  assert.equal(susp.midrail_cap_ok, true, "75 lbf meets the suspension midrail");
  // A 100 lbf top rail fails a non-suspension scaffold (needs 200).
  const underOther = computeScaffoldGuardrailCheck({ top_rail_height_in: 42, toprail_capacity_lb: 100, scaffold_type: "other" });
  assert.equal(underOther.toprail_cap_ok, false, "100 lbf < 200 lbf for a non-suspension scaffold");
});

test("Unentered optional items read null and do not fail the check", () => {
  const r = computeScaffoldGuardrailCheck({ top_rail_height_in: 42 });
  assert.equal(r.midrail_ok, null, "no midrail entered -> null");
  assert.equal(r.toeboard_ok, null, "no toeboard entered -> null");
  assert.equal(r.toprail_cap_ok, null, "no capacity entered -> null");
  assert.equal(r.passes, true, "top rail alone in range passes the entered items");
});

test("A blank top rail and a non-positive tolerance are refused", () => {
  assert.ok(computeScaffoldGuardrailCheck({ top_rail_height_in: 0 }).error, "blank top rail refused");
  assert.ok(computeScaffoldGuardrailCheck({ top_rail_height_in: 42, midrail_tolerance_in: 0 }).error, "zero tolerance refused");
});
