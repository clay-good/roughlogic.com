// Iowa rate-of-flow (Royer-Nelson volume method): value-pin (calc-firewater.js).
//
// computeIowaRateOfFlow: volume = L W H; total_gal = V/200; rate_gpm = V/100. Only the generic sweeps
//   drove it. Values authored from the Iowa State formula, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIowaRateOfFlow as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 x 30 x 10 ft compartment", () => {
  const r = compute({ length_ft: 20, width_ft: 30, height_ft: 10 });
  assert.ok(near(r.volume_ft3, 6000), "volume 6000 ft^3");
  assert.ok(near(r.total_gal, 6000 / 200), "30 gal controls (200 ft^3/gal)");
  assert.ok(near(r.rate_gpm, 6000 / 100), "60 gpm in the 30-second burst");
});

test("Guards: non-positive dimension", () => {
  assert.ok(compute({ length_ft: 0, width_ft: 30, height_ft: 10 }).error, "zero length");
  assert.ok(compute({ length_ft: 20, width_ft: 30, height_ft: 0 }).error, "zero height");
});
