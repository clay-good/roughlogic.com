// Dual-fuel (heat pump vs gas furnace) economic switchover (delivered-Btu cost): value-pin (calc-hvac.js).
//
// computeDualFuelBalancePoint: gas $/MMBtu = (10 therms/MMBtu / AFUE) x rate_therm; heat-pump $/MMBtu =
//   (293.07 kWh/MMBtu / COP) x rate_kwh; the switchover COP sets the two equal:
//   COP_switch = 293.07 x rate_kwh / gas_per_mmbtu. Run the heat pump when its $/MMBtu is the lower.
// Only the generic sweeps drove it. The delivered-Btu cost comparison and the switchover COP are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDualFuelBalancePoint } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$0.15/kWh, $1.20/therm, 0.95 AFUE, COP 2.5 -> gas $12.63, HP $17.58, switch at COP 3.48", () => {
  const r = computeDualFuelBalancePoint({ rate_kwh: 0.15, rate_therm: 1.20, afue: 0.95, cop_now: 2.5 });
  assert.ok(near(r.gas_per_mmbtu, 10 / 0.95 * 1.20), "gas = (10 therms/MMBtu / AFUE) x rate");
  assert.ok(near(r.gas_per_mmbtu, 12.631578947368421));
  assert.ok(near(r.hp_per_mmbtu, 293.07 / 2.5 * 0.15), "HP = (293.07 kWh/MMBtu / COP) x rate");
  assert.ok(near(r.hp_per_mmbtu, 17.5842));
  assert.ok(near(r.cop_switch, 293.07 * 0.15 / r.gas_per_mmbtu), "switchover COP sets HP = gas cost");
  assert.ok(near(r.cop_switch, 3.4802062499999997));
  assert.equal(r.run_hp, false, "at COP 2.5 (below 3.48) gas is cheaper");
});

test("At a COP above the switchover the heat pump wins; the two costs equalize at COP_switch", () => {
  const hi = computeDualFuelBalancePoint({ rate_kwh: 0.15, rate_therm: 1.20, afue: 0.95, cop_now: 4.0 });
  assert.equal(hi.run_hp, true, "COP 4.0 is above the 3.48 switchover");
  assert.ok(hi.hp_per_mmbtu < hi.gas_per_mmbtu, "so the heat pump is the cheaper source");
  // The switchover COP does not depend on the current COP.
  assert.ok(near(hi.cop_switch, 3.4802062499999997), "switchover is a property of the rates and AFUE");
  const atSwitch = computeDualFuelBalancePoint({ rate_kwh: 0.15, rate_therm: 1.20, afue: 0.95, cop_now: hi.cop_switch });
  assert.ok(near(atSwitch.hp_per_mmbtu, atSwitch.gas_per_mmbtu), "at COP_switch the two $/MMBtu are equal");
});

test("Guards: non-positive rates and COP, AFUE outside (0,1]", () => {
  assert.ok(computeDualFuelBalancePoint({ rate_kwh: 0, rate_therm: 1.20, afue: 0.95, cop_now: 2.5 }).error, "zero electric rate refused");
  assert.ok(computeDualFuelBalancePoint({ rate_kwh: 0.15, rate_therm: 0, afue: 0.95, cop_now: 2.5 }).error, "zero gas rate refused");
  assert.ok(computeDualFuelBalancePoint({ rate_kwh: 0.15, rate_therm: 1.20, afue: 1.5, cop_now: 2.5 }).error, "AFUE over 1 refused");
  assert.ok(computeDualFuelBalancePoint({ rate_kwh: 0.15, rate_therm: 1.20, afue: 0.95, cop_now: 0 }).error, "zero COP refused");
});
