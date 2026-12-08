// Unit-conversion factors: definitional completeness (calc-cross.js).
//
// UNITS backs convertUnit across the whole site. A mutation screen
// (docs/table-mutation-screen.md) found 64 of its 79 factors held by no test.
// A wrong factor silently corrupts every conversion that uses it.
//
// These are definitional conversions (exact SI / US-customary definitions), so
// the expected factors are authored here from the definitions -- not copied
// from the code:
//   in = 0.0254 m (exact); ft = 12 in; yd = 3 ft; mi = 5280 ft;
//   areas are the length factor squared; acre = 43560 ft^2;
//   ft^3 = ft^3 (to L = x1000); gal_us = 231 in^3; qt/pt/fl_oz are gal fractions;
//   lb = 0.45359237 kg (exact); oz = lb/16; short ton = 2000 lb;
//   lbf = lb x 9.80665 (standard gravity); kip = 1000 lbf;
//   btu = 1055.05585262 J (IT); cal = 4.184 J (thermochemical); ft_lb = lbf x ft;
//   psi = lbf / in^2; hp = 550 ft_lb/s; mph = mi/h; knot = 1852 m/h.
// The temperature-dependent column units (in_h2o, mm_hg, ...) and the factors
// the code stores pre-rounded (flow) are conventions
// or approximations, not exact definitions, so they are not asserted here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { convertUnit, UNITS } from "../../calc-cross.js";

const factor = (category, unit) => convertUnit({ category, value: 1, from: unit, to: UNITS[category].base }).value;

// Exact definitional base values.
const IN = 0.0254, FT = 12 * IN, YD = 3 * FT, MI = 5280 * FT;
const LB = 0.45359237, G0 = 9.80665, LBF = LB * G0;
const GAL_US = 231 * (IN * IN * IN) * 1000; // 231 in^3, base is L (= 1e-3 m^3)

const EXACT = {
  length: { m: 1, cm: 0.01, mm: 0.001, km: 1000, in: IN, ft: FT, yd: YD, mi: MI },
  area: { "m^2": 1, "cm^2": 0.0001, "ft^2": FT * FT, "in^2": IN * IN, "yd^2": YD * YD, acre: 43560 * FT * FT, hectare: 10000 },
  volume: {
    L: 1, mL: 0.001, "m^3": 1000, "ft^3": FT * FT * FT * 1000, "in^3": IN * IN * IN * 1000,
    gal_us: GAL_US, gal_uk: 4.54609, qt_us: GAL_US / 4, pt_us: GAL_US / 8, fl_oz_us: GAL_US / 128,
    cup_us: GAL_US / 16, tbsp_us: GAL_US / 256, tsp_us: GAL_US / 768,
  },
  mass: { kg: 1, g: 0.001, lb: LB, oz: LB / 16, ton_short: 2000 * LB, tonne_metric: 1000 },
  force: { N: 1, kN: 1000, lbf: LBF, kip: 1000 * LBF },
  energy: { J: 1, kJ: 1000, kWh: 3600000, Wh: 3600, btu: 1055.05585262, cal: 4.184, kcal: 4184, ft_lb: LBF * FT },
  // mph = mi / 3600 s; ft/min (fpm, duct velocity) = ft / 60 s; knot = 1,852 m / h (international nautical mile).
  speed: { "m/s": 1, "km/h": 1000 / 3600, mph: MI / 3600, "ft/s": FT, "ft/min": FT / 60, knot: 1852 / 3600 },
};

const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

test("UNITS: every exact definitional conversion factor matches the standard", () => {
  for (const [category, units] of Object.entries(EXACT)) {
    for (const [unit, expected] of Object.entries(units)) {
      assert.ok(near(factor(category, unit), expected), `${category}.${unit}: ${factor(category, unit)} != ${expected}`);
    }
  }
});

test("UNITS: derived pressure and power factors follow their definitions", () => {
  // psi = pound-force per square inch.
  assert.ok(near(factor("pressure", "psi"), LBF / (IN * IN)), "psi");
  assert.equal(factor("pressure", "atm"), 101325, "atm");
  assert.equal(factor("pressure", "bar"), 100000, "bar");
  // hp (mechanical) = 550 ft-lbf per second.
  assert.ok(near(factor("power", "hp"), 550 * LBF * FT), "hp");
});

test("UNITS: BTU/h is the IT Btu per hour and a ton of refrigeration is exactly 12,000 BTU/h", () => {
  // Until 2026-12-08 both were stored pre-rounded (0.29307107 W and 3,516.85 W),
  // so 36,000 BTU/h converted to 3.0000024 tons and 1 ton to 11,999.99 BTU/h.
  assert.ok(near(factor("power", "btu_h"), 1055.05585262 / 3600), "btu_h");
  assert.ok(near(factor("power", "ton_refrigeration"), 12000 * 1055.05585262 / 3600), "ton_refrigeration");
  assert.equal(convertUnit({ category: "power", value: 36000, from: "btu_h", to: "ton_refrigeration" }).value, 3);
});
