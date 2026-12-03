// Line-set charge adder: value-pin (calc-refrigerant.js).
//
// computeRefrigerantLinesetChargeAdjust: extra charge = max(0, actual length - factory pre-charge length) x
//   rate (oz/ft); extra_lb = extra_oz / 16. Only the generic sweeps drove it. The adder is authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRefrigerantLinesetChargeAdjust as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 ft line set, 15 ft factory charge, 0.6 oz/ft -> 27 oz = 1.6875 lb", () => {
  const r = compute({ lineset_length_ft: 60, factory_charge_length_ft: 15, rate_oz_per_ft: 0.6 });
  assert.ok(near(r.extra_oz, (60 - 15) * 0.6), "(actual - factory) x rate = 27 oz");
  assert.ok(near(r.extra_lb, 27 / 16), "27 oz / 16 = 1.6875 lb");
});

test("A line set at or under the factory length needs no adder (floored at zero)", () => {
  const r = compute({ lineset_length_ft: 15, factory_charge_length_ft: 15, rate_oz_per_ft: 0.6 });
  assert.equal(r.extra_oz, 0, "no extra charge when within the factory pre-charge");
});

test("Guards: non-positive length or rate, negative factory length", () => {
  assert.ok(compute({ lineset_length_ft: 0, rate_oz_per_ft: 0.6 }).error, "zero length refused");
  assert.ok(compute({ lineset_length_ft: 60, rate_oz_per_ft: 0 }).error, "zero rate refused");
  assert.ok(compute({ lineset_length_ft: 60, factory_charge_length_ft: -1, rate_oz_per_ft: 0.6 }).error, "negative factory length refused");
});
