// NRCS curve-number runoff depth: value-pin (calc-drainage.js).
//
// computeCurveNumberRunoff: S = 1000/CN - 10, Ia = 0.2 S, Q = (P - Ia)^2/(P - Ia + S) for P > Ia else 0;
//   volume = (Q/12) * area acre-ft. Only the generic sweeps drove it. Values authored from TR-55
//   Chapter 2, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCurveNumberRunoff as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("CN 75, P 6 in: S 3.3333, Ia 0.6667, Q 3.2821 in", () => {
  const r = compute({ rainfall_in: 6, curve_number: 75, area_acres: 10 });
  const S = 1000 / 75 - 10, Ia = 0.2 * S;
  assert.ok(near(r.retention_s_in, S), "S = 1000/CN - 10");
  assert.ok(near(r.initial_abstraction_in, Ia), "Ia = 0.2 S");
  assert.ok(near(r.runoff_in, Math.pow(6 - Ia, 2) / (6 - Ia + S)), "Q = (P-Ia)^2/(P-Ia+S)");
  assert.ok(near(r.runoff_volume_acreft, (r.runoff_in / 12) * 10), "volume = Q/12 * acres");
});

test("A storm at or below Ia produces no runoff", () => {
  const r = compute({ rainfall_in: 0.3, curve_number: 60 });
  assert.equal(r.runoff_in, 0, "P <= Ia -> Q = 0");
});

test("Guards: non-positive rainfall, CN out of range", () => {
  assert.ok(compute({ rainfall_in: 0, curve_number: 75 }).error, "zero rainfall");
  assert.ok(compute({ rainfall_in: 6, curve_number: 0 }).error, "CN 0");
  assert.ok(compute({ rainfall_in: 6, curve_number: 101 }).error, "CN > 100");
});
