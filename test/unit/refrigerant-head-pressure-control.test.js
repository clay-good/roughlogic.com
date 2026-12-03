// Low-ambient head-pressure control and winter flooding charge: value-pin (calc-refrigerant.js).
//
// computeHeadPressureControl: minimum head pressure = evaporator pressure + valve dP + line losses; the
//   flooding charge that backs liquid into the condenser = condenser volume x flooded fraction x liquid
//   density; winter charge = summer charge + flooding charge; the receiver is adequate when its working
//   capacity holds the flooding charge. Only the generic sweeps drove it. The charge balance is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHeadPressureControl as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R-410A, 118 + 35 + 10 psig -> 163 psig head; 2 cf x 0.8 x 70 pcf -> 112 lb flooding, 152 lb winter", () => {
  const r = compute({ refrigerant: "R_410A", evaporator_psig: 118, valve_dp_psi: 35, line_losses_psi: 10, condenser_volume_cf: 2, flooded_fraction: 0.8, liquid_density_pcf: 70, receiver_capacity_lb: 200, summer_charge_lb: 40 });
  assert.ok(near(r.min_head_psig, 118 + 35 + 10), "evap + valve dP + line losses = 163 psig");
  assert.ok(near(r.flooding_charge_lb, 2 * 0.8 * 70), "volume x fraction x density = 112 lb");
  assert.ok(near(r.winter_charge_lb, 40 + 2 * 0.8 * 70), "summer + flooding = 152 lb");
  assert.equal(r.receiver_ok, true, "200 lb receiver holds the 112 lb flooding charge");
  assert.ok(Number.isFinite(r.min_condensing_f) && r.min_condensing_f > 30 && r.min_condensing_f < 100, "saturation temp at 163+14.7 psia is a sane condensing temperature");
});

test("A receiver too small for the flooding charge fails the check", () => {
  const r = compute({ refrigerant: "R_410A", evaporator_psig: 118, valve_dp_psi: 35, line_losses_psi: 10, condenser_volume_cf: 2, flooded_fraction: 0.8, liquid_density_pcf: 70, receiver_capacity_lb: 50, summer_charge_lb: 40 });
  assert.equal(r.receiver_ok, false, "50 lb < 112 lb flooding charge");
});

test("Guards: non-positive valve dP / condenser volume, flooded fraction out of (0,1]", () => {
  assert.ok(compute({ evaporator_psig: 118, valve_dp_psi: 0, condenser_volume_cf: 2 }).error, "zero valve dP refused");
  assert.ok(compute({ evaporator_psig: 118, valve_dp_psi: 35, condenser_volume_cf: 0 }).error, "zero volume refused");
  assert.ok(compute({ evaporator_psig: 118, valve_dp_psi: 35, condenser_volume_cf: 2, flooded_fraction: 1.5 }).error, "flooded fraction > 1 refused");
});
