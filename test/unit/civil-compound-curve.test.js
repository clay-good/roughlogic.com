// Compound circular curve (AASHTO geometry): value-pin (calc-civil.js).
//
// computeCompoundCurve: two same-direction arcs meeting at the PCC; each semi-tangent T = R tan(delta/2),
//   arc L = R delta (rad); back tangent t1 = T1 + (T1+T2) sin(delta2)/sin(delta), forward t2 = T2 + (T1+T2)
//   sin(delta1)/sin(delta). Only the generic sweeps drove it. The geometry is authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompoundCurve as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = Math.PI / 180;

test("R1 500/30 deg into R2 800/25 deg -> T 134.0/177.4, back 294.6, fwd 367.4, 610.9 ft total", () => {
  const r = compute({ r1_ft: 500, r2_ft: 800, delta1_deg: 30, delta2_deg: 25 });
  const T1 = 500 * Math.tan(30 * rad / 2), T2 = 800 * Math.tan(25 * rad / 2), sumT = T1 + T2, sinT = Math.sin(55 * rad);
  assert.ok(near(r.arc1_tangent_ft, T1), "T1 = R1 tan(delta1/2) = 134.0 ft");
  assert.ok(near(r.arc2_tangent_ft, T2), "T2 = 177.4 ft");
  assert.ok(near(r.back_tangent_ft, T1 + sumT * Math.sin(25 * rad) / sinT), "back tangent 294.6 ft");
  assert.ok(near(r.forward_tangent_ft, T2 + sumT * Math.sin(30 * rad) / sinT), "forward tangent 367.4 ft");
  assert.ok(near(r.arc1_length_ft, 500 * 30 * rad), "L1 = R1 delta1");
  assert.ok(near(r.total_length_ft, 500 * 30 * rad + 800 * 25 * rad), "610.9 ft total");
  assert.ok(near(r.total_delta_deg, 55));
});

test("Equal radii and equal central angles reduce to the simple curve (back = forward tangent)", () => {
  const r = compute({ r1_ft: 600, r2_ft: 600, delta1_deg: 20, delta2_deg: 20 });
  assert.ok(near(r.back_tangent_ft, r.forward_tangent_ft), "symmetric vertex triangle");
});

test("Guards: non-positive radius/angle, total deflection >= 180", () => {
  assert.ok(compute({ r1_ft: 0, r2_ft: 800, delta1_deg: 30, delta2_deg: 25 }).error, "zero R1 refused");
  assert.ok(compute({ r1_ft: 500, r2_ft: 800, delta1_deg: 100, delta2_deg: 100 }).error, "total >= 180 refused");
});
