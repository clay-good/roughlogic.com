// Steam relief orifice area for a required capacity: value-pin (calc-steampressure.js).
//
// computeSteamPrvAreaForCapacity: inverting Napier's choked capacity W = 51.5 Cd A P1 gives the seat area
//   A = W / (51.5 Cd P1), to be rounded up to a standard API 526 orifice letter. The choke threshold is 0.58 P1.
//   Expected values authored from the published Napier relation, not read from the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamPrvAreaForCapacity as compute } from "../../calc-steampressure.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2,317.5 lb/hr at 100 psia inverts to the 0.5 in^2 seat", () => {
  const r = compute({ required_capacity_lb_hr: 2317.5, upstream_p_psia: 100, discharge_coeff: 0.9 });
  assert.ok(near(r.required_area_in2, 2317.5 / (51.5 * 0.9 * 100)), "A = W / (51.5 Cd P1) = 0.5 in^2");
  assert.ok(near(r.choke_threshold_psia, 0.58 * 100), "choke threshold 58 psia");
});

test("a higher upstream pressure needs less area for the same capacity", () => {
  const r = compute({ required_capacity_lb_hr: 2317.5, upstream_p_psia: 200, discharge_coeff: 0.9 });
  assert.ok(near(r.required_area_in2, 2317.5 / (51.5 * 0.9 * 200)), "area halves at double the pressure = 0.25 in^2");
});
