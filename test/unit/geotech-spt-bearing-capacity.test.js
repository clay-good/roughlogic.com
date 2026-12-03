// Meyerhof SPT allowable bearing on sand: value-pin (calc-geotech.js).
//
// computeSptBearingCapacity: settlement-controlled allowable qa = N60/4 (ksf) for B <= 4 ft, else
//   (N60/6)((B+1)/B)^2, times the depth factor Kd = min(1 + 0.33 D/B, 1.33). Only the generic sweeps
//   drove it. The Meyerhof correlation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSptBearingCapacity as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("N60 20, B 6 ft, D 2 ft -> base 4.54 ksf (wide branch), Kd 1.11, qa 5.04 ksf", () => {
  const r = compute({ n60: 20, b_ft: 6, d_ft: 2 });
  assert.ok(near(r.qa_base_ksf, (20 / 6) * Math.pow((6 + 1) / 6, 2)), "(N/6)((B+1)/B)^2");
  assert.ok(near(r.qa_base_ksf, 4.537037, 1e-5), "~4.54 ksf");
  assert.ok(near(r.kd, 1 + 0.33 * 2 / 6), "1 + 0.33 D/B = 1.11");
  assert.ok(near(r.qa_ksf, r.qa_base_ksf * r.kd), "base x Kd");
  assert.equal(r.small_footing, false, "wide-footing branch");
});

test("A narrow footing uses N/4; a deep footing's Kd caps at 1.33", () => {
  const narrow = compute({ n60: 20, b_ft: 4, d_ft: 0 });
  assert.ok(near(narrow.qa_base_ksf, 20 / 4), "N/4 for B <= 4");
  assert.ok(near(narrow.kd, 1), "surface footing Kd = 1");
  const deep = compute({ n60: 20, b_ft: 6, d_ft: 20 });
  assert.ok(near(deep.kd, 1.33), "Kd capped at 1.33");
});

test("Guards: non-positive N60 or width, negative embedment", () => {
  assert.ok(compute({ n60: 0, b_ft: 6, d_ft: 2 }).error, "zero N60 refused");
  assert.ok(compute({ n60: 20, b_ft: 0, d_ft: 2 }).error, "zero width refused");
  assert.ok(compute({ n60: 20, b_ft: 6, d_ft: -1 }).error, "negative embedment refused");
});
