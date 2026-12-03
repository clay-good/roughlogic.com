// NDS 3.8.1 tension parallel to grain: value-pin (calc-construction.js).
//
// computeWoodTensionMember gives the net area An = b*d - nh*dh*b (holes in one
// transverse line), the actual tension stress ft = T/An, the adjusted value
// Ft' = Ft*CD*CF, and the demand/capacity ratio. Only the generic sweeps drove
// it. The net-area deduction is NDS 3.8.1; the values are authored here from
// the standard, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodTensionMember } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2x6 with one 3/4 in hole matches the NDS 3.8.1 recompute", () => {
  const r = computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 5.5, dh_in: 0.75, nh: 1, ft_psi: 575, cd_f: 1.0, cf_f: 1.3 });
  assert.ok(near(r.ag_in2, 1.5 * 5.5), "Ag = b*d");
  assert.ok(near(r.ag_in2, 8.25), "Ag = 8.25 in^2");
  assert.ok(near(r.an_in2, 8.25 - 1 * 0.75 * 1.5), "An = Ag - nh*dh*b");
  assert.ok(near(r.an_in2, 7.125), "An = 7.125 in^2");
  assert.ok(near(r.ft_adj_psi, 575 * 1.0 * 1.3), "Ft' = Ft*CD*CF");
  assert.ok(near(r.ft_adj_psi, 747.5), "Ft' = 747.5 psi");
  assert.ok(near(r.ft_applied_psi, 3000 / 7.125), "ft = T/An");
  assert.ok(near(r.ft_applied_psi, 421.05263157894734), "ft = 421.05 psi");
  assert.ok(near(r.dcr, r.ft_applied_psi / r.ft_adj_psi), "DCR = ft/Ft'");
  assert.ok(near(r.dcr, 0.5632811124798626), "DCR = 0.563");
});

test("No holes: the net area equals the gross area", () => {
  const r = computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 5.5, dh_in: 0, nh: 0, ft_psi: 575 });
  assert.ok(near(r.an_in2, r.ag_in2), "An = Ag when nothing is drilled out");
  assert.ok(near(r.an_in2, 8.25), "8.25 in^2");
});

test("Each added hole in the line deducts dh*b from the section", () => {
  const one = computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 7.25, dh_in: 0.75, nh: 1, ft_psi: 575 });
  const two = computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 7.25, dh_in: 0.75, nh: 2, ft_psi: 575 });
  assert.ok(near(one.an_in2 - two.an_in2, 0.75 * 1.5), "a second hole removes another dh*b");
});

test("CD and CF multiply the reference value", () => {
  const base = computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 5.5, dh_in: 0, nh: 0, ft_psi: 575, cd_f: 1.0, cf_f: 1.0 });
  const dur = computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 5.5, dh_in: 0, nh: 0, ft_psi: 575, cd_f: 1.6, cf_f: 1.0 });
  assert.ok(near(base.ft_adj_psi, 575), "base Ft' = Ft");
  assert.ok(near(dur.ft_adj_psi, 575 * 1.6), "CD=1.6 (wind/seismic) raises Ft' proportionally");
});

test("Holes that consume the whole section, and bad inputs, are refused", () => {
  assert.ok(computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 5.5, dh_in: 5.5, nh: 1, ft_psi: 575 }).error, "a hole as deep as the member leaves no net area");
  assert.ok(computeWoodTensionMember({ t_lb: 3000, b_in: 1.5, d_in: 5.5, dh_in: 0.75, nh: 1.5, ft_psi: 575 }).error, "fractional hole count refused");
  assert.ok(computeWoodTensionMember({ t_lb: 0, b_in: 1.5, d_in: 5.5, ft_psi: 575 }).error, "zero tension refused");
});
