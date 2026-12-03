// As-purchased quantity (yield inverse): value-pin (calc-kitchen.js).
//
// computeAsPurchasedQuantity: AP = EP needed / (yield fraction); units to order = AP / purchase unit
//   size when a unit size is given. You always divide by a fraction below 1, so the buy exceeds the
//   serve. Only the generic sweeps drove it. The divide-by-yield and the unit split are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAsPurchasedQuantity } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 lb EP tenderloin at 75% yield -> 26.67 lb to buy", () => {
  const r = computeAsPurchasedQuantity({ ep_quantity_needed: 20, yield_pct: 75, purchase_unit_size: 0 });
  assert.ok(near(r.ap_quantity, 20 / 0.75), "AP = EP / yield");
  assert.ok(r.ap_quantity > 26.66 && r.ap_quantity < 26.67, "~26.67 lb");
  assert.equal(r.ap_units, null, "no unit size -> no unit count");
});

test("A purchase unit size gives the count; lower yield raises the buy", () => {
  const r = computeAsPurchasedQuantity({ ep_quantity_needed: 20, yield_pct: 75, purchase_unit_size: 5 });
  assert.ok(near(r.ap_units, (20 / 0.75) / 5), "units = AP / unit size");
  const half = computeAsPurchasedQuantity({ ep_quantity_needed: 20, yield_pct: 50, purchase_unit_size: 0 });
  const full = computeAsPurchasedQuantity({ ep_quantity_needed: 20, yield_pct: 100, purchase_unit_size: 0 });
  assert.ok(near(half.ap_quantity, full.ap_quantity * 2), "50% yield doubles the buy");
});

test("Guards: non-positive EP, yield outside (0,100]", () => {
  assert.ok(computeAsPurchasedQuantity({ ep_quantity_needed: 0, yield_pct: 75, purchase_unit_size: 0 }).error, "zero EP refused");
  assert.ok(computeAsPurchasedQuantity({ ep_quantity_needed: 20, yield_pct: 0, purchase_unit_size: 0 }).error, "zero yield refused");
  assert.ok(computeAsPurchasedQuantity({ ep_quantity_needed: 20, yield_pct: 120, purchase_unit_size: 0 }).error, "yield over 100 refused");
});
