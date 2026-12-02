// Ball-nose scallop height: value-pin (calc-machining.js).
//
// computeBallnoseScallopHeight returns the geometric cusp left between parallel
// passes of a ball-nose cutter: h = R - sqrt(R^2 - (s/2)^2) from a stepover s, and
// the inverse s = 2*sqrt(R^2 - (R - h)^2) for a target scallop. Only the generic
// bounds sweeps drove it; no test pinned the geometry. Values are derived here
// from the circle geometry, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBallnoseScallopHeight } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const scallop = (R, s) => R - Math.sqrt(R * R - (s / 2) * (s / 2));

test("Scallop from stepover: h = R - sqrt(R^2 - (s/2)^2)", () => {
  const r = computeBallnoseScallopHeight({ r_in: 0.25, mode: "scallop-from-stepover", s_in: 0.030 });
  assert.equal(r.out_kind, "scallop");
  assert.ok(near(r.out_in, scallop(0.25, 0.030)), "scallop height");
  // Small-scallop approximation h ~ s^2/(8R) holds near the bottom.
  assert.ok(Math.abs(r.out_in - (0.030 * 0.030) / (8 * 0.25)) < 1e-6, "~ s^2/(8R)");
});

test("Scallop scales with the square of the stepover (doubling s ~ quadruples h)", () => {
  const a = computeBallnoseScallopHeight({ r_in: 0.25, mode: "scallop-from-stepover", s_in: 0.020 });
  const b = computeBallnoseScallopHeight({ r_in: 0.25, mode: "scallop-from-stepover", s_in: 0.040 });
  // Exact ratio from the geometry (close to 4 in the small-scallop regime).
  assert.ok(near(b.out_in, scallop(0.25, 0.040)) && near(a.out_in, scallop(0.25, 0.020)), "both exact");
  assert.ok(Math.abs(b.out_in / a.out_in - 4) < 0.02, "doubling s ~ 4x scallop");
});

test("Stepover from scallop inverts the relation: s = 2*sqrt(R^2 - (R - h)^2)", () => {
  const R = 0.25, h = 0.0005;
  const r = computeBallnoseScallopHeight({ r_in: R, mode: "stepover-from-scallop", h_in: h });
  assert.equal(r.out_kind, "stepover");
  assert.ok(near(r.out_in, 2 * Math.sqrt(R * R - (R - h) * (R - h))), "stepover for a target scallop");
  // Round-trip: the stepover it returns reproduces the target scallop.
  const back = computeBallnoseScallopHeight({ r_in: R, mode: "scallop-from-stepover", s_in: r.out_in });
  assert.ok(near(back.out_in, h), "round-trip h -> s -> h");
});

test("A larger cutter leaves a smaller scallop at the same stepover", () => {
  const small = computeBallnoseScallopHeight({ r_in: 0.125, mode: "scallop-from-stepover", s_in: 0.030 });
  const big = computeBallnoseScallopHeight({ r_in: 0.5, mode: "scallop-from-stepover", s_in: 0.030 });
  assert.ok(big.out_in < small.out_in, "bigger R -> smaller cusp");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBallnoseScallopHeight({ r_in: 0, mode: "scallop-from-stepover", s_in: 0.03 }).error, "R <= 0");
  assert.ok(computeBallnoseScallopHeight({ r_in: 0.25, mode: "scallop-from-stepover", s_in: 0 }).error, "s <= 0");
  assert.ok(computeBallnoseScallopHeight({ r_in: 0.25, mode: "scallop-from-stepover", s_in: 0.6 }).error, "s > 2R (no overlap)");
  assert.ok(computeBallnoseScallopHeight({ r_in: 0.25, mode: "stepover-from-scallop", h_in: 0 }).error, "h <= 0");
  assert.ok(computeBallnoseScallopHeight({ r_in: 0.25, mode: "stepover-from-scallop", h_in: 0.25 }).error, "h >= R");
  assert.ok(computeBallnoseScallopHeight({ r_in: 0.25, mode: "spiral" }).error, "unknown mode");
});
