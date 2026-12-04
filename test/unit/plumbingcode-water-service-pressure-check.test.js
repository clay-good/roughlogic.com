// Water service pressure screen (IPC 604.8 / 607.3): value-pin (calc-plumbingcode.js).
//
// computeWaterServicePressureCheck: 604.8 caps static pressure at 80 psi and requires a PRV above it;
//   a reducing valve cannot raise pressure, so delivered = min(setpoint, static). A PRV, check valve,
//   or backflow preventer all close the system, and 607.3 then requires thermal expansion control on a
//   closed system that feeds a storage water heater. Thresholds authored from IPC 604.8 / 607.3, not
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterServicePressureCheck as compute } from "../../calc-plumbingcode.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("an open 60 psi service with ample headroom passes", () => {
  const r = compute({ static_pressure_psi: 60, min_fixture_pressure_psi: 20, has_check_or_backflow: "no", has_storage_water_heater: "yes", expansion_control_present: "no" });
  assert.equal(r.prv_required, false, "60 <= 80");
  assert.equal(r.closed_system, false, "nothing closes it");
  assert.equal(r.expansion_required, false, "open system, 607.3 not triggered");
  assert.ok(near(r.delivered_psi, 60));
  assert.ok(near(r.headroom_psi, 40), "60 - 20");
  assert.equal(r.fixture_ok, true);
  assert.equal(r.passes, true);
});

test("604.8: 120 psi with no PRV fails", () => {
  const r = compute({ static_pressure_psi: 120, min_fixture_pressure_psi: 20, has_check_or_backflow: "no", has_storage_water_heater: "no", expansion_control_present: "no" });
  assert.equal(r.prv_required, true, "120 > 80");
  assert.ok(near(r.over_by_psi, 40), "120 - 80");
  assert.equal(r.setpoint_entered, false);
  assert.equal(r.passes, false, "a PRV is required above 80 psi");
});

test("a PRV setpoint above the 80 psi cap defeats the valve", () => {
  const r = compute({ static_pressure_psi: 120, min_fixture_pressure_psi: 20, prv_setpoint_psi: 90, has_storage_water_heater: "no" });
  assert.equal(r.setpoint_entered, true);
  assert.equal(r.setpoint_ok, false, "90 > 80");
  assert.equal(r.passes, false);
});

test("a reducing valve cannot raise pressure: delivered is the lower of the two", () => {
  const r = compute({ static_pressure_psi: 120, min_fixture_pressure_psi: 20, prv_setpoint_psi: 60, has_storage_water_heater: "yes", expansion_control_present: "yes" });
  assert.equal(r.setpoint_ok, true, "60 <= 80");
  assert.ok(near(r.delivered_psi, 60), "min(60, 120)");
  assert.ok(near(r.headroom_psi, 40), "60 - 20");
  assert.equal(r.closed_system, true, "PRV closes it");
  assert.equal(r.expansion_required, true, "closed + storage heater");
  assert.equal(r.expansion_ok, true);
  assert.equal(r.passes, true);
});

test("607.3: a closed system feeding a storage heater needs expansion control", () => {
  const missing = compute({ static_pressure_psi: 120, min_fixture_pressure_psi: 20, prv_setpoint_psi: 60, has_storage_water_heater: "yes", expansion_control_present: "no" });
  assert.equal(missing.expansion_required, true);
  assert.equal(missing.expansion_ok, false);
  assert.equal(missing.passes, false);
});

test("a PRV under static pressure still closes the system", () => {
  const r = compute({ static_pressure_psi: 70, min_fixture_pressure_psi: 20, prv_setpoint_psi: 50, has_storage_water_heater: "yes", expansion_control_present: "no" });
  assert.equal(r.prv_required, false, "70 <= 80, no PRV required on pressure grounds");
  assert.equal(r.closed_system, true, "but the fitted PRV closes it anyway");
  assert.equal(r.expansion_required, true);
  assert.equal(r.passes, false, "expansion control missing");
});

test("a check valve or backflow preventer closes the system too", () => {
  const r = compute({ static_pressure_psi: 60, min_fixture_pressure_psi: 20, has_check_or_backflow: "yes", has_storage_water_heater: "yes", expansion_control_present: "no" });
  assert.equal(r.closed_system, true);
  assert.equal(r.expansion_required, true);
  assert.equal(r.passes, false);
});

test("negative fixture headroom fails before any flow loss", () => {
  const r = compute({ static_pressure_psi: 60, min_fixture_pressure_psi: 20, prv_setpoint_psi: 15, has_storage_water_heater: "no" });
  assert.ok(near(r.delivered_psi, 15), "min(15, 60)");
  assert.ok(near(r.headroom_psi, -5), "15 - 20");
  assert.equal(r.fixture_ok, false);
  assert.equal(r.passes, false);
});
