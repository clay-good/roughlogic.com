// Pre-harvest corn yield (yield component method): value-pin (calc-farmproduction.js).
//
// computeCornYieldEstimate: kernels/ear = rows around x kernels per row; bu/acre = ears(per 1/1000
//   acre) x kernels/ear / kernel factor (thousands of kernels per bushel) (Purdue / Iowa State
//   Extension). Only the generic sweeps drove it. The method is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCornYieldEstimate as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("32 ears, 16 rows x 35 kernels, factor 90 -> 560 kernels/ear, 199.1 bu/acre", () => {
  const r = compute({ ears_per_thousandth_acre: 32, kernel_rows_around: 16, kernels_per_row: 35, kernel_factor: 90 });
  assert.ok(near(r.kernels_per_ear, 16 * 35), "rows x kernels/row = 560");
  assert.ok(near(r.bushels_per_acre, 32 * 560 / 90), "ears x kernels/ear / factor = 199.1 bu/acre");
});

test("A smaller kernel factor (bigger kernels) raises the estimate", () => {
  const big = compute({ ears_per_thousandth_acre: 32, kernel_rows_around: 16, kernels_per_row: 35, kernel_factor: 75 });
  const avg = compute({ ears_per_thousandth_acre: 32, kernel_rows_around: 16, kernels_per_row: 35, kernel_factor: 90 });
  assert.ok(big.bushels_per_acre > avg.bushels_per_acre, "lower factor -> higher yield");
});

test("Guards: non-positive ear count, rows, kernels, factor", () => {
  assert.ok(compute({ ears_per_thousandth_acre: 0, kernel_rows_around: 16, kernels_per_row: 35, kernel_factor: 90 }).error, "zero ears refused");
  assert.ok(compute({ ears_per_thousandth_acre: 32, kernel_rows_around: 0, kernels_per_row: 35, kernel_factor: 90 }).error, "zero rows refused");
  assert.ok(compute({ ears_per_thousandth_acre: 32, kernel_rows_around: 16, kernels_per_row: 0, kernel_factor: 90 }).error, "zero kernels/row refused");
  assert.ok(compute({ ears_per_thousandth_acre: 32, kernel_rows_around: 16, kernels_per_row: 35, kernel_factor: 0 }).error, "zero factor refused");
});
