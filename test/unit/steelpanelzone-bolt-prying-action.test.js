// AISC bolt prying action: value-pin (calc-steelpanelzone.js).
//
// computeBoltPryingAction: AISC Manual Part 9. b' = b - d/2, a' = min(a, 1.25 b) + d/2, rho = b'/a',
//   delta = 1 - dh/p. With k = 4/phi = 4/0.9 (LRFD), t_c = sqrt(k B b' / (p Fu)) is the flange thickness that
//   develops the full bolt tension B, and t_min = sqrt(k T b' / (p Fu (1 + delta alpha'))) with alpha' capped
//   at 1, and t_no_prying = sqrt(k T b' / (p Fu)). Expected values authored from the published equations, not
//   read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoltPryingAction as compute } from "../../calc-steelpanelzone.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3/4 in bolt, T = 20, B = 40 kip, LRFD prying geometry and thicknesses", () => {
  const r = compute({ tension_per_bolt_kip: 20, bolt_available_kip: 40, bolt_dia_in: 0.75, hole_dia_in: 0.8125, tributary_p_in: 3, b_in: 1.25, a_in: 1.5, flange_t_in: 0.75, fu_ksi: 65, method: "LRFD" });
  const k = 4 / 0.9, bp = 1.25 - 0.375, ap = Math.min(1.5, 1.25 * 1.25) + 0.375;
  assert.ok(near(r.b_prime_in, bp), "b' = b - d/2 = 0.875 in");
  assert.ok(near(r.a_prime_in, ap), "a' = min(a, 1.25 b) + d/2 = 1.875 in");
  assert.ok(near(r.rho, bp / ap), "rho = b'/a' = 0.4667");
  assert.ok(near(r.delta, 1 - 0.8125 / 3), "delta = 1 - dh/p = 0.7292");
  assert.ok(near(r.t_c_in, Math.sqrt(k * 40 * bp / (3 * 65))), "t_c develops full B -> 0.8932 in");
  assert.ok(near(r.t_no_prying_in, Math.sqrt(k * 20 * bp / (3 * 65))), "t to ignore prying -> 0.6316 in");
  assert.ok(near(r.t_min_in, Math.sqrt(k * 20 * bp / (3 * 65 * (1 + r.delta * r.alpha_prime_min)))), "t_min with prying");
});

test("edge distance a is capped at 1.25 b", () => {
  const r = compute({ tension_per_bolt_kip: 20, bolt_available_kip: 40, bolt_dia_in: 0.75, tributary_p_in: 3, b_in: 1.25, a_in: 3.0, flange_t_in: 0.75, fu_ksi: 65, method: "LRFD" });
  assert.equal(r.a_capped, true, "a = 3.0 exceeds 1.25 x 1.25 = 1.5625");
  assert.ok(near(r.a_prime_in, 1.25 * 1.25 + 0.375), "a' uses the capped a");
});
