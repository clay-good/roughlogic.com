// Livestock dry-matter intake and as-fed ration: value-pin (calc-agriculture.js).
//
// computeLivestockDryMatterIntake: DMI = body weight x intake% (dry-matter basis); as-fed = DMI /
//   feed dry-matter fraction; herd as-fed = as-fed x head (NRC Nutrient Requirements). Only the generic
//   sweeps drove it. The balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLivestockDryMatterIntake as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 lb cow at 2.5% DMI on 88% DM hay -> 30 lb DM, 34.09 lb as-fed", () => {
  const r = compute({ BW_lb: 1200, intake: 2.5, feed_DM: 88, head: 1 });
  assert.ok(near(r.DMI_lb, 1200 * 2.5 / 100), "DMI = BW x intake% = 30 lb");
  assert.ok(near(r.asfed_lb, 30 / (88 / 100)), "as-fed = DMI / DM fraction = 34.09 lb");
  assert.ok(near(r.asfed_lb, 34.09091, 1e-4), "~34.1 lb as-fed");
  assert.equal(r.head, 1, "single head");
});

test("Wetter feed weighs more as-fed; the herd total scales by head", () => {
  const silage = compute({ BW_lb: 1200, intake: 2.5, feed_DM: 35, head: 50 });
  assert.ok(near(silage.DMI_lb, 30), "same 30 lb dry matter");
  assert.ok(near(silage.asfed_lb, 30 / 0.35), "85.7 lb as-fed at 35% DM");
  assert.ok(near(silage.herd_asfed_lb, silage.asfed_lb * 50), "herd = as-fed x 50 head");
  assert.ok(silage.asfed_lb > 34.1, "silage weighs far more as-fed than hay");
});

test("Guards: fractions in percent fields, non-positive weight, non-integer head", () => {
  assert.ok(compute({ BW_lb: 1200, intake: 2.5, feed_DM: 0.88, head: 1 }).error, "DM fraction refused");
  assert.ok(compute({ BW_lb: 1200, intake: 0.025, feed_DM: 88, head: 1 }).error, "intake fraction refused");
  assert.ok(compute({ BW_lb: 0, intake: 2.5, feed_DM: 88, head: 1 }).error, "zero body weight refused");
  assert.ok(compute({ BW_lb: 1200, intake: 2.5, feed_DM: 88, head: 2.5 }).error, "fractional head refused");
});
