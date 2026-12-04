// LPP orifice discharge: value-pin (calc-septic.js).
//
// computeSepticLppOrifice: per-orifice Q(gpm) = 19.63 Cd d_in^2 sqrt(h_ft) (the orifice
//   equation; Cd 0.6 gives the familiar 11.79 coefficient), total orifices = per-lateral x
//   laterals, system = per-orifice x total, squirt psi = h x 0.433. Authored from the orifice
//   equation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSepticLppOrifice as compute } from "../../calc-septic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/4 in orifice, 3 ft squirt, Cd 0.6, 20 per lateral x 4 laterals", () => {
  const r = compute({ orifice_dia_in: 0.25, squirt_ft: 3, cd: 0.6, orifices_per_lateral: 20, num_laterals: 4 });
  const perOrifice = 19.63 * 0.6 * 0.25 * 0.25 * Math.sqrt(3);
  assert.ok(near(r.per_orifice_gpm, perOrifice), "19.63 Cd d^2 sqrt(h) ~ 1.275 gpm");
  assert.equal(r.total_orifices, 80, "20 x 4");
  assert.ok(near(r.system_gpm, perOrifice * 80), "~ 102 gpm");
  assert.ok(near(r.squirt_psi, 3 * 0.433), "h x 0.433 = 1.299 psi");
});

test("a fractional lateral count is rejected", () => {
  const r = compute({ orifice_dia_in: 0.25, squirt_ft: 3, cd: 0.6, orifices_per_lateral: 20, num_laterals: 4.5 });
  assert.ok(r.error, "laterals must be a whole number");
});
