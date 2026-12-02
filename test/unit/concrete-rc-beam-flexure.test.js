// ACI 318 singly-reinforced beam flexure: value-pin (calc-concrete.js).
//
// computeRcBeamFlexure is the ACI 318-19 rectangular-beam flexural strength:
// a = As*fy/(0.85*f'c*b), Mn = As*fy*(d - a/2), with phi from the net tensile
// strain eps_t = 0.003*(d-c)/c (c = a/beta1): 0.90 tension-controlled, 0.65
// compression-controlled, linear in the transition. Only the generic bounds
// sweeps drove it; no test pinned the values. They are the ACI flexure
// equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcBeamFlexure } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fc: 4000, fy: 60000, as_in2: 3.00, b: 12, d: 21.5, mu: 200 };

test("Whitney depth a = As fy/(0.85 f'c b) and Mn = As fy (d - a/2)", () => {
  const r = computeRcBeamFlexure(base);
  assert.ok(near(r.a_in, (3.00 * 60000) / (0.85 * 4000 * 12)), "a = As fy/(0.85 f'c b)");
  assert.ok(Math.abs(r.a_in - 4.4118) < 1e-4, `a ~4.41 in, got ${r.a_in}`);
  assert.ok(near(r.mn_kipft, 3.00 * 60000 * (21.5 - r.a_in / 2) / 1000 / 12), "Mn = As fy (d-a/2)");
  assert.ok(Math.abs(r.mn_kipft - 289.41) < 0.01, `Mn ~289.4 kip-ft, got ${r.mn_kipft}`);
});

test("A lightly reinforced section is tension-controlled: eps_t high, phi = 0.90", () => {
  const r = computeRcBeamFlexure(base);
  // beta1 = 0.85 at f'c = 4000; c = a/beta1
  const c = r.a_in / 0.85;
  assert.ok(near(r.eps_t, 0.003 * (21.5 - c) / c), "net tensile strain");
  assert.ok(r.eps_t > r.tc_limit, "past the tension-controlled limit");
  assert.equal(r.tension_controlled, true, "tension-controlled");
  assert.equal(r.phi, 0.90, "phi = 0.90");
  assert.ok(near(r.phi_mn, 0.90 * r.mn_kipft), "phi Mn");
  assert.ok(near(r.util, 200 / r.phi_mn), "util = Mu / phi Mn");
});

test("A heavily reinforced section drops out of tension control, lowering phi", () => {
  const r = computeRcBeamFlexure({ ...base, as_in2: 9.0 });
  assert.equal(r.tension_controlled, false, "not tension-controlled");
  assert.ok(r.phi < 0.90, `phi reduced, got ${r.phi}`);
  assert.ok(r.phi >= 0.65 - 1e-9, "phi floored at 0.65");
});

test("A grossly over-reinforced section (c >= d) is rejected", () => {
  assert.ok(computeRcBeamFlexure({ ...base, as_in2: 20 }).error, "neutral axis below the steel");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcBeamFlexure({ ...base, fc: 0 }).error, "f'c <= 0");
  assert.ok(computeRcBeamFlexure({ ...base, as_in2: 0 }).error, "As <= 0");
  assert.ok(computeRcBeamFlexure({ ...base, b: 0 }).error, "b <= 0");
  assert.ok(computeRcBeamFlexure({ ...base, d: 0 }).error, "d <= 0");
});
