// Wood bolt-group tear-out (NDS Appendix E): value-pin (calc-construction.js).
//
// computeWoodRowGroupTearout checks a bolt group loaded parallel to grain for the
// three wood failure modes of NDS Appendix E: net-section tension Z'NT = Ft' t
// (d - n_rows Dh) (E.2-1); row tear-out Z'RTi = ni Fv' t s_critical with s_critical
// the lesser of the end distance and the in-row spacing, summed over rows (E.3-2,
// E.3-3); and group tear-out Z'GT = the two outer half-rows (here the full outer
// row) plus Ft' t on the net width between outer rows (E.4-1). The member capacity
// is the least of the applicable modes, then capped by the bolt-group capacity.
// Only the generic sweeps drove it. Every equation is the NDS Appendix E form,
// authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodRowGroupTearout } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// NDS Appendix E recompute of the worked example (3.125 t, 12 d, 3 rows 3/2/3).
const t = 3.125, d = 12, dh = 1.0625, nr = 3, ob = 3, ib = 2, end = 7, sp = 4, rs = 2.5, fv = 240, ft = 1450;
const scrit = Math.min(end, sp);
const rowRt = (n) => n * fv * t * scrit;
const zrtOuter = rowRt(ob);
const zrt = 2 * zrtOuter + (nr - 2) * rowRt(ib);
const znt = ft * t * (d - nr * dh);
const zgt = zrtOuter + ft * t * (nr - 1) * (rs - dh);

const EX = { t_in: t, d_in: d, dh_in: dh, n_rows: nr, bolts_outer_row: ob, bolts_inner_row: ib, end_dist_in: end, bolt_spacing_in: sp, row_spacing_in: rs, fv_adj_psi: fv, ft_adj_psi: ft, fastener_capacity_lb: 35040 };

test("Row tear-out: s_critical = min(end, spacing); Z'RTi = ni Fv' t s_crit summed over rows", () => {
  const r = computeWoodRowGroupTearout(EX);
  assert.ok(near(r.s_crit_in, Math.min(7, 4)), "s_critical = lesser of end (7) and spacing (4) = 4 in");
  assert.ok(near(r.z_rt_outer_lb, 3 * 240 * 3.125 * 4), "one outer row = 3 x 240 x 3.125 x 4 = 9,000 lb");
  assert.ok(near(r.z_rt_outer_lb, 9000), "9,000 lb");
  assert.ok(near(r.z_rt_lb, zrt), "Z'RT = 2 outer + 1 interior row");
  assert.ok(near(r.z_rt_lb, 24000), "24,000 lb");
});

test("Net-section tension Z'NT = Ft' t (d - n_rows Dh)", () => {
  const r = computeWoodRowGroupTearout(EX);
  assert.ok(near(r.z_nt_lb, 1450 * 3.125 * (12 - 3 * 1.0625)), "one hole deducted per row");
  assert.ok(near(r.z_nt_lb, 39931.640625), "39,932 lb");
});

test("Group tear-out Z'GT = outer row + Ft' t x net width between outer rows", () => {
  const r = computeWoodRowGroupTearout(EX);
  assert.ok(near(r.z_gt_lb, zrtOuter + 1450 * 3.125 * (3 - 1) * (2.5 - 1.0625)), "E.4-1");
  assert.ok(near(r.z_gt_lb, 22027.34375), "22,027 lb");
});

test("Member capacity is the least mode; here group tear-out governs under the bolts", () => {
  const r = computeWoodRowGroupTearout(EX);
  assert.ok(near(r.member_capacity_lb, Math.min(znt, zrt, zgt)), "least of the three modes");
  assert.ok(near(r.member_capacity_lb, 22027.34375), "group tear-out, 22,027 lb");
  assert.equal(r.member_governs, "group tear-out", "group tear-out is the wood mode");
  assert.ok(near(r.connection_capacity_lb, r.member_capacity_lb), "bolts (35,040) exceed the wood, so the wood governs");
  assert.equal(r.governs, "group tear-out", "connection limited by group tear-out");
});

test("A low bolt-group capacity caps the connection and reports the fasteners as governing", () => {
  const r = computeWoodRowGroupTearout({ ...EX, fastener_capacity_lb: 10000 });
  assert.ok(near(r.connection_capacity_lb, 10000), "capped at the 10,000 lb bolt capacity");
  assert.equal(r.governs, "the fasteners", "the bolts now govern, not the wood");
  assert.ok(near(r.member_capacity_lb, 22027.34375), "the member capacity is unchanged");
});

test("A single row has no group tear-out and bounds row tear-out by the end distance", () => {
  const r = computeWoodRowGroupTearout({ t_in: 3.125, d_in: 12, dh_in: 1.0625, n_rows: 1, bolts_outer_row: 3, end_dist_in: 7, bolt_spacing_in: 4, fv_adj_psi: 240, ft_adj_psi: 1450 });
  assert.equal(r.z_gt_lb, null, "group tear-out undefined for one row");
  assert.ok(near(r.z_rt_lb, 3 * 240 * 3.125 * Math.min(7, 4)), "row tear-out at s_critical = 4 in");
  assert.ok(near(r.z_nt_lb, 1450 * 3.125 * (12 - 1 * 1.0625)), "net section deducts one hole");
});

test("Degenerate geometry and non-positive design values are refused", () => {
  assert.ok(computeWoodRowGroupTearout({ ...EX, t_in: 0 }).error, "zero thickness refused");
  assert.ok(computeWoodRowGroupTearout({ ...EX, n_rows: 2.5 }).error, "non-integer row count refused");
  assert.ok(computeWoodRowGroupTearout({ ...EX, row_spacing_in: 1.0 }).error, "row spacing below the hole diameter refused");
  assert.ok(computeWoodRowGroupTearout({ ...EX, fv_adj_psi: 0 }).error, "zero Fv' refused");
  assert.ok(computeWoodRowGroupTearout({ ...EX, d_in: 2 }).error, "a group that does not fit the depth refused");
});
