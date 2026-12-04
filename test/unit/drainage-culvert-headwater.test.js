// HDS-5 governing circular-culvert headwater: value-pin (calc-drainage.js).
//
// computeCulvertHeadwater: runs inlet and outlet control, the governing headwater is the GREATER of the
//   two with the control type flagged, and HW/D = governing/D. Only the generic sweeps drove it. The
//   max-selection logic is authored from HDS-5, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCulvertHeadwater as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Governing headwater is the greater of inlet and outlet, control flagged to match", () => {
  const r = compute({ diameter_in: 36, flow_cfs: 150, slope: 0.01, length_ft: 200, manning_n: 0.012, tw_ft: 0, config: "concrete_square_headwall" });
  assert.ok(near(r.governing_hw_ft, Math.max(r.inlet_hw_ft, r.outlet_hw_ft)), "governing = max(inlet, outlet)");
  const expectInlet = r.inlet_hw_ft >= r.outlet_hw_ft;
  assert.equal(r.control, expectInlet ? "inlet" : "outlet", "control names the greater");
  assert.ok(near(r.hw_over_d, r.governing_hw_ft / r.d_ft), "HW/D = governing/D");
});

test("A long flat barrel is governed by outlet control", () => {
  const r = compute({ diameter_in: 36, flow_cfs: 150, slope: 0.01, length_ft: 200, manning_n: 0.012, tw_ft: 0, config: "concrete_square_headwall" });
  assert.equal(r.control, "outlet", "outlet governs on this long barrel");
  assert.ok(r.outlet_hw_ft >= r.inlet_hw_ft);
});

test("Guard: unknown configuration", () => {
  assert.ok(compute({ diameter_in: 36, flow_cfs: 150, slope: 0.01, length_ft: 200, config: "nope" }).error);
});
