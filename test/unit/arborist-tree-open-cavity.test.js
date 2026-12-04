// Open-cavity strength loss: value-pin (calc-arborist.js).
//
// computeTreeOpenCavity: a closed hollow loses hollow^3/D^3 of strength; an open cavity adds a penalty scaled
//   by the opening's share of the circumference -- open loss = (hollow^3 + opening_ratio x (D^3 - hollow^3))
//   / D^3, where opening_ratio = min(1, opening width / (pi D)). Only the generic sweeps drove it. The open-
//   section penalty is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTreeOpenCavity as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in trunk, 3 in shell, 8 in opening -> 18 in hollow, 42.19% closed, 48.32% open, 6.13 penalty", () => {
  const r = compute({ diameter_in: 24, shell_thick_in: 3, opening_width_in: 8 });
  const hollow = 24 - 6, D3 = 24 ** 3, h3 = hollow ** 3, orr = 8 / (Math.PI * 24);
  assert.ok(near(r.hollow_d_in, hollow), "D - 2t = 18 in");
  assert.ok(near(r.opening_ratio, Math.min(1, orr)), "opening / circumference");
  assert.ok(near(r.closed_loss_pct, h3 / D3 * 100), "closed cube-ratio loss = 42.19%");
  assert.ok(near(r.open_loss_pct, (h3 + orr * (D3 - h3)) / D3 * 100), "open adds the opening-weighted core = 48.32%");
  assert.ok(near(r.opening_penalty_pct, r.open_loss_pct - r.closed_loss_pct), "penalty 6.13 pts");
});

test("A zero-width opening is just the closed hollow (no penalty)", () => {
  const r = compute({ diameter_in: 24, shell_thick_in: 3, opening_width_in: 0 });
  assert.ok(near(r.opening_penalty_pct, 0), "no opening -> no penalty");
  assert.ok(near(r.open_loss_pct, r.closed_loss_pct), "open loss equals closed loss");
});

test("Guards: non-positive diameter/shell, shell at least half, negative opening", () => {
  assert.ok(compute({ diameter_in: 0, shell_thick_in: 3, opening_width_in: 8 }).error, "zero diameter refused");
  assert.ok(compute({ diameter_in: 24, shell_thick_in: 12, opening_width_in: 8 }).error, "shell >= half refused");
  assert.ok(compute({ diameter_in: 24, shell_thick_in: 3, opening_width_in: -1 }).error, "negative opening refused");
});
