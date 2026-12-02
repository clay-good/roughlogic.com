// IBC §506 allowable area with the Table 506.3.3 frontage increase: value-pin
// (calc-construction.js).
//
// computeAllowableArea returns Aa = At + NS*If (§506.2), where the frontage
// factor If is 0 unless F/P >= 0.25 on open space 20 ft or wider (§506.3.1), and
// otherwise comes from Table 506.3.3 by the qualifying-perimeter band (25/50/75%)
// and the open-space column (20/25/30+ ft). IBC 2027 reads the printed column for
// the band W falls in; IBC 2021/2024 (footnote a) interpolate across the columns.
// Only the generic bounds sweeps drove it; no test pinned the values. These
// figures are from the IBC and AWC's worked example, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAllowableArea } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example: ratio 0.50, W 30 -> If 0.50, Aa = At + NS*If", () => {
  const r = computeAllowableArea({ tabular_area: 27000, ns_area: 9000, frontage_ft: 200, perimeter_ft: 400, open_width_ft: 30, actual_area: 25000, code_edition: "2027" });
  assert.ok(near(r.ratio, 200 / 400), "F/P = 0.50");
  assert.ok(near(r.frontage_if, 0.50), "50% band, 30 ft column -> If = 0.50");
  assert.ok(near(r.allowable, 27000 + 9000 * 0.50), "Aa = 27000 + 4500 = 31500 ft^2");
  assert.equal(r.pass, true, "25000 <= 31500");
  assert.ok(near(r.margin, 31500 - 25000), "6500 ft^2 to spare");
});

test("AWC worked example: F/P 0.767, W 27 -> 0.63 (2027 printed column)", () => {
  // Perimeter 300, frontage 230 -> 0.7667; qualifies in the 75% band.
  const r = computeAllowableArea({ tabular_area: 10000, ns_area: 10000, frontage_ft: 230, perimeter_ft: 300, open_width_ft: 27, actual_area: 0, code_edition: "2027" });
  assert.ok(near(r.ratio, 230 / 300), "F/P = 0.7667, 75% band");
  assert.ok(near(r.frontage_if, 0.63), "IBC 2027 reads the 25 ft column value 0.63");
});

test("Same AWC inputs under IBC 2021 interpolate to 0.678 (footnote a)", () => {
  const r = computeAllowableArea({ tabular_area: 10000, ns_area: 10000, frontage_ft: 230, perimeter_ft: 300, open_width_ft: 27, actual_area: 0, code_edition: "2021" });
  // vals[1] + (vals[2]-vals[1])*(27-25)/5 = 0.63 + 0.12*0.4 = 0.678.
  assert.ok(near(r.frontage_if, 0.63 + (0.75 - 0.63) * (27 - 25) / 5), "interpolated to 0.678");
});

test("If = 0 when the frontage ratio is under 0.25 or the open space under 20 ft", () => {
  const lowRatio = computeAllowableArea({ tabular_area: 27000, ns_area: 9000, frontage_ft: 50, perimeter_ft: 400, open_width_ft: 30, actual_area: 0, code_edition: "2027" });
  assert.ok(near(lowRatio.ratio, 50 / 400), "F/P = 0.125 < 0.25");
  assert.ok(near(lowRatio.frontage_if, 0), "no frontage increase");
  assert.ok(near(lowRatio.allowable, 27000), "Aa = At with no increase");
  const narrow = computeAllowableArea({ tabular_area: 27000, ns_area: 9000, frontage_ft: 200, perimeter_ft: 400, open_width_ft: 15, actual_area: 0, code_edition: "2027" });
  assert.ok(near(narrow.frontage_if, 0), "open space under 20 ft gives no increase");
});

test("The 25% band at 20 ft reads 0.17 (Table 506.3.3 corner)", () => {
  // ratio exactly 0.25, W exactly 20 -> row 0, column 0.
  const r = computeAllowableArea({ tabular_area: 10000, ns_area: 10000, frontage_ft: 100, perimeter_ft: 400, open_width_ft: 20, actual_area: 0, code_edition: "2027" });
  assert.ok(near(r.ratio, 0.25), "F/P = 0.25");
  assert.ok(near(r.frontage_if, 0.17), "25% band, 20 ft column -> 0.17");
});

test("Bad edition, non-positive At/perimeter, and F > P are refused", () => {
  assert.ok(computeAllowableArea({ tabular_area: 27000, ns_area: 9000, frontage_ft: 200, perimeter_ft: 400, code_edition: "2018" }).error, "bad edition refused");
  assert.ok(computeAllowableArea({ tabular_area: 0, ns_area: 9000, frontage_ft: 200, perimeter_ft: 400 }).error, "zero At refused");
  assert.ok(computeAllowableArea({ tabular_area: 27000, ns_area: 9000, frontage_ft: 200, perimeter_ft: 0 }).error, "zero perimeter refused");
  assert.ok(computeAllowableArea({ tabular_area: 27000, ns_area: 9000, frontage_ft: 500, perimeter_ft: 400 }).error, "F > P refused");
});
