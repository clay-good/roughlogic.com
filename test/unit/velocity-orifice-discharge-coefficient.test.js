// Orifice discharge coefficient (ISO 5167-2 Reader-Harris/Gallagher): value-pin (calc-velocity.js).
//
// computeOrificeDischargeCoefficient: the RHG equation, base = 0.5961 + 0.0261 beta^2 - 0.216 beta^8,
//   plus Reynolds, tap, downstream and small-pipe terms; flow coefficient = Cd / sqrt(1 - beta^4).
//   Authored from ISO 5167-2:2003, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOrificeDischargeCoefficient as compute } from "../../calc-velocity.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Reproduce the RHG equation from ISO 5167-2 for flange taps.
function rhg(D, d, Re) {
  const b = d / D, b4 = b ** 4;
  const L1 = 1 / D, L2 = 1 / D, M2 = 2 * L2 / (1 - b);
  const tap = (b4 / (1 - b4)) * (0.043 + 0.080 * Math.exp(-10 * L1) - 0.123 * Math.exp(-7 * L1));
  const down = -0.031 * (M2 - 0.8 * Math.pow(M2, 1.1)) * Math.pow(b, 1.3);
  const small = D < 2.8 ? 0.011 * (0.75 - b) * (2.8 - D) : 0;
  const base = 0.5961 + 0.0261 * b * b - 0.216 * Math.pow(b, 8);
  const A = Math.pow(19000 * b / Re, 0.8);
  return base + 0.000521 * Math.pow(1e6 * b / Re, 0.7) + (0.0188 + 0.0063 * A) * Math.pow(b, 3.5) * Math.pow(1e6 / Re, 0.3)
    + tap * (1 - 0.11 * A) + down + small;
}

test("beta 0.5, flange taps, Re 1e6 gives Cd ~0.603 by the RHG equation", () => {
  const r = compute({ pipe_id_in: 4, bore_in: 2, taps: "flange", reynolds_mode: "entered", reynolds_number: 1e6 });
  assert.ok(near(r.beta_ratio, 0.5));
  assert.ok(near(r.discharge_coefficient, rhg(4, 2, 1e6)), "~0.6031");
  assert.ok(near(r.flow_coefficient, r.discharge_coefficient / Math.sqrt(1 - 0.5 ** 4)), "Cd / sqrt(1-beta^4)");
  assert.equal(r.in_iso_range, true, "beta 0.5, Re 1e6 inside ISO 5167-2");
});

test("Cd approaches its infinite-Re value and falls slightly as Re rises", () => {
  const lo = compute({ pipe_id_in: 4, bore_in: 2, taps: "flange", reynolds_mode: "entered", reynolds_number: 1e5 });
  const hi = compute({ pipe_id_in: 4, bore_in: 2, taps: "flange", reynolds_mode: "entered", reynolds_number: 1e8 });
  assert.ok(lo.discharge_coefficient > hi.discharge_coefficient, "Cd falls as Re rises");
  assert.ok(near(hi.discharge_coefficient, hi.c_infinite_re, 1e-3), "near the infinite-Re value at high Re");
});
