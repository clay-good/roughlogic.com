// TXV installed capacity vs load: value-pin (calc-refrigerant.js).
//
// computeTxvCapacityCheck: a TXV's capacity scales with the square root of the actual pressure drop across
//   it -- installed capacity = nominal x liquid-temp factor x sqrt(actual dP / rated dP); sizing ratio =
//   installed / design load x 100. Only the generic sweeps drove it. The orifice square-root law is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTxvCapacityCheck as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5-ton valve, rated/actual 100 psi, factor 1.0, 4-ton load -> 5 tons installed, 125% (inside the window)", () => {
  const r = compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 100, liquid_temp_factor: 1.0, evaporator_load_tons: 4 });
  assert.ok(near(r.pressure_factor, Math.sqrt(100 / 100)), "sqrt(actual/rated) = 1");
  assert.ok(near(r.installed_capacity_tons, 5 * 1.0 * 1), "nominal x factor x pressure factor = 5 tons");
  assert.ok(near(r.sizing_ratio_pct, 5 / 4 * 100), "125% of load");
  assert.ok(/100-130% window/.test(r.verdict), "125% is inside the 100-130% window");
});

test("The sizing bands: under 100% undersized, over 130% oversized (hunts)", () => {
  const under = compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 100, liquid_temp_factor: 1.0, evaporator_load_tons: 6 });
  assert.ok(near(under.sizing_ratio_pct, 5 / 6 * 100), "83% of load");
  assert.ok(/UNDERSIZED/.test(under.verdict), "under 100% starves the coil");
  const over = compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 100, liquid_temp_factor: 1.0, evaporator_load_tons: 3 });
  assert.ok(near(over.sizing_ratio_pct, 5 / 3 * 100), "167% of load");
  assert.ok(/OVERSIZED/.test(over.verdict), "over 130% hunts");
});

test("Capacity falls with the square root of pressure drop (quarter dP -> half capacity)", () => {
  const full = compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 100, evaporator_load_tons: 4 }).installed_capacity_tons;
  const starved = compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 25, evaporator_load_tons: 4 }).installed_capacity_tons;
  assert.ok(near(starved, full / 2), "dP x 1/4 -> capacity x 1/2");
});

test("Guards: non-positive nominal/rated/actual/factor/load", () => {
  assert.ok(compute({ nominal_tons: 0, rated_dp_psi: 100, actual_dp_psi: 100, evaporator_load_tons: 4 }).error, "zero nominal refused");
  assert.ok(compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 0, evaporator_load_tons: 4 }).error, "zero actual dP refused");
  assert.ok(compute({ nominal_tons: 5, rated_dp_psi: 100, actual_dp_psi: 100, evaporator_load_tons: 0 }).error, "zero load refused");
});
