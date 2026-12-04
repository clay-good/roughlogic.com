// Vacuum gauge to drafting lift readout (IFSTA/NWCG): value-pin (calc-firewater.js).
//
// computeVacuumLiftReading: suction head = vacuum_inHg x 1.13; ceiling = factor(33.9 - elev/1000);
//   margin = ceiling - head. Only the generic sweeps drove it. Values authored from the conversion, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVacuumLiftReading as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 in Hg at sea level, 2/3 pump factor", () => {
  const r = compute({ vacuum_inhg: 10, site_elevation_ft: 0, pump_factor: 0.667 });
  assert.ok(near(r.suction_head_ft, 10 * 1.13), "11.3 ft suction head");
  assert.ok(near(r.theoretical_ceiling_ft, 33.9), "theoretical 33.9 ft");
  assert.ok(near(r.attainable_ceiling_ft, 0.667 * 33.9), "attainable 22.6 ft");
  assert.ok(near(r.margin_ft, 0.667 * 33.9 - 11.3), "margin 11.3 ft");
  assert.equal(r.over_ceiling, false, "within the ceiling");
});

test("Guards: negative vacuum, factor out of range", () => {
  assert.ok(compute({ vacuum_inhg: -1 }).error, "non-negative vacuum");
  assert.ok(compute({ vacuum_inhg: 10, pump_factor: 0 }).error, "factor must be 0..1");
});
