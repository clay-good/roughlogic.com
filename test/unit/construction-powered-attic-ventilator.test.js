// Powered attic ventilator sizing (HVI/FHA): value-pin (calc-construction.js).
//
// computePoweredAtticVentilator sizes the exhaust fan at ~0.7 CFM per square foot
// of attic floor (about 10 air changes per hour), raised ~15% (x1.15) for a dark
// or steep roof, and sizes the matching intake net free area at 1 ft^2 per 300 CFM
// (x144 for in^2). Only the generic sweeps drove it. The 0.7 default airflow, the
// 1.15 dark-roof factor, and the 300-CFM-per-ft^2 intake rule are the HVI sizing
// values, authored here from the rule of thumb, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoweredAtticVentilator } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Fan CFM = attic area x the airflow factor (0.7 default)", () => {
  const r = computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0.7, dark_roof: "no" });
  assert.ok(near(r.fan_cfm, 1500 * 0.7), "1,500 ft^2 x 0.7 = 1,050 CFM");
  assert.ok(near(r.fan_cfm, 1050), "1,050 CFM");
  assert.equal(r.dark, false, "light roof, no uplift");
});

test("The airflow factor defaults to 0.7 CFM/ft^2", () => {
  const def = computePoweredAtticVentilator({ attic_area_ft2: 1500, dark_roof: "no" });
  const explicit = computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0.7, dark_roof: "no" });
  assert.ok(near(def.fan_cfm, explicit.fan_cfm), "omitting the factor uses 0.7");
  assert.ok(near(def.fan_cfm, 1050), "1,050 CFM at the default");
});

test("A dark or steep roof raises the fan by 15% (x1.15)", () => {
  const light = computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0.7, dark_roof: "no" });
  const dark = computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0.7, dark_roof: "yes" });
  assert.ok(near(dark.fan_cfm, 1500 * 0.7 * 1.15), "dark roof = base x 1.15");
  assert.ok(near(dark.fan_cfm / light.fan_cfm, 1.15), "exactly 15% more than the light roof");
  assert.ok(near(dark.fan_cfm, 1207.5), "1,207.5 CFM");
  assert.equal(dark.dark, true, "flagged dark");
});

test("Intake net free area = fan CFM / 300, and in^2 = ft^2 x 144", () => {
  const r = computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0.7, dark_roof: "no" });
  assert.ok(near(r.intake_ft2, 1050 / 300), "1 ft^2 of intake per 300 CFM = 3.5 ft^2");
  assert.ok(near(r.intake_ft2, 3.5), "3.5 ft^2");
  assert.ok(near(r.intake_in2, 3.5 * 144), "144 in^2 per ft^2 = 504 in^2");
  assert.ok(near(r.intake_in2, 504), "504 in^2");
});

test("Everything scales linearly with the attic area", () => {
  const base = computePoweredAtticVentilator({ attic_area_ft2: 1000, cfm_per_ft2: 0.7, dark_roof: "no" });
  const dbl = computePoweredAtticVentilator({ attic_area_ft2: 2000, cfm_per_ft2: 0.7, dark_roof: "no" });
  assert.ok(near(dbl.fan_cfm, 2 * base.fan_cfm), "double area doubles the fan");
  assert.ok(near(dbl.intake_ft2, 2 * base.intake_ft2), "and doubles the intake");
});

test("A bad dark-roof flag and non-positive inputs are refused", () => {
  assert.ok(computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0.7, dark_roof: "maybe" }).error, "bad dark-roof flag refused");
  assert.ok(computePoweredAtticVentilator({ attic_area_ft2: 0, cfm_per_ft2: 0.7, dark_roof: "no" }).error, "zero area refused");
  assert.ok(computePoweredAtticVentilator({ attic_area_ft2: 1500, cfm_per_ft2: 0, dark_roof: "no" }).error, "zero airflow factor refused");
});
