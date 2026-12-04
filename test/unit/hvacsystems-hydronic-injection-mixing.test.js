// Hydronic injection-mixing flow: value-pin (calc-hvacsystems.js).
//
// computeHydronicInjectionMixing: injection gpm = secondary gpm (Tss - Tsr)/(Tps - Tsr); reachable when the
//   primary is at least as hot as the needed secondary supply. Only the generic sweeps drove it. Values
//   authored from the energy/mass balance, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydronicInjectionMixing as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 gpm 110/90 secondary off a 180 primary -> 2.22 gpm (22%)", () => {
  const r = compute({ secondary_gpm: 10, secondary_supply_f: 110, secondary_return_f: 90, primary_supply_f: 180 });
  assert.ok(near(r.injection_gpm, 10 * (110 - 90) / (180 - 90)), "sec x dT_sec / dT_prim-to-return");
  assert.ok(near(r.injection_pct_of_secondary, 100 * r.injection_gpm / 10), "% of secondary");
  assert.equal(r.reachable, true, "180 >= 110");
});

test("A cooler primary needs more injection for the same heat", () => {
  const hot = compute({ secondary_gpm: 10, secondary_supply_f: 110, secondary_return_f: 90, primary_supply_f: 180 });
  const cool = compute({ secondary_gpm: 10, secondary_supply_f: 110, secondary_return_f: 90, primary_supply_f: 140 });
  assert.ok(cool.injection_gpm > hot.injection_gpm, "lower primary -> more injection");
});

test("Guards: secondary supply not above return, primary not above return", () => {
  assert.ok(compute({ secondary_gpm: 10, secondary_supply_f: 90, secondary_return_f: 90, primary_supply_f: 180 }).error, "no loop dT");
  assert.ok(compute({ secondary_gpm: 10, secondary_supply_f: 110, secondary_return_f: 90, primary_supply_f: 85 }).error, "primary below return");
});
