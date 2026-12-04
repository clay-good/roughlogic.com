// Sprinkler obstruction three-times rule (NFPA 13): value-pin (calc-firesprinkler.js).
//
// computeSprinklerObstruction: required separation = min(3 x width, 24 in); capped when 3 x width
//   exceeds 24; deficiency = max(0, required - separation); passes when separation >= required.
//   Authored from the NFPA 13 three-times rule, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprinklerObstruction as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 in wide duct, 24 in away: the cap applies, meets it exactly", () => {
  const r = compute({ obstruction_width_in: 12, horizontal_separation_in: 24 });
  assert.ok(near(r.three_times_in, 36), "3 x 12");
  assert.ok(near(r.required_separation_in, 24), "min(36, 24) cap");
  assert.equal(r.capped, true);
  assert.ok(near(r.deficiency_in, 0));
  assert.equal(r.passes, true);
});

test("A narrow 6 in obstruction stays below the cap (required 18 in)", () => {
  const r = compute({ obstruction_width_in: 6, horizontal_separation_in: 20 });
  assert.ok(near(r.required_separation_in, 18), "3 x 6, not capped");
  assert.equal(r.capped, false);
  assert.equal(r.passes, true);
});

test("Too close fails with a deficiency", () => {
  const r = compute({ obstruction_width_in: 12, horizontal_separation_in: 18 });
  assert.ok(near(r.deficiency_in, 6), "24 - 18");
  assert.equal(r.passes, false);
});
