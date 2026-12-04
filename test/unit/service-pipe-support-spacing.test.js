// Pipe support spacing (IPC 308.5): value-pin (calc-service.js).
//
// computePipeSupportSpacing: look up the max spacing by material/size/orientation, then hangers =
//   ceil(run/spacing) + 1. Copper <=1.25 in = 6 ft horizontal, larger = 10 ft (IPC Table 308.5).
//   Authored from IPC 308.5 and the hanger-count arithmetic, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipeSupportSpacing as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in copper, 24 ft horizontal run: 6 ft spacing, 5 hangers", () => {
  const r = compute({ material: "copper", pipe_size: 1, run_length: 24, orientation: "horizontal" });
  assert.ok(near(r.max_spacing_ft, 6), "copper <=1.25 in = 6 ft (IPC 308.5)");
  assert.equal(r.hangers, 5, "ceil(24/6) + 1");
});

test("2 in copper jumps to the 10 ft row: 4 hangers over 30 ft", () => {
  const r = compute({ material: "copper", pipe_size: 2, run_length: 30, orientation: "horizontal" });
  assert.ok(near(r.max_spacing_ft, 10), "copper over 1.25 in = 10 ft");
  assert.equal(r.hangers, 4, "ceil(30/10) + 1");
});

test("Guards: bad orientation, nonpositive run", () => {
  assert.ok(compute({ material: "copper", pipe_size: 1, run_length: 24, orientation: "diagonal" }).error, "orientation");
  assert.ok(compute({ material: "copper", pipe_size: 1, run_length: 0 }).error, "run > 0");
});
