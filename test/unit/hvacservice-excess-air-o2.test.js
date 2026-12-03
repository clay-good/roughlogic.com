// Excess air from flue O2 or CO2: value-pin (calc-hvacservice.js).
//
// computeExcessAirO2: the oxygen form, assuming complete combustion, excess air = O2 / (20.9 - O2)
//   x 100. The CO2 form uses the fuel's ultimate CO2max: excess air = (CO2max / CO2 - 1) x 100. A gas
//   appliance targets 15-25% excess air (in_band). Only the generic sweeps drove it. Both forms are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeExcessAirO2 } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("O2 form: 3.5% O2 -> O2/(20.9-O2) x 100, in the 15-25% target band", () => {
  const r = computeExcessAirO2({ measured_o2_pct: 3.5 });
  assert.equal(r.method, "O2");
  assert.ok(near(r.excess_air_pct, 3.5 / (20.9 - 3.5) * 100), "excess = O2 / (20.9 - O2) x 100");
  assert.ok(near(r.excess_air_pct, 20.11494252873563));
  assert.equal(r.in_band, true);
});

test("CO2 form (when CO2 entered): (CO2max / CO2 - 1) x 100", () => {
  const r = computeExcessAirO2({ measured_co2_pct: 9.75, co2max_pct: 11.7 });
  assert.equal(r.method, "CO2");
  assert.ok(near(r.excess_air_pct, (11.7 / 9.75 - 1) * 100), "excess = (CO2max / CO2 - 1) x 100");
  assert.ok(near(r.excess_air_pct, 20));
});

test("Out-of-band excess air is flagged", () => {
  const lean = computeExcessAirO2({ measured_o2_pct: 8 });
  assert.ok(lean.excess_air_pct > 25, "8% O2 is well over the band");
  assert.equal(lean.in_band, false);
  const tight = computeExcessAirO2({ measured_o2_pct: 1 });
  assert.ok(tight.excess_air_pct < 15, "1% O2 is below the band");
  assert.equal(tight.in_band, false);
});

test("Guards: O2 at/above 20.9% with no CO2, CO2 above CO2max, non-positive CO2max", () => {
  assert.ok(computeExcessAirO2({ measured_o2_pct: 20.9 }).error, "O2 at 20.9% refused");
  assert.ok(computeExcessAirO2({ measured_co2_pct: 13, co2max_pct: 11.7 }).error, "CO2 over CO2max refused");
  assert.ok(computeExcessAirO2({ measured_co2_pct: 9, co2max_pct: 0 }).error, "zero CO2max refused");
});
