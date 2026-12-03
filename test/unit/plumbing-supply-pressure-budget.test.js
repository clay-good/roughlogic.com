// Water supply pressure budget: value-pin (calc-plumbing.js).
//
// computeSupplyPressureBudget: elevation loss = height ft x 0.433 psi/ft; available = street - elevation
//   - meter - backflow - friction; headroom = available - fixture minimum; adequate when headroom >= 0.
//   Only the generic sweeps drove it. The 0.433 psi/ft head and the loss budget are authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSupplyPressureBudget } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 psi street, 30 ft up, 5+8+10 psi losses, 8 psi fixture min", () => {
  const r = computeSupplyPressureBudget({ street_pressure: 60, fixture_height: 30, meter_loss: 5, bfp_loss: 8, friction_loss: 10, fixture_min: 8 });
  assert.ok(near(r.elevation_loss, 30 * 0.433), "height x 0.433");
  assert.ok(near(r.available, 60 - 30 * 0.433 - 5 - 8 - 10), "street minus all losses");
  assert.ok(near(r.headroom, r.available - 8), "available - fixture min");
  assert.equal(r.adequate, true);
  assert.equal(r.verdict, "adequate");
});

test("Too much lift or loss goes short", () => {
  const r = computeSupplyPressureBudget({ street_pressure: 40, fixture_height: 60, meter_loss: 5, bfp_loss: 8, friction_loss: 10, fixture_min: 8 });
  assert.ok(r.headroom < 0 && r.verdict === "short", "insufficient pressure flagged");
});

test("Guards: negative losses, non-positive street pressure", () => {
  assert.ok(computeSupplyPressureBudget({ street_pressure: 60, fixture_height: 30, meter_loss: -1 }).error, "negative loss refused");
  assert.ok(computeSupplyPressureBudget({ street_pressure: 0, fixture_height: 30 }).error, "zero street refused");
});
