// Air-brake pushrod stroke / OOS: value-pin (calc-truckingfield.js).
//
// computeAirBrakePushrodStroke: margin = readjustment limit - measured; a brake AT the limit is
//   defective; CVSA OOS weight = 1 if >= 1/4 in beyond, 0.5 if any amount beyond, else 0; the
//   combination is out of service at >= 20% defective brakes. Authored from the CVSA OOS
//   criteria, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAirBrakePushrodStroke as compute } from "../../calc-truckingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.0 in limit, 2.3 in measured, 2 of 10 defective -> OOS at 20%", () => {
  const r = compute({ readjustment_limit_in: 2.0, measured_stroke_in: 2.3, defective_brakes: 2, total_brakes: 10 });
  assert.ok(near(r.margin_in, 2.0 - 2.3), "limit - measured = -0.3 in");
  assert.equal(r.this_brake_defective, true, "2.3 >= 2.0");
  assert.equal(r.oos_count_weight, 1, "0.3 in beyond >= 1/4 in = one defective brake");
  assert.ok(near(r.defective_fraction_pct, 2 / 10 * 100), "20%");
  assert.equal(r.out_of_service, true, "20% meets the threshold");
  assert.equal(r.brakes_to_oos, 0);
});

test("under 1/4 in beyond counts as half; exactly at the limit counts as zero", () => {
  const half = compute({ readjustment_limit_in: 2.0, measured_stroke_in: 2.1, defective_brakes: 1, total_brakes: 10 });
  assert.equal(half.oos_count_weight, 0.5, "0.1 in beyond < 1/4 in");
  const atLimit = compute({ readjustment_limit_in: 2.0, measured_stroke_in: 2.0, defective_brakes: 1, total_brakes: 10 });
  assert.equal(atLimit.oos_count_weight, 0, "at the limit is not 'beyond'");
  assert.equal(atLimit.this_brake_defective, true, "but still out of adjustment");
});
