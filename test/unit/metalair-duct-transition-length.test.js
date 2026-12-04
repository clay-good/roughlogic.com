import test from "node:test";
import assert from "node:assert/strict";
import { computeDuctTransitionLength as compute } from "../../calc-metalair.js";

// Expected values authored from SMACNA duct-transition geometry. For a target
// slope per side, the run length is offset / tan(slope). A concentric transition
// splits the size change to both sides (offset per side = (large - small)/2); an
// eccentric transition (one flat side) takes the full change on one side and so
// needs twice the length. The run-to-offset ratio is 1/tan(slope) (~4:1 at 15 deg).
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 in to 12 in at 15 deg per side", () => {
  const tan = Math.tan(15 * Math.PI / 180);
  const r = compute({ large_dim_in: 20, small_dim_in: 12, slope_deg: 15 });
  assert.ok(near(r.length_concentric_in, ((20 - 12) / 2) / tan)); // 14.93 in
  assert.ok(near(r.length_eccentric_in, (20 - 12) / tan)); // 29.86 in
  assert.ok(near(r.length_eccentric_in, 2 * r.length_concentric_in)); // eccentric is twice
  assert.ok(near(r.slope_ratio, 1 / tan)); // 3.732, about 4:1
});
