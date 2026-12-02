// AISC H1.1 beam-column interaction: value-pin (calc-steel.js).
//
// computeSteelH1Interaction is the AISC 360-22 H1.1 combined axial-plus-flexure
// check: for Pr/Pc >= 0.2, Pr/Pc + (8/9)(Mrx/Mcx + Mry/Mcy) <= 1.0; for
// Pr/Pc < 0.2, Pr/(2Pc) + (Mrx/Mcx + Mry/Mcy) <= 1.0. Only the generic bounds
// sweeps drove it; no test pinned the values. They are the AISC H1-1a/H1-1b
// equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelH1Interaction } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { pr_kip: 100, pc_kip: 400, mrx_kft: 80, mcx_kft: 200, mry_kft: 0, mcy_kft: 0 };

test("High-axial branch (Pr/Pc >= 0.2): Pr/Pc + (8/9)(sum Mr/Mc)", () => {
  const r = computeSteelH1Interaction(base);
  assert.ok(near(r.ratio, 100 / 400), "Pr/Pc = 0.25");
  assert.ok(near(r.interaction, 0.25 + (8 / 9) * (80 / 200)), "H1-1a");
  assert.ok(Math.abs(r.interaction - 0.60556) < 1e-4, `~0.606, got ${r.interaction}`);
  assert.ok(/high-axial/i.test(r.branch), "high-axial branch");
  assert.equal(r.pass, true, "0.606 <= 1.0");
});

test("Low-axial branch (Pr/Pc < 0.2): Pr/(2Pc) + sum Mr/Mc", () => {
  const r = computeSteelH1Interaction({ ...base, pr_kip: 40 });
  assert.ok(near(r.ratio, 0.1), "Pr/Pc = 0.1 < 0.2");
  assert.ok(near(r.interaction, 0.1 / 2 + 80 / 200), "H1-1b");
  assert.ok(Math.abs(r.interaction - 0.45) < 1e-9, `0.45, got ${r.interaction}`);
  assert.ok(/low-axial/i.test(r.branch), "low-axial branch");
});

test("A weak-axis moment adds its own Mry/Mcy term", () => {
  const r = computeSteelH1Interaction({ ...base, mry_kft: 30, mcy_kft: 100 });
  assert.ok(near(r.interaction, 0.25 + (8 / 9) * (80 / 200 + 30 / 100)), "both axes summed");
});

test("The check fails when the interaction exceeds 1.0", () => {
  const r = computeSteelH1Interaction({ ...base, mrx_kft: 200 });
  assert.ok(near(r.interaction, 0.25 + (8 / 9) * 1.0), "~1.139");
  assert.equal(r.pass, false, "over unity fails");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelH1Interaction({ ...base, pc_kip: 0 }).error, "Pc <= 0");
  assert.ok(computeSteelH1Interaction({ ...base, mcx_kft: 0 }).error, "Mcx <= 0");
  assert.ok(computeSteelH1Interaction({ ...base, mry_kft: 30, mcy_kft: 0 }).error, "Mry without Mcy");
  assert.ok(computeSteelH1Interaction({ ...base, mrx_kft: -1 }).error, "negative moment");
});
