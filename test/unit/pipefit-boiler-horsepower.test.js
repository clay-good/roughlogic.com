// Boiler horsepower (ABMA/ASME definitions): value-pin (calc-pipefit.js).
//
// computeBoilerHorsepower: 1 BHP = 33,475 Btu/hr gross = 34.5 lb/hr steam = 139 sq ft EDR, so BHP =
//   output/33475, steam = BHP*34.5, EDR = BHP*139. Only the generic sweeps drove it. Values authored from
//   the ABMA/ASME definitions, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoilerHorsepower as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500,000 Btu/hr gross output", () => {
  const r = compute({ output_btuhr: 500000 });
  assert.ok(near(r.boiler_hp, 500000 / 33475), "14.94 BHP");
  assert.ok(near(r.steam_lbhr, (500000 / 33475) * 34.5), "515 lb/hr from and at 212 F");
  assert.ok(near(r.edr_sqft, (500000 / 33475) * 139), "2076 sq ft EDR");
});

test("Guard: non-positive output", () => {
  assert.ok(compute({ output_btuhr: 0 }).error, "zero output");
});
