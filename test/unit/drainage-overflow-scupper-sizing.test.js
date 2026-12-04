// Overflow scupper capacity (Francis weir): value-pin (calc-drainage.js).
//
// computeOverflowScupperSizing: Q = 3.33 L H^1.5 (suppressed), 3.33 (L - 0.2 H) H^1.5 (contracted), L and H
//   in feet. Only the generic sweeps drove it. Values authored from the Francis weir equation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOverflowScupperSizing as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GPM_PER_CFS = 60 * 1728 / 231;

test("12 in wide, 4 in head: Q = 3.33 L H^1.5 suppressed and contracted", () => {
  const L = 1, H = 4 / 12;
  const r = compute({ length_in: 12, head_in: 4 });
  assert.ok(near(r.q_cfs, 3.33 * L * Math.pow(H, 1.5)), "suppressed Francis weir");
  assert.ok(near(r.q_cfs_contracted, 3.33 * (L - 0.2 * H) * Math.pow(H, 1.5)), "contracted (L - 0.2 H)");
  assert.ok(near(r.q_gpm, r.q_cfs * GPM_PER_CFS), "gpm conversion");
});

test("Capacity grows as head^1.5", () => {
  const a = compute({ length_in: 12, head_in: 2 });
  const b = compute({ length_in: 12, head_in: 8 }); // 4x head
  assert.ok(near(b.q_cfs, a.q_cfs * Math.pow(4, 1.5)), "4x head -> 8x flow");
});

test("Guards: non-positive length or head", () => {
  assert.ok(compute({ length_in: 0, head_in: 4 }).error, "zero length");
  assert.ok(compute({ length_in: 12, head_in: 0 }).error, "zero head");
});
