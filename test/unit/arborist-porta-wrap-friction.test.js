// Porta-wrap holding force (capstan / Euler belt-friction): value-pin (calc-arborist.js).
//
// computePortaWrapFriction: the hold-side tension that balances the load is load x exp(-mu x n x 2pi), where
//   n is the number of full wraps and 2pi is the radians per wrap (the Euler capstan equation). More wraps
//   cut the hold force geometrically. Only the generic sweeps drove it. The capstan law is authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePortaWrapFriction as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const hold = (load, mu, n) => load * Math.exp(-mu * n * 2 * Math.PI);

test("1000 lb load, mu 0.20, 3 wraps -> 23.05 lb to hold; 1 wrap -> 284.6 lb", () => {
  const r = compute({ load_lb: 1000, mu: 0.20, wraps: 3 });
  assert.ok(near(r.hold_1_lb, hold(1000, 0.20, 1)), "one wrap = load x exp(-mu 2pi)");
  assert.ok(near(r.hold_3_lb, hold(1000, 0.20, 3)), "three wraps ~ 23 lb");
  assert.ok(near(r.selected_hold_lb ?? r.hold_3_lb, hold(1000, 0.20, 3)), "selected wraps = 3");
  assert.equal(r.selected_wraps, 3, "wrap count echoed");
});

test("Each added wrap multiplies the hold force by exp(-mu 2pi)", () => {
  const r = compute({ load_lb: 1000, mu: 0.20, wraps: 3 });
  assert.ok(near(r.hold_2_lb / r.hold_1_lb, Math.exp(-0.20 * 2 * Math.PI)), "constant geometric ratio per wrap");
});

test("Guards: non-positive load, mu, or wraps", () => {
  assert.ok(compute({ load_lb: 0, mu: 0.20, wraps: 3 }).error, "zero load refused");
  assert.ok(compute({ load_lb: 1000, mu: 0, wraps: 3 }).error, "zero mu refused");
  assert.ok(compute({ load_lb: 1000, mu: 0.20, wraps: 0 }).error, "zero wraps refused");
});
