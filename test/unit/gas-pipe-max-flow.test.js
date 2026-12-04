// Gas pipe maximum flow (Spitzglass low-pressure): value-pin (calc-gas.js).
//
// computeGasPipeMaxFlow: Q = 3550 sqrt(dP x D^5 / (SG x L x spitz)), spitz = 1 + 3.6/D + 0.03 D;
//   velocity = Q / areaFt2 / 60, areaFt2 = pi/4 (D/12)^2; a drop over ~41.5 in w.c. (~1.5 psi) leaves
//   the low-pressure validity range. Authored from the Spitzglass formula, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasPipeMaxFlow as compute } from "../../calc-gas.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in bore, 100 ft, 0.5 in w.c. drop, SG 0.6", () => {
  const r = compute({ drop_inwc: 0.5, id_in: 1, length_ft: 100, sg: 0.6 });
  const spitz = 1 + 3.6 / 1 + 0.03 * 1; // 4.63
  const flow = 3550 * Math.sqrt(0.5 * Math.pow(1, 5) / (0.6 * 100 * spitz));
  assert.ok(near(r.flow_cfh, flow), "~150.6 cfh");
  const areaFt2 = Math.PI / 4 * Math.pow(1 / 12, 2);
  assert.ok(near(r.velocity_fpm, flow / areaFt2 / 60), "~460 fpm");
  assert.equal(r.exceeds_low_pressure, false, "0.5 in w.c. is well within range");
});

test("a drop over ~41.5 in w.c. flags the low-pressure limit", () => {
  const r = compute({ drop_inwc: 50, id_in: 1, length_ft: 100, sg: 0.6 });
  assert.equal(r.exceeds_low_pressure, true, "50 > 41.5 in w.c.");
});
