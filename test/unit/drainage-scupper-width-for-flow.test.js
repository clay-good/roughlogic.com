// Scupper width for a required flow (inverse Francis weir): value-pin (calc-drainage.js).
//
// computeScupperWidthForFlow: base L = Q/(3.33 H^1.5) suppressed; contracted width = base + 0.2 H (feet),
//   reported in inches. Only the generic sweeps drove it. Values authored from the inverted Francis weir,
//   not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeScupperWidthForFlow as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GPM_PER_CFS = 60 * 1728 / 231;

test("287.64 gpm at 4 in head -> ~12 in suppressed, +0.2H contracted", () => {
  const gpm = 287.637404, H = 4 / 12;
  const q_cfs = gpm / GPM_PER_CFS;
  const base = q_cfs / (3.33 * Math.pow(H, 1.5));
  const r = compute({ required_gpm: gpm, head_in: 4 });
  assert.ok(near(r.width_suppressed_in, base * 12), "L = Q/(3.33 H^1.5)");
  assert.ok(near(r.width_contracted_in, (base + 0.2 * H) * 12), "contracted adds 0.2 H");
  assert.ok(Math.abs(r.width_suppressed_in - 12) < 0.01, "~12 in, inverse of the sizing tile");
});

test("The contracted width always exceeds the suppressed width by 0.2 H (2.4 in at 12 in head)", () => {
  const r = compute({ required_gpm: 500, head_in: 12 });
  assert.ok(near(r.width_contracted_in - r.width_suppressed_in, 0.2 * 1 * 12), "0.2 H in inches");
});

test("Guards: non-positive flow or head", () => {
  assert.ok(compute({ required_gpm: 0, head_in: 4 }).error, "zero flow");
  assert.ok(compute({ required_gpm: 300, head_in: 0 }).error, "zero head");
});
