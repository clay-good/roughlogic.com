// Drawbar pull a tractor develops at a working speed: value-pin (calc-agriculture.js).
//
// computeDrawbarPull: the inverse of drawbar power, pull = 375 x drawbar_hp / speed_mph, with a PTO
//   rating converted to drawbar first, drawbar_hp = pto_hp x tractive_efficiency (ASABE D497, 2WD firm
//   soil 0.72). Only the generic sweeps drove it. The relation and the D497 efficiencies are authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrawbarPull as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("75 PTO hp, 2WD firm soil (eff 0.72), 4.5 mph -> 54 drawbar hp, 4500 lb pull", () => {
  const r = compute({ power_hp: 75, power_basis: "pto", speed_mph: 4.5, surface: "firm_soil", tractor_type: "2wd" });
  assert.ok(near(r.tractive_efficiency, 0.72), "D497 2WD firm-soil efficiency");
  assert.ok(near(r.drawbar_hp, 75 * 0.72), "drawbar hp = pto x efficiency = 54");
  assert.ok(near(r.pull_lb, 375 * (75 * 0.72) / 4.5), "pull = 375 drawbar_hp / speed");
  assert.ok(near(r.pull_lb, 4500), "4500 lb");
});

test("A drawbar rating is used as-is; speed scales the pull inversely", () => {
  const r = compute({ power_hp: 100, power_basis: "drawbar", speed_mph: 5, surface: "tilled_soil", tractor_type: "4wd" });
  assert.ok(near(r.drawbar_hp, 100), "drawbar basis is not reduced");
  assert.ok(near(r.pull_lb, 375 * 100 / 5), "7500 lb at 5 mph");
  assert.ok(near(r.pull_lb, 7500), "7500 lb");
  const slow = compute({ power_hp: 100, power_basis: "drawbar", speed_mph: 2.5, surface: "tilled_soil", tractor_type: "4wd" });
  assert.ok(near(slow.pull_lb, 2 * r.pull_lb), "halving the speed doubles the pull");
});

test("Guards: non-positive power and speed, bad basis, unknown surface/type", () => {
  assert.ok(compute({ power_hp: 0, speed_mph: 4.5 }).error, "zero power refused");
  assert.ok(compute({ power_hp: 75, speed_mph: 0 }).error, "zero speed refused");
  assert.ok(compute({ power_hp: 75, power_basis: "engine", speed_mph: 4.5 }).error, "bad basis refused");
  assert.ok(compute({ power_hp: 75, speed_mph: 4.5, surface: "mud" }).error, "unknown surface refused");
  assert.ok(compute({ power_hp: 75, speed_mph: 4.5, tractor_type: "6wd" }).error, "unknown type refused");
});
