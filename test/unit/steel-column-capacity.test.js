// AISC E3 column flexural buckling: value-pin (calc-steel.js).
//
// computeSteelColumnCapacity is the AISC 360-22 E3 compression strength:
// slenderness KL/r, elastic buckling stress Fe = pi^2*E/(KL/r)^2, the inelastic
// limit 4.71*sqrt(E/Fy); Fcr = 0.658^(Fy/Fe)*Fy when KL/r <= limit, else
// 0.877*Fe; Pn = Fcr*Ag. Only the generic bounds sweeps drove it; no test pinned
// the values. They are the AISC E3 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelColumnCapacity } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fy: 50, e_mod: 29000, k: 1.0, l_ft: 14, r_in: 2.01, ag: 13.3, pu: 0 };

test("Slenderness KL/r, Fe = pi^2 E/(KL/r)^2, inelastic limit 4.71 sqrt(E/Fy)", () => {
  const r = computeSteelColumnCapacity(base);
  assert.ok(near(r.slender, 1.0 * 14 * 12 / 2.01), "KL/r");
  assert.ok(Math.abs(r.slender - 83.582) < 1e-3, `~83.58, got ${r.slender}`);
  assert.ok(near(r.fe, Math.PI ** 2 * 29000 / (r.slender * r.slender)), "Fe = pi^2 E/(KL/r)^2");
  assert.ok(Math.abs(r.fe - 40.971) < 1e-2, `~40.97 ksi, got ${r.fe}`);
  assert.ok(near(r.limit, 4.71 * Math.sqrt(29000 / 50)), "limit = 4.71 sqrt(E/Fy)");
  assert.ok(Math.abs(r.limit - 113.43) < 1e-2, `~113.4, got ${r.limit}`);
});

test("Inelastic branch (KL/r <= limit): Fcr = 0.658^(Fy/Fe)*Fy; Pn = Fcr*Ag", () => {
  const r = computeSteelColumnCapacity(base);
  assert.equal(r.elastic, false, "stocky column, inelastic buckling");
  assert.ok(near(r.fcr, Math.pow(0.658, 50 / r.fe) * 50), "Fcr inelastic");
  assert.ok(Math.abs(r.fcr - 29.996) < 1e-2, `~30.0 ksi, got ${r.fcr}`);
  assert.ok(near(r.pn, r.fcr * 13.3), "Pn = Fcr Ag");
  assert.ok(Math.abs(r.pn - 398.9) < 0.3, `~399 kip, got ${r.pn}`);
  assert.ok(near(r.pa, r.pn / 1.67), "ASD Omega 1.67");
  assert.ok(near(r.phi_pn, 0.90 * r.pn), "LRFD phi 0.90");
});

test("Elastic branch (KL/r > limit): Fcr = 0.877*Fe", () => {
  const r = computeSteelColumnCapacity({ ...base, l_ft: 40 });
  assert.ok(r.slender > r.limit, "slender column");
  assert.equal(r.elastic, true, "elastic buckling");
  assert.ok(near(r.fcr, 0.877 * r.fe), "Fcr = 0.877 Fe");
});

test("Utilization is reported only when a demand is given", () => {
  assert.equal(computeSteelColumnCapacity(base).util_asd, null, "no demand -> null");
  const r = computeSteelColumnCapacity({ ...base, pu: 200 });
  assert.ok(near(r.util_asd, 200 / r.pa), "util = Pu / Pa");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelColumnCapacity({ ...base, fy: 0 }).error, "Fy <= 0");
  assert.ok(computeSteelColumnCapacity({ ...base, l_ft: 0 }).error, "L <= 0");
  assert.ok(computeSteelColumnCapacity({ ...base, r_in: 0 }).error, "r <= 0");
  assert.ok(computeSteelColumnCapacity({ ...base, ag: 0 }).error, "Ag <= 0");
});
