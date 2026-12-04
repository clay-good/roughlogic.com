// Battery C-rate: value-pin (calc-solar.js).
//
// computeBatteryCRate: power = nameplate x C; usable energy = nameplate x DoD; full-rate discharge
//   time = usable / deliverable, where deliverable = min(C-rate power, inverter rating) and a 0
//   inverter means no limit. Definitional (the C-rate definition), authored from the definition,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBatteryCRate as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 kWh at 0.5C, 90% DoD, no inverter limit", () => {
  const r = compute({ nameplate_kwh: 100, c_rate: 0.5, dod: 0.9, inverter_kw: 0 });
  assert.ok(near(r.c_rate_power_kw, 50), "100 x 0.5 = 50 kW");
  assert.ok(near(r.deliverable_kw, 50), "no inverter cap -> full C-rate power");
  assert.ok(near(r.usable_kwh, 90), "100 x 0.90 = 90 kWh");
  assert.ok(near(r.discharge_time_h, 1.8), "90 / 50 = 1.8 h");
  assert.equal(r.inverter_limited, false);
});

test("Inverter smaller than the C-rate power caps the deliverable", () => {
  const r = compute({ nameplate_kwh: 100, c_rate: 0.5, dod: 0.9, inverter_kw: 30 });
  assert.ok(near(r.c_rate_power_kw, 50), "C-rate power unchanged");
  assert.ok(near(r.deliverable_kw, 30), "min(50, 30) = 30 kW");
  assert.ok(near(r.discharge_time_h, 3), "90 / 30 = 3 h");
  assert.equal(r.inverter_limited, true);
});

test("Guards: nonpositive energy, DoD over 1", () => {
  assert.ok(compute({ nameplate_kwh: 0, c_rate: 0.5 }).error, "energy > 0");
  assert.ok(compute({ nameplate_kwh: 100, c_rate: 0.5, dod: 1.2 }).error, "DoD <= 1");
});
