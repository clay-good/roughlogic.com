// Wire-pulling lubricant quantity (Polywater rule): value-pin (calc-electricalfield.js).
//
// computeWirePullingLubricant: gallons = K * L * D * bend factor, linear in the conduit ID (film coats the
//   wall area pi D L). Only the generic sweeps drove it. Values authored from the film-coating rule, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWirePullingLubricant as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 ft, 3 in ID, K 0.0015, bend 1.0 -> 1.8 gal", () => {
  const r = compute({ length_ft: 400, conduit_id_in: 3, k_factor: 0.0015, bend_factor: 1.0 });
  assert.ok(near(r.gallons, 0.0015 * 400 * 3 * 1), "K L D bend");
});

test("Quantity is linear in the conduit ID (not squared)", () => {
  const a = compute({ length_ft: 400, conduit_id_in: 3, k_factor: 0.0015, bend_factor: 1.0 });
  const b = compute({ length_ft: 400, conduit_id_in: 6, k_factor: 0.0015, bend_factor: 1.0 });
  assert.ok(near(b.gallons, 2 * a.gallons), "double ID -> double lube");
});

test("Guards: non-positive length, ID, K, or bend factor", () => {
  assert.ok(compute({ length_ft: 0, conduit_id_in: 3, k_factor: 0.0015 }).error, "zero length");
  assert.ok(compute({ length_ft: 400, conduit_id_in: 0, k_factor: 0.0015 }).error, "zero ID");
  assert.ok(compute({ length_ft: 400, conduit_id_in: 3, k_factor: 0.0015, bend_factor: 0 }).error, "zero bend");
});
