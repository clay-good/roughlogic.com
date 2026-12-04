import test from "node:test";
import assert from "node:assert/strict";
import { computeFloodCutQuantity as compute } from "../../calc-demo.js";

// Expected values authored from the flood-cut take-off: drywall area = wall run x
// (cut height / 12) x faces (2 if both sides), 4x8 sheets = ceil(area / 32),
// baseboard = the wall run, and insulation = run x (cut/12) when insulated.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 100 lf two-sided insulated flood cut at 24 in", () => {
  const r = compute({ wall_run_lf: 100, cut_height_in: 24, two_sided: true, insulated: true });
  assert.ok(near(r.drywall_ft2, 100 * (24 / 12) * 2)); // 400 ft^2
  assert.equal(r.sheets_4x8, Math.ceil(400 / 32)); // 13 sheets
  assert.equal(r.baseboard_lf, 100);
  assert.ok(near(r.insulation_ft2, 100 * (24 / 12))); // 200 ft^2 (one face)
});

test("a 50 lf one-sided uninsulated cut at 18 in", () => {
  const r = compute({ wall_run_lf: 50, cut_height_in: 18, two_sided: false, insulated: false });
  assert.ok(near(r.drywall_ft2, 50 * (18 / 12) * 1)); // 75 ft^2
  assert.equal(r.sheets_4x8, Math.ceil(75 / 32)); // 3 sheets
  assert.equal(r.insulation_ft2, 0); // not insulated
});
