// Hydronic fill pressure: value-pin (calc-plumbing.js).
//
// computeHydronicFillPressure: static head psi = height ft / 2.31 (ft of water per psi); fill pressure
//   = static + top-of-system margin. Only the generic sweeps drove it. The 2.31 ft/psi conversion and
//   the margin add are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydronicFillPressure } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 ft of height, 4 psi margin -> ~13.0 static, ~17.0 fill", () => {
  const r = computeHydronicFillPressure({ height_ft: 30, margin_psi: 4 });
  assert.ok(near(r.static_psi, 30 / 2.31), "height / 2.31");
  assert.ok(near(r.fill_psi, 30 / 2.31 + 4), "static + margin");
  assert.equal(r.top_static_psi, 4, "margin carried through");
  assert.ok(r.static_psi > 12.9 && r.static_psi < 13.0, "~13.0 psi static");
});

test("Taller systems need more fill pressure", () => {
  const a = computeHydronicFillPressure({ height_ft: 30, margin_psi: 4 });
  const b = computeHydronicFillPressure({ height_ft: 60, margin_psi: 4 });
  assert.ok(near(b.static_psi, a.static_psi * 2), "double height, double static");
});

test("Guards: non-positive height, negative margin", () => {
  assert.ok(computeHydronicFillPressure({ height_ft: 0, margin_psi: 4 }).error, "zero height refused");
  assert.ok(computeHydronicFillPressure({ height_ft: 30, margin_psi: -1 }).error, "negative margin refused");
});
