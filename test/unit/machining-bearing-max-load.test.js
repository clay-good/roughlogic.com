// Bearing maximum equivalent load for a target life: value-pin (calc-machining.js).
//
// computeBearingMaxLoad inverts the ISO 281 rating life: from
// L10 = (C/P)^p * 1e6 rev with L10 = target_hr*60*rpm, the largest load that
// still reaches the target is P_max = C*(1e6/L10_rev)^(1/p), p = 3 ball / 10/3
// roller. Only the generic bounds sweeps drove it; no test pinned the values.
// They are the inverted ISO 281 formula, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBearingMaxLoad, computeBearingL10Life } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { dynamic_rating_lbf: 5000, target_life_hr: 1190, speed_rpm: 1750, bearing_type: "ball" };

test("L10_rev = hr*60*rpm and P_max = C*(1e6/L10_rev)^(1/p)", () => {
  const r = computeBearingMaxLoad(base);
  assert.equal(r.p_exp, 3, "ball exponent");
  assert.ok(near(r.l10_rev, 1190 * 60 * 1750), "L10_rev = hr 60 rpm");
  assert.ok(near(r.max_equivalent_load_lbf, 5000 * Math.pow(1e6 / (1190 * 60 * 1750), 1 / 3)), "P_max formula");
  assert.ok(Math.abs(r.max_equivalent_load_lbf - 1000) < 1, `~1000 lbf, got ${r.max_equivalent_load_lbf}`);
});

test("P_max round-trips through the L10 life calculation", () => {
  const p = computeBearingMaxLoad(base).max_equivalent_load_lbf;
  const life = computeBearingL10Life({ dynamic_rating_lbf: 5000, equivalent_load_lbf: p, speed_rpm: 1750, bearing_type: "ball" });
  assert.ok(Math.abs(life.l10_hr - 1190) < 0.5, `life at P_max back to ~1190 hr, got ${life.l10_hr}`);
});

test("The load limit is only weakly sensitive to the target life (cube-law, ball)", () => {
  const b = computeBearingMaxLoad(base);
  const twice = computeBearingMaxLoad({ ...base, target_life_hr: 2380 });
  // doubling the hours scales the load by (1/2)^(1/3) ~ 0.794
  assert.ok(near(twice.max_equivalent_load_lbf, b.max_equivalent_load_lbf * Math.pow(0.5, 1 / 3)), "2x life -> ~0.794x load");
  assert.ok(twice.max_equivalent_load_lbf > 0.78 * b.max_equivalent_load_lbf, "only ~20% less");
});

test("Roller bearings use p = 10/3", () => {
  const roller = computeBearingMaxLoad({ ...base, bearing_type: "roller" });
  assert.ok(near(roller.p_exp, 10 / 3), "roller exponent");
  assert.ok(near(roller.max_equivalent_load_lbf, 5000 * Math.pow(1e6 / (1190 * 60 * 1750), 3 / 10)), "P_max with 1/p = 3/10");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBearingMaxLoad({ ...base, dynamic_rating_lbf: 0 }).error, "C <= 0");
  assert.ok(computeBearingMaxLoad({ ...base, target_life_hr: 0 }).error, "life <= 0");
  assert.ok(computeBearingMaxLoad({ ...base, speed_rpm: 0 }).error, "rpm <= 0");
  assert.ok(computeBearingMaxLoad({ ...base, bearing_type: "needle" }).error, "unknown type");
});
