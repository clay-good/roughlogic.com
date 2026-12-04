// Wind shear extrapolation to hub height (power law): value-pin (calc-wind.js).
//
// computeWindShearHubHeight: hub speed = measured x (hub/measured)^alpha; energy ratio = speed ratio^3;
//   the exponent derived from two levels = ln(v2/v1) / ln(h2/h1). Authored from the power-law profile,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindShearHubHeight as compute } from "../../calc-wind.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 mph at 150 ft extrapolated to 300 ft at alpha 0.2", () => {
  const r = compute({ measured_speed_mph: 20, measured_height_ft: 150, hub_height_ft: 300, shear_exponent: 0.2, alt_shear_exponent: 0.14, second_speed_mph: 22, second_height_ft: 300 });
  assert.ok(near(r.height_ratio, 2), "300/150");
  assert.ok(near(r.speed_ratio, Math.pow(2, 0.2)), "ratio^alpha");
  assert.ok(near(r.hub_speed_mph, 20 * Math.pow(2, 0.2)), "~22.97 mph");
  assert.ok(near(r.energy_ratio, Math.pow(Math.pow(2, 0.2), 3)), "speed ratio cubed");
});

test("the exponent derived from two anemometer levels", () => {
  const r = compute({ measured_speed_mph: 20, measured_height_ft: 150, hub_height_ft: 300, shear_exponent: 0.2, alt_shear_exponent: 0.14, second_speed_mph: 22, second_height_ft: 300 });
  assert.ok(near(r.derived_exponent, Math.log(22 / 20) / Math.log(300 / 150)), "~0.1375 by measurement");
  assert.ok(near(r.derived_hub_speed_mph, 20 * Math.pow(2, r.derived_exponent)));
  assert.equal(r.extrapolation_verdict.includes("within"), true, "2x is defensible");
});

test("two levels a foot apart give an impossible exponent and are rejected", () => {
  const r = compute({ measured_speed_mph: 20, measured_height_ft: 150, hub_height_ft: 300, shear_exponent: 0.2, alt_shear_exponent: 0.14, second_speed_mph: 40, second_height_ft: 151 });
  assert.ok(r.error && /shear exponent/.test(r.error), "|exponent| > 1 rejected");
});
