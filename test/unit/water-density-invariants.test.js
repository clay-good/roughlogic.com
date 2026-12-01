// Water-density table: structural invariants (calc-plumbing.js).
//
// WATER_DENSITY_F is liquid-water density (lb/ft^3) by temperature (deg F), used
// in hydraulic calcs. The mutation screen (docs/table-mutation-screen.md) found
// most of its values held by no test. Above ~39 deg F, liquid water's density
// falls monotonically as it warms, and stays in a tight physical band -- a
// required shape that pins the table without reproducing a full steam table.
// (The well-known anchor 62.43 lb/ft^3 at 40 deg F is the table's maximum.)

import { test } from "node:test";
import assert from "node:assert/strict";

import { WATER_DENSITY_F } from "../../calc-plumbing.js";

test("WATER_DENSITY_F: density falls monotonically with temperature and stays physical", () => {
  const rows = WATER_DENSITY_F;
  assert.ok(rows.length >= 2, "needs >= 2 points");
  for (let i = 0; i < rows.length; i++) {
    // Liquid water from 40 to 300 deg F is ~57 to ~62.5 lb/ft^3.
    assert.ok(rows[i].rho > 55 && rows[i].rho < 63, `rho ${rows[i].rho} at ${rows[i].F} F out of physical band`);
    if (i > 0) {
      assert.ok(rows[i].F > rows[i - 1].F, `temperature not strictly increasing at ${rows[i].F} F`);
      assert.ok(rows[i].rho < rows[i - 1].rho, `density not strictly decreasing from ${rows[i - 1].F} F (${rows[i - 1].rho}) to ${rows[i].F} F (${rows[i].rho})`);
    }
  }
  // The published maximum in this range is 62.43 lb/ft^3 near 40 deg F.
  assert.ok(Math.abs(rows[0].rho - 62.43) < 0.2, `max density ${rows[0].rho} not near 62.43 lb/ft^3`);
});
