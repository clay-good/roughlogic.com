// Reynolds number for full pipe flow: value-pin (calc-hvac.js).
//
// computeReynoldsNumberPipe is Re = V*D/nu (D in inches converted to feet),
// sorting flow into laminar (Re < 2,300), transitional (2,300-4,000), and
// turbulent (Re > 4,000). Only the generic bounds sweeps drove it; no test
// pinned the values. They are the Reynolds definition and the transition bands,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReynoldsNumberPipe } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Re = V*(D/12)/nu, with the diameter in inches converted to feet", () => {
  const r = computeReynoldsNumberPipe({ v_fps: 6, d_in: 2, nu: 1.21e-5 });
  assert.ok(near(r.re, (6 * (2 / 12)) / 1.21e-5), "Re = V D/nu");
  // 6 ft/s in a 2 in pipe at 60 F water -> ~82,600, turbulent.
  assert.ok(Math.abs(r.re - 82644.6) < 1, `~82,645, got ${r.re}`);
  assert.match(r.regime, /turbulent/);
});

test("Re scales linearly with velocity and diameter, inversely with viscosity", () => {
  const b = computeReynoldsNumberPipe({ v_fps: 6, d_in: 2, nu: 1.21e-5 });
  assert.ok(near(computeReynoldsNumberPipe({ v_fps: 12, d_in: 2, nu: 1.21e-5 }).re, 2 * b.re), "double V -> double Re");
  assert.ok(near(computeReynoldsNumberPipe({ v_fps: 6, d_in: 4, nu: 1.21e-5 }).re, 2 * b.re), "double D -> double Re");
  assert.ok(near(computeReynoldsNumberPipe({ v_fps: 6, d_in: 2, nu: 2.42e-5 }).re, b.re / 2), "double nu -> half Re");
});

test("Regime bands: laminar < 2,300, transitional 2,300-4,000, turbulent > 4,000", () => {
  // Choose nu to place Re just inside each band at V=1, D=12 in (D/12 = 1 ft), so Re = 1/nu.
  assert.match(computeReynoldsNumberPipe({ v_fps: 1, d_in: 12, nu: 1 / 2000 }).regime, /laminar/, "Re 2,000");
  assert.match(computeReynoldsNumberPipe({ v_fps: 1, d_in: 12, nu: 1 / 3000 }).regime, /transitional/, "Re 3,000");
  assert.match(computeReynoldsNumberPipe({ v_fps: 1, d_in: 12, nu: 1 / 5000 }).regime, /turbulent/, "Re 5,000");
  // Boundaries: 2,300 is not laminar (< is strict), 4,000 is still transitional (<=).
  assert.match(computeReynoldsNumberPipe({ v_fps: 1, d_in: 12, nu: 1 / 2300 }).regime, /transitional/, "2,300 -> transitional");
  assert.match(computeReynoldsNumberPipe({ v_fps: 1, d_in: 12, nu: 1 / 4000 }).regime, /transitional/, "4,000 -> transitional");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeReynoldsNumberPipe({ v_fps: 0, d_in: 2, nu: 1.21e-5 }).error, "V <= 0");
  assert.ok(computeReynoldsNumberPipe({ v_fps: 6, d_in: 0, nu: 1.21e-5 }).error, "D <= 0");
  assert.ok(computeReynoldsNumberPipe({ v_fps: 6, d_in: 2, nu: 0 }).error, "nu <= 0");
});
