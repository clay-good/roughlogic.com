// Reineke Stand Density Index: value-pin (calc-arborist.js).
//
// computeReinekeSdi: SDI = TPA x (QMD/10)^1.605 -- Reineke's 1933 relation, the equivalent trees per acre at
//   a 10-inch QMD; percent of max = SDI / SDI_max x 100. Only the generic sweeps drove it. The exponent 1.605
//   and the 10-inch reference are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReinekeSdi as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 TPA at 10 in QMD, SDI_max 450 -> SDI 300 (QMD = reference), 66.7% of max", () => {
  const r = compute({ trees_per_acre: 300, qmd_in: 10, sdi_max: 450 });
  assert.ok(near(r.sdi, 300 * Math.pow(10 / 10, 1.605)), "at QMD 10 the (QMD/10)^1.605 factor is 1");
  assert.ok(near(r.sdi, 300), "SDI equals TPA at the 10-inch reference");
  assert.ok(near(r.percent_max, 300 / 450 * 100), "SDI / SDI_max = 66.7%");
});

test("The 1.605 exponent: a 20 in stand carries 2^1.605 x the SDI of the same TPA at 10 in", () => {
  const at10 = compute({ trees_per_acre: 100, qmd_in: 10, sdi_max: 450 }).sdi;
  const at20 = compute({ trees_per_acre: 100, qmd_in: 20, sdi_max: 450 }).sdi;
  assert.ok(near(at20 / at10, Math.pow(2, 1.605)), "(20/10)^1.605 scaling");
});

test("Guards: non-positive TPA or QMD", () => {
  assert.ok(compute({ trees_per_acre: 0, qmd_in: 10 }).error, "zero TPA refused");
  assert.ok(compute({ trees_per_acre: 300, qmd_in: 0 }).error, "zero QMD refused");
});
