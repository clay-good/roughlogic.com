// Panel SCCR combination (NEC 409.110 / UL 508A): value-pin (calc-elecdesign.js).
//
// computeSccrCombination: panel SCCR = the lowest component SCCR, also bounded by the feeder device's
//   interrupting rating; compliant when panel SCCR >= available fault. Only the generic sweeps drove it. The
//   weakest-link rule is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSccrCombination as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Components 65/25/22 kA, 42 kA feeder, 18 kA available -> panel 22 kA, compliant", () => {
  const r = compute({ component_sccrs_ka: [65, 25, 22], feeder_ir_ka: 42, available_fault_ka: 18 });
  assert.ok(near(r.panel_sccr_ka, 22), "lowest component caps the panel");
  assert.equal(r.compliant, true, "22 >= 18");
  assert.equal(r.governing_is_feeder, false, "a component, not the feeder, governs");
  assert.equal(r.n, 3);
});

test("A low feeder interrupting rating can itself govern", () => {
  const r = compute({ component_sccrs_ka: [65, 65], feeder_ir_ka: 22, available_fault_ka: 18 });
  assert.ok(near(r.panel_sccr_ka, 22), "feeder IR below every component");
  assert.equal(r.governing_is_feeder, true);
});

test("A single weak 5 kA component caps the whole panel below the available fault", () => {
  const r = compute({ component_sccrs_ka: [65, 25, 5], available_fault_ka: 18 });
  assert.ok(near(r.panel_sccr_ka, 5), "weakest link");
  assert.equal(r.compliant, false, "5 < 18");
});

test("A comma/space string of SCCRs is parsed; guards on non-positive and empty", () => {
  const r = compute({ component_sccrs_ka: "65, 25, 22", available_fault_ka: 18 });
  assert.ok(near(r.panel_sccr_ka, 22), "string parsed");
  assert.ok(compute({ component_sccrs_ka: [65, 0, 22] }).error, "zero component refused");
  assert.ok(compute({ component_sccrs_ka: [] }).error, "empty refused");
});
