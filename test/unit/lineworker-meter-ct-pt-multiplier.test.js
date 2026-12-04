// Watt-hour meter CT/PT multiplier: value-pin (calc-lineworker.js).
//
// computeMeterCtPtMultiplier: ANSI C12.1 transformer-rated metering. multiplier = CT ratio x PT
//   ratio x register constant; billed energy = register reading x multiplier. The plausibility
//   check turns metered demand into an implied primary current I = kW x 1000 / (sqrt3 x kV x 1000)
//   and holds it against the CT. Only the generic sweeps drove it. Values authored from the
//   metering relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMeterCtPtMultiplier as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200:5 CT, 7200:120 PT, register 1480 kWh, 4.1 kW demand, 12.47 kV service", () => {
  const r = compute({ ct_primary_a: 200, ct_secondary_a: 5, pt_primary_v: 7200, pt_secondary_v: 120, register_constant: 1, register_reading_kwh: 1480, demand_register_kw: 4.1, service_voltage_kv: 12.47 });
  assert.ok(near(r.ct_ratio, 200 / 5), "40:1 CT");
  assert.ok(near(r.pt_ratio, 7200 / 120), "60:1 PT");
  assert.ok(near(r.multiplier, 40 * 60 * 1), "2400 multiplier");
  assert.ok(near(r.billed_kwh, 1480 * 2400), "3,552,000 kWh billed");
  assert.ok(near(r.implied_demand_kw, 4.1 * 2400), "9840 kW implied");
});

test("Plausibility check: the implied current exceeds the CT rating, so the example FAILS", () => {
  const r = compute({ ct_primary_a: 200, ct_secondary_a: 5, pt_primary_v: 7200, pt_secondary_v: 120, register_constant: 1, register_reading_kwh: 1480, demand_register_kw: 4.1, service_voltage_kv: 12.47 });
  assert.ok(near(r.implied_current_a, 9840 * 1000 / (Math.sqrt(3) * 12.47 * 1000)), "455.6 A implied");
  assert.ok(near(r.ct_utilization_pct, r.implied_current_a / 200 * 100), "228% of the CT primary");
  assert.equal(r.within_ct_rating, false, "a CT does not pass 2.3x its rating -- the multiplier or record is wrong");
});

test("Guards: service voltage in volts not kV, non-positive CT primary", () => {
  assert.ok(compute({ ct_primary_a: 200, ct_secondary_a: 5, pt_primary_v: 7200, pt_secondary_v: 120, demand_register_kw: 4.1, service_voltage_kv: 480 }).error, "kV not volts");
  assert.ok(compute({ ct_primary_a: 0, ct_secondary_a: 5, pt_primary_v: 7200, pt_secondary_v: 120 }).error, "CT primary positive");
});
