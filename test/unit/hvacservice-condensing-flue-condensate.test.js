// Condensing-appliance flue condensate rate: value-pin (calc-hvacservice.js).
//
// computeCondensingFlueCondensate: burning natural gas makes water (CH4 + 2 O2 -> CO2 + 2 H2O),
//   about 9.4 lb per therm. therms/hr = input / 100,000; water = therms x lb/therm; the drained
//   condensate = water x condensing fraction, in gallons at 8.34 lb/gal. Only the generic sweeps
//   drove it. The per-therm water and the 8.34 lb/gal conversion are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCondensingFlueCondensate } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100,000 BTU/hr, 9.4 lb/therm, 0.85 condensing -> ~9.4 lb/hr vapor, ~0.96 gph drained", () => {
  const r = computeCondensingFlueCondensate({ input_btu_hr: 100000, water_lb_per_therm: 9.4, condensing_fraction: 0.85 });
  assert.ok(near(r.water_produced_lb_hr, (100000 / 100000) * 9.4), "water = therms/hr x lb/therm");
  assert.equal(r.water_produced_lb_hr, 9.4);
  assert.ok(near(r.condensate_gph, 9.4 * 0.85 / 8.34), "gph = water x fraction / 8.34");
  assert.ok(near(r.condensate_gph, 0.9580335731414868));
});

test("A 150,000 BTU/hr boiler drains about 1.5 gph at full condensing", () => {
  const r = computeCondensingFlueCondensate({ input_btu_hr: 150000, water_lb_per_therm: 9.4, condensing_fraction: 1.0 });
  assert.ok(near(r.water_produced_lb_hr, 1.5 * 9.4), "1.5 therms/hr");
  assert.ok(near(r.condensate_gph, 1.5 * 9.4 / 8.34), "~1.69 gph fully condensed");
});

test("Condensate is linear in input and in the condensing fraction", () => {
  const base = computeCondensingFlueCondensate({ input_btu_hr: 100000, condensing_fraction: 0.8 });
  const dbl = computeCondensingFlueCondensate({ input_btu_hr: 200000, condensing_fraction: 0.8 });
  const half = computeCondensingFlueCondensate({ input_btu_hr: 100000, condensing_fraction: 0.4 });
  assert.ok(near(dbl.condensate_gph, base.condensate_gph * 2), "twice the input, twice the condensate");
  assert.ok(near(half.condensate_gph, base.condensate_gph / 2), "half the fraction, half the condensate");
});

test("Guards: non-positive input or per-therm water, fraction outside (0,1]", () => {
  assert.ok(computeCondensingFlueCondensate({ input_btu_hr: 0 }).error, "zero input refused");
  assert.ok(computeCondensingFlueCondensate({ input_btu_hr: 100000, water_lb_per_therm: 0 }).error, "zero per-therm water refused");
  assert.ok(computeCondensingFlueCondensate({ input_btu_hr: 100000, condensing_fraction: 0 }).error, "zero fraction refused");
  assert.ok(computeCondensingFlueCondensate({ input_btu_hr: 100000, condensing_fraction: 1.5 }).error, "fraction over 1 refused");
});
