// LPP squirt head (inverse of the orifice equation): value-pin (calc-septic.js).
//
// computeSepticLppSquirtHead: h = ( Q / (19.63 Cd d^2) )^2, squirt psi = h x 0.433. The LPP
//   band is 2.5-5 ft. Authored from the orifice equation solved for head, not the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSepticLppSquirtHead as compute } from "../../calc-septic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1.275 gpm through a 1/4 in orifice at Cd 0.6 -> ~3 ft head", () => {
  const q = 19.63 * 0.6 * 0.25 * 0.25 * Math.sqrt(3); // exactly the forward 3 ft case
  const r = compute({ per_orifice_gpm: q, orifice_dia_in: 0.25, cd: 0.6 });
  const root = q / (19.63 * 0.6 * 0.25 * 0.25);
  assert.ok(near(r.squirt_ft, root * root), "( Q/(19.63 Cd d^2) )^2 ~ 3 ft");
  assert.ok(near(r.squirt_psi, root * root * 0.433), "h x 0.433 psi/ft");
  assert.equal(r.in_lpp_band, true, "3 ft is in the 2.5-5 ft LPP band");
});

test("a head above 5 ft is flagged out of the LPP band", () => {
  // Drive a larger discharge so the required head exceeds 5 ft.
  const q = 19.63 * 0.6 * 0.25 * 0.25 * Math.sqrt(6);
  const r = compute({ per_orifice_gpm: q, orifice_dia_in: 0.25, cd: 0.6 });
  assert.ok(near(r.squirt_ft, 6), "~ 6 ft");
  assert.equal(r.in_lpp_band, false);
});
