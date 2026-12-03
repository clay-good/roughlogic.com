// Reaming prebore (drill) stock allowance: value-pin (calc-machining.js).
//
// computeReamingDrillAllowance: the prebore drill = reamer diameter - allowance, where the machine-reaming
//   stock allowance on the diameter runs in Machinery's Handbook bands (~0.010 under 1/4, 0.015 to 1/2,
//   0.020 to 1, 0.025 to 1-1/2, 0.030 to 2 in); a positive override replaces the band. Only the generic
//   sweeps drove it. The bands and the subtraction are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReamingDrillAllowance as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("The diameter bands: 0.2 -> 0.010, 0.5 -> 0.015, 0.75 -> 0.020, 1.25 -> 0.025, 2.0 -> 0.030", () => {
  assert.ok(near(compute({ reamer_diameter_in: 0.2 }).allowance_used_in, 0.010), "under 1/4 in");
  assert.ok(near(compute({ reamer_diameter_in: 0.5 }).allowance_used_in, 0.015), "to 1/2 in");
  assert.ok(near(compute({ reamer_diameter_in: 0.75 }).allowance_used_in, 0.020), "to 1 in");
  assert.ok(near(compute({ reamer_diameter_in: 1.25 }).allowance_used_in, 0.025), "to 1-1/2 in");
  assert.ok(near(compute({ reamer_diameter_in: 2.0 }).allowance_used_in, 0.030), "to 2 in");
});

test("drill = reamer - allowance; a positive override replaces the band", () => {
  const banded = compute({ reamer_diameter_in: 0.5, allowance_override_in: 0 });
  assert.ok(near(banded.drill_diameter_in, 0.5 - 0.015), "0.485 in");
  const over = compute({ reamer_diameter_in: 0.5, allowance_override_in: 0.008 });
  assert.ok(near(over.allowance_used_in, 0.008), "override used");
  assert.ok(near(over.drill_diameter_in, 0.5 - 0.008), "0.492 in");
});

test("Guards: non-positive reamer, negative override, allowance exceeding the reamer", () => {
  assert.ok(compute({ reamer_diameter_in: 0 }).error, "zero reamer refused");
  assert.ok(compute({ reamer_diameter_in: 0.5, allowance_override_in: -1 }).error, "negative override refused");
  assert.ok(compute({ reamer_diameter_in: 0.005, allowance_override_in: 0.5 }).error, "non-positive prebore refused");
});
