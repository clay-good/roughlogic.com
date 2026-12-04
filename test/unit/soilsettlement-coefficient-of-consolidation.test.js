// Coefficient of consolidation cv: value-pin (calc-soilsettlement.js).
//
// computeCoefficientOfConsolidation: from an oedometer (ASTM D2435) time-settlement curve. Casagrande
//   log-time cv = 0.197 Hdr^2/t50; Taylor sqrt-time cv = 0.848 Hdr^2/t90. Hdr = H/2 for two-way
//   drainage, H for one-way. Unit chain: 1 in^2/min = 10 ft^2/day = 6.4516/60 cm^2/s. Authored from
//   the ASTM D2435 fits, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoefficientOfConsolidation as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Casagrande, 1 in specimen two-way, t50 = 5 min", () => {
  const r = compute({ method: "casagrande", t_fit_min: 5, specimen_height_in: 1, drainage: "double" });
  assert.ok(near(r.tv, 0.197), "T50 = 0.197");
  assert.ok(near(r.hdr_in, 0.5), "two-way -> H/2 = 0.5 in");
  assert.ok(near(r.cv_in2_min, 0.197 * 0.25 / 5), "0.00985 in^2/min");
  assert.ok(near(r.cv_ft2_day, 0.197 * 0.25 / 5 * 10), "0.0985 ft^2/day");
  assert.ok(near(r.cv_cm2_s, 0.197 * 0.25 / 5 * 6.4516 / 60), "1.06e-3 cm^2/s");
  assert.equal(r.fit_percent, 50);
});

test("Taylor uses T90 = 0.848 at t90; one-way drainage uses the full height", () => {
  const r = compute({ method: "taylor", t_fit_min: 5, specimen_height_in: 1, drainage: "single" });
  assert.ok(near(r.tv, 0.848), "T90 = 0.848");
  assert.ok(near(r.hdr_in, 1), "one-way -> full height");
  assert.ok(near(r.cv_in2_min, 0.848 * 1 / 5), "0.848 x 1 / 5");
  assert.equal(r.fit_percent, 90);
});

test("Guards: bad method, nonpositive fit time", () => {
  assert.ok(compute({ method: "x", t_fit_min: 5, specimen_height_in: 1 }).error, "method casagrande/taylor");
  assert.ok(compute({ method: "casagrande", t_fit_min: 0, specimen_height_in: 1 }).error, "t > 0");
});
