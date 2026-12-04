// HDS-5 governing box-culvert headwater: value-pin (calc-drainage.js).
//
// computeBoxCulvertHeadwater: runs box inlet and box outlet control, the governing headwater is the
//   GREATER of the two with the control type flagged, and HW/D = governing/rise. Only the generic sweeps
//   drove it. The max-selection logic is authored from HDS-5, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoxCulvertHeadwater as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Governing headwater is the greater of inlet and outlet, control flagged to match", () => {
  const r = compute({ span_in: 72, rise_in: 48, flow_cfs: 150, slope: 0.01, length_ft: 200, manning_n: 0.012, tw_ft: 0, config: "wingwall_30_75" });
  assert.ok(near(r.governing_hw_ft, Math.max(r.inlet_hw_ft, r.outlet_hw_ft)), "governing = max(inlet, outlet)");
  const expectInlet = r.inlet_hw_ft >= r.outlet_hw_ft;
  assert.equal(r.control, expectInlet ? "inlet" : "outlet", "control names the greater");
  assert.ok(near(r.hw_over_d, r.governing_hw_ft / r.rise_ft), "HW/D = governing/rise");
});

test("A 6 x 4 box on a steep short barrel is governed by inlet control (HW/D ~ 1.08)", () => {
  const r = compute({ span_in: 72, rise_in: 48, flow_cfs: 150, slope: 0.01, length_ft: 200, manning_n: 0.012, tw_ft: 0, config: "wingwall_30_75" });
  assert.equal(r.control, "inlet", "inlet governs here");
  assert.ok(Math.abs(r.hw_over_d - 1.08) < 0.02, "HW/D about 1.08");
});

test("Guard: unknown configuration", () => {
  assert.ok(compute({ span_in: 72, rise_in: 48, flow_cfs: 150, slope: 0.01, length_ft: 200, config: "nope" }).error);
});
