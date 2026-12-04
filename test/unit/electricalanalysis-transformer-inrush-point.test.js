// Transformer energization-inrush coordination point: value-pin (calc-electricalanalysis.js).
//
// computeTransformerInrushPoint: FLA = kVA*1000/(sqrt(3)*V) three-phase (or kVA*1000/V single-phase);
//   inrush point = multiple * FLA. Only the generic sweeps drove it. Values authored from the FLA
//   relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransformerInrushPoint as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("75 kVA, 480 V, three-phase, 12x inrush at 0.1 s", () => {
  const r = compute({ kva: 75, primary_voltage_v: 480, phase: 3, inrush_multiple: 12, duration_s: 0.1 });
  const fla = 75 * 1000 / (Math.sqrt(3) * 480);
  assert.ok(near(r.fla_a, fla), "FLA 90.2 A");
  assert.ok(near(r.inrush_point_a, 12 * fla), "inrush point 12x FLA");
  assert.ok(near(r.duration_s, 0.1));
});

test("Single-phase FLA drops the sqrt(3)", () => {
  const r = compute({ kva: 75, primary_voltage_v: 480, phase: 1, inrush_multiple: 12, duration_s: 0.1 });
  assert.ok(near(r.fla_a, 75 * 1000 / 480), "kVA*1000/V");
});

test("Guards: non-positive kVA, bad phase", () => {
  assert.ok(compute({ kva: 0, primary_voltage_v: 480, phase: 3 }).error, "zero kVA");
  assert.ok(compute({ kva: 75, primary_voltage_v: 480, phase: 2 }).error, "phase must be 1 or 3");
});
