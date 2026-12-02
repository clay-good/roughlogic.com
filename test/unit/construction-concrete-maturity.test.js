// ASTM C1074 concrete maturity (Nurse-Saul + Arrhenius): value-pin (calc-construction.js).
//
// computeConcreteMaturity evaluates the Nurse-Saul time-temperature factor
// M = (Ta - T0) * t over one constant-temperature interval (deg C-hr, and *1.8 for
// deg F-hr), and the Arrhenius equivalent age te = exp(-Q (1/Ta - 1/Tr)) * t with
// temperatures in kelvin. The time to a target TTF is target / (Ta - T0). Only the
// generic bounds sweeps drove it; no test pinned the values. These are the ASTM
// C1074 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteMaturity } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const fToC = (f) => (f - 32) / 1.8;

test("Example: 50 F for 168 h over a 32 F datum, Tr = 68 F", () => {
  const r = computeConcreteMaturity({ concrete_temp_f: 50, hours: 168, datum_f: 32, q_kelvin: 5000, ref_temp_f: 68, target_ttf_c: 1600 });
  assert.ok(near(r.Tc, 10), "50 F = 10 C");
  assert.ok(near(r.T0, 0), "32 F datum = 0 C");
  assert.ok(near(r.M_c, (10 - 0) * 168), "Nurse-Saul TTF = (Tc - T0) * hours = 1680 C-hr");
  assert.ok(near(r.M_f, 1680 * 1.8), "F-hr = C-hr * 1.8 = 3024");
  const af = Math.exp(-5000 * (1 / (10 + 273.15) - 1 / (20 + 273.15)));
  assert.ok(near(r.age_factor, af), "Arrhenius age factor");
  assert.ok(Math.abs(r.age_factor - 0.5475) < 0.001, `age factor ~0.547, got ${r.age_factor}`);
  assert.ok(near(r.te_hours, af * 168), "equivalent age = age factor * hours");
  assert.ok(near(r.target_hours, 1600 / (10 - 0)), "time to 1600 C-hr = target / (Tc - T0) = 160 h");
});

test("At the reference temperature the Arrhenius age factor is exactly 1", () => {
  // Ta = Tr = 68 F -> 1/Ta - 1/Tr = 0 -> exp(0) = 1 -> te = elapsed time
  const r = computeConcreteMaturity({ concrete_temp_f: 68, hours: 100, datum_f: 32, q_kelvin: 5000, ref_temp_f: 68, target_ttf_c: 0 });
  assert.ok(near(r.age_factor, 1), "age factor 1.0 at Ta = Tr");
  assert.ok(near(r.te_hours, 100), "equivalent age equals real time at the reference temperature");
});

test("The target time satisfies (Tc - T0) * target_hours = target TTF, over a raised datum", () => {
  // self-consistency with a NON-zero datum (50 F -> T0 = 10 C) so the datum is
  // actually subtracted: holding target_hours at this temperature accrues exactly
  // the target TTF, and the rate is Tc - T0, not Tc + T0.
  const r = computeConcreteMaturity({ concrete_temp_f: 86, hours: 24, datum_f: 50, q_kelvin: 5000, ref_temp_f: 68, target_ttf_c: 2000 });
  assert.ok(near(r.T0, 10), "50 F datum = 10 C");
  assert.ok(near(r.Tc, 30), "86 F = 30 C");
  assert.ok(near(r.target_hours, 2000 / (30 - 10)), "target hours = target / (Tc - T0) = 100 h");
  assert.ok(near((r.Tc - r.T0) * r.target_hours, 2000), "the field TTF at target_hours equals the target");
});

test("Hotter concrete ages faster (age factor rises with temperature)", () => {
  const cold = computeConcreteMaturity({ concrete_temp_f: 50, hours: 24, datum_f: 32, q_kelvin: 5000, ref_temp_f: 68, target_ttf_c: 0 }).age_factor;
  const hot = computeConcreteMaturity({ concrete_temp_f: 90, hours: 24, datum_f: 32, q_kelvin: 5000, ref_temp_f: 68, target_ttf_c: 0 }).age_factor;
  assert.ok(hot > cold, "a warmer cure has a larger Arrhenius age factor");
  assert.ok(cold < 1 && hot > 1, "below Tr the factor is < 1, above Tr it is > 1");
});

test("F-to-C conversion is applied to every temperature", () => {
  const r = computeConcreteMaturity({ concrete_temp_f: 59, hours: 10, datum_f: 41, q_kelvin: 5000, ref_temp_f: 68, target_ttf_c: 0 });
  assert.ok(near(r.Tc, fToC(59)), "59 F = 15 C");
  assert.ok(near(r.T0, fToC(41)), "41 F datum = 5 C");
  assert.ok(near(r.M_c, (fToC(59) - fToC(41)) * 10), "TTF uses Celsius temperatures");
});

test("At or below the datum, and an out-of-range datum, are refused", () => {
  assert.ok(computeConcreteMaturity({ concrete_temp_f: 32, hours: 24, datum_f: 32, q_kelvin: 5000, ref_temp_f: 68 }).error, "at the datum no maturity accrues");
  assert.ok(computeConcreteMaturity({ concrete_temp_f: 50, hours: 24, datum_f: 5, q_kelvin: 5000, ref_temp_f: 68 }).error, "datum below 10 F refused");
  assert.ok(computeConcreteMaturity({ concrete_temp_f: 50, hours: 0, datum_f: 32, q_kelvin: 5000, ref_temp_f: 68 }).error, "zero hours refused");
});
