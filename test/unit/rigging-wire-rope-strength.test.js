// Wire-rope minimum breaking strength and WLL (d^2 rule of thumb): value-pin (calc-rigging.js).
//
// computeWireRopeStrength: MBS (tons) = construction_factor x diameter^2 (default 46 for IPS 6x19 IWRC);
//   WLL (tons) = MBS / design_factor (5:1 typical). Only the generic sweeps drove it. The d^2 rule and the
//   design-factor division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWireRopeStrength } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/2 in IPS 6x19 (factor 46), 5:1 design factor -> MBS 11.5 tons, WLL 2.3 tons", () => {
  const r = computeWireRopeStrength({ diameter_in: 0.5, construction_factor: 46, design_factor: 5 });
  assert.ok(near(r.mbs_tons, 46 * 0.5 * 0.5), "MBS = factor x d^2");
  assert.equal(r.mbs_tons, 11.5);
  assert.ok(near(r.wll_tons, 11.5 / 5), "WLL = MBS / design factor");
  assert.equal(r.wll_tons, 2.3);
});

test("Strength grows with the SQUARE of the diameter", () => {
  const half = computeWireRopeStrength({ diameter_in: 0.5, construction_factor: 46, design_factor: 5 });
  const one = computeWireRopeStrength({ diameter_in: 1.0, construction_factor: 46, design_factor: 5 });
  assert.ok(near(one.mbs_tons / half.mbs_tons, 4), "double the diameter, four times the MBS");
});

test("A larger design factor lowers the WLL proportionally", () => {
  const df5 = computeWireRopeStrength({ diameter_in: 0.5, construction_factor: 46, design_factor: 5 });
  const df10 = computeWireRopeStrength({ diameter_in: 0.5, construction_factor: 46, design_factor: 10 });
  assert.ok(near(df10.wll_tons, df5.wll_tons / 2), "10:1 halves the WLL of 5:1");
  assert.ok(near(df10.mbs_tons, df5.mbs_tons), "MBS is unchanged by the design factor");
});

test("Guards: non-positive diameter, construction factor, design factor", () => {
  assert.ok(computeWireRopeStrength({ diameter_in: 0, construction_factor: 46, design_factor: 5 }).error, "zero diameter refused");
  assert.ok(computeWireRopeStrength({ diameter_in: 0.5, construction_factor: 0, design_factor: 5 }).error, "zero construction factor refused");
  assert.ok(computeWireRopeStrength({ diameter_in: 0.5, construction_factor: 46, design_factor: 0 }).error, "zero design factor refused");
});
