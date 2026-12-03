// RO recovery and concentration: value-pin (calc-water.js).
//
// computeRoRecoveryConcentration: recovery R = permeate / feed; concentrate flow = feed - permeate;
//   concentration factor CF = 1 / (1 - R); concentrate TDS ~ CF x feed TDS. Only the generic sweeps
//   drove it. The recovery, the reject flow, and the CF are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoRecoveryConcentration } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 feed, 7.5 permeate, 500 TDS -> 75% recovery, CF 4, 2,000 mg/L reject", () => {
  const r = computeRoRecoveryConcentration({ feed_gpm: 10, permeate_gpm: 7.5, feed_tds_mgl: 500 });
  assert.ok(near(r.recovery_pct, 75), "7.5 / 10");
  assert.ok(near(r.concentrate_gpm, 2.5), "10 - 7.5");
  assert.ok(near(r.concentration_factor, 4), "1 / (1 - 0.75)");
  assert.ok(near(r.concentrate_tds_mgl, 2000), "4 x 500");
});

test("Higher recovery raises the concentration factor sharply", () => {
  const r = computeRoRecoveryConcentration({ feed_gpm: 10, permeate_gpm: 9, feed_tds_mgl: 500 });
  assert.ok(near(r.recovery_pct, 90), "9 / 10");
  assert.ok(near(r.concentration_factor, 10), "1 / (1 - 0.9)");
});

test("Guards: non-positive feed/permeate, permeate not below feed", () => {
  assert.ok(computeRoRecoveryConcentration({ feed_gpm: 0, permeate_gpm: 7.5 }).error, "zero feed refused");
  assert.ok(computeRoRecoveryConcentration({ feed_gpm: 10, permeate_gpm: 0 }).error, "zero permeate refused");
  assert.ok(computeRoRecoveryConcentration({ feed_gpm: 10, permeate_gpm: 10 }).error, "recovery below 100% required");
});
