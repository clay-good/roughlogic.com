// Differential (HI) leveling: value-pin (calc-survey.js).
//
// computeDifferentialLeveling: at each setup HI = elev + BS, next elev = HI - FS; run change = sum(BS) -
//   sum(FS); misclosure = final - known close. Only the generic sweeps drove it. Values authored from the
//   height-of-instrument method, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDifferentialLeveling as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Two setups from BM 100: closes on 100 with zero misclosure", () => {
  // setup1 HI = 100+2 = 102, elev = 102-1 = 101; setup2 HI = 101+3 = 104, elev = 104-4 = 100
  const r = compute({ bm_elev: 100, bs: [2, 3], fs: [1, 4], known_close: 100 });
  assert.ok(near(r.sum_bs, 5), "sum(BS)");
  assert.ok(near(r.sum_fs, 5), "sum(FS)");
  assert.ok(near(r.final_elev, 100), "BM + sum(BS) - sum(FS)");
  assert.ok(near(r.misclosure, 0), "final - known");
  assert.ok(near(r.steps[0].hi, 102), "HI setup 1 = elev + BS");
  assert.ok(near(r.steps[1].elev, 100), "elev setup 2 = HI - FS");
});

test("Misclosure is final minus known close", () => {
  const r = compute({ bm_elev: 100, bs: [5], fs: [3], known_close: 101.5 });
  assert.ok(near(r.final_elev, 102), "100 + 5 - 3");
  assert.ok(near(r.misclosure, 0.5), "102 - 101.5");
});

test("No known close leaves misclosure null", () => {
  const r = compute({ bm_elev: 100, bs: [5], fs: [3] });
  assert.equal(r.misclosure, null);
});

test("Guards: unequal BS/FS counts, empty lists", () => {
  assert.ok(compute({ bm_elev: 100, bs: [1, 2], fs: [1] }).error, "unequal counts refused");
  assert.ok(compute({ bm_elev: 100, bs: [], fs: [] }).error, "empty refused");
});
