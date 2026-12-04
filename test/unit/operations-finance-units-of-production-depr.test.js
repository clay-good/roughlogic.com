import test from "node:test";
import assert from "node:assert/strict";
import { computeUnitsOfProductionDepr as compute } from "../../calc-operations-finance.js";

// Expected values authored from the units-of-production (activity) depreciation
// method: rate = (cost - salvage) / total_estimated_units, period charge =
// rate x period_units, and book value = max(cost - rate x accumulated_units,
// salvage). The book value can never fall below salvage, and the period charge is
// clamped so it cannot carry book value below salvage.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a $50,000 machine, $5,000 salvage, 100,000-unit life", () => {
  const r = compute({ cost_basis: 50000, salvage_value: 5000, total_units: 100000, period_units: 8000, accumulated_units: 20000 });
  assert.ok(near(r.rate, (50000 - 5000) / 100000)); // $0.45/unit
  assert.ok(near(r.period_depreciation, 0.45 * 8000)); // $3,600 for 8,000 units
  assert.ok(near(r.book_value, 50000 - 0.45 * 20000)); // $41,000 after 20,000 units
});

test("the salvage floor clamps both book value and the period charge past unit life", () => {
  // 105,000 accumulated units exceeds the 100,000-unit estimate; book must floor at salvage.
  const r = compute({ cost_basis: 50000, salvage_value: 5000, total_units: 100000, period_units: 20000, accumulated_units: 105000 });
  assert.equal(r.book_value, 5000); // floored at salvage, not 50000 - 0.45*105000 (negative-ish)
  // Before this period book value was max(50000 - 0.45*85000, 5000) = 11,750, so the
  // full 0.45*20000 = 9,000 charge would breach salvage; it is clamped to 11,750 - 5,000.
  assert.ok(near(r.period_depreciation, 11750 - 5000)); // $6,750, less than the $9,000 unclamped
  assert.ok(r.period_depreciation < 0.45 * 20000);
});
