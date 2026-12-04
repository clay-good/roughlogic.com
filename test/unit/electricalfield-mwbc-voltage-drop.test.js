// Multiwire branch circuit voltage drop: value-pin (calc-electricalfield.js).
//
// computeMwbcVoltageDrop: shared-neutral current = |ia - ib|; leg drops vd_a = r(2 ia - ib), vd_b =
//   r(2 ib - ia); balanced = r * heavier; two-wire = 2 r * heavier. Only the generic sweeps drove it. The
//   MWBC circuit relations are authored here off the resistance the code resolves, not the code's drops.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMwbcVoltageDrop as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("#12 Cu, 100 ft, 16/8 A legs: neutral 8 A, vd_a = r(2ia-ib), vd_b = 0", () => {
  const r = compute({ awg: "12", material: "copper", one_way_length_ft: 100, load_a_amps: 16, load_b_amps: 8, source_volts: 120, temperature_C: 75 });
  const ro = r.r_ohms;
  assert.ok(near(r.neutral_amps, Math.abs(16 - 8)), "neutral carries the difference");
  assert.ok(near(r.vd_a_volts, ro * (2 * 16 - 8)), "heavier leg drop");
  assert.ok(near(r.vd_b_volts, ro * (2 * 8 - 16)), "balanced-out leg drop = 0 here");
});

test("A balanced MWBC drops half of the two-wire equivalent", () => {
  const r = compute({ awg: "12", material: "copper", one_way_length_ft: 100, load_a_amps: 16, load_b_amps: 16, source_volts: 120, temperature_C: 75 });
  assert.ok(near(r.balanced_vd, r.r_ohms * 16), "r * heavier");
  assert.ok(near(r.two_wire_vd, 2 * r.r_ohms * 16), "two-wire = 2 r * heavier");
  assert.ok(near(r.neutral_amps, 0), "balanced neutral carries nothing");
});

test("Guards: non-positive length, no load on either leg", () => {
  assert.ok(compute({ awg: "12", material: "copper", one_way_length_ft: 0, load_a_amps: 16 }).error, "zero length");
  assert.ok(compute({ awg: "12", material: "copper", one_way_length_ft: 100, load_a_amps: 0, load_b_amps: 0 }).error, "no load");
});
