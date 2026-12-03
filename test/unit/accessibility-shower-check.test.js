// Accessible shower compartment: value-pin (calc-accessibility.js).
//
// computeAccessibleShowerCheck: 2010 ADA 608.2 has three geometries. The transfer type is 36 x 36 in
//   (an ABSOLUTE dimension, held to a 1/2 in tolerance, with a 36 in entry and 36 x 48 in clearance);
//   the standard roll-in is 30 x 60 in (60 in entry, 30 x 60 clearance); the alternate roll-in is
//   36 x 60 in (36 in entry, 30 x 60 clearance). Roll-in dimensions are minimums and either rotation
//   is the same stall. Only the generic sweeps drove it. The three geometries and the exact-vs-minimum
//   distinction are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAccessibleShowerCheck } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Transfer stall is 36 x 36 exact; a 48 x 48 'transfer' is too big and fails", () => {
  const ok = computeAccessibleShowerCheck({ shower_type: "transfer", width_in: 36, depth_in: 36, entry_width_in: 36, clearance_width_in: 36, clearance_length_in: 48 });
  assert.ok(ok.width_ok && ok.depth_ok && ok.entry_ok && ok.inside_ok, "36 x 36 within tolerance");
  assert.ok(ok.clearance_ok && ok.passes, "36 x 48 clearance");
  assert.ok(near(ok.inside_area_sf, 9), "36 x 36 / 144");
  assert.ok(near(ok.total_footprint_sf, 21), "(1296 + 1728) / 144");
  const big = computeAccessibleShowerCheck({ shower_type: "transfer", width_in: 48, depth_in: 48, entry_width_in: 36 });
  assert.ok(!big.width_ok && !big.depth_ok, "a transfer stall is an absolute 36 x 36, not a minimum");
});

test("Standard roll-in is 30 x 60 minimum; either rotation is the same stall", () => {
  const r = computeAccessibleShowerCheck({ shower_type: "standard-roll-in", width_in: 30, depth_in: 60, entry_width_in: 60, clearance_width_in: 30, clearance_length_in: 60 });
  assert.ok(r.width_ok && r.depth_ok && r.entry_ok && r.passes, "30 x 60 with a 60 in entry");
  const rot = computeAccessibleShowerCheck({ shower_type: "standard-roll-in", width_in: 60, depth_in: 30, entry_width_in: 60, clearance_width_in: 30, clearance_length_in: 60 });
  assert.ok(rot.width_ok && rot.depth_ok, "60 x 30 is the same stall rotated");
});

test("Alternate roll-in is 36 x 60 with a 36 in entry", () => {
  const r = computeAccessibleShowerCheck({ shower_type: "alternate-roll-in", width_in: 36, depth_in: 60, entry_width_in: 36, clearance_width_in: 30, clearance_length_in: 60 });
  assert.ok(r.inside_ok && r.passes);
  const narrowEntry = computeAccessibleShowerCheck({ shower_type: "alternate-roll-in", width_in: 36, depth_in: 60, entry_width_in: 30 });
  assert.ok(!narrowEntry.entry_ok && near(narrowEntry.entry_deficit_in, 6), "36 - 30");
});

test("Guards: bad type, non-positive compartment/entry", () => {
  assert.ok(computeAccessibleShowerCheck({ shower_type: "steam", width_in: 36, depth_in: 36, entry_width_in: 36 }).error, "bad type refused");
  assert.ok(computeAccessibleShowerCheck({ shower_type: "transfer", width_in: 0, depth_in: 36, entry_width_in: 36 }).error, "zero width refused");
  assert.ok(computeAccessibleShowerCheck({ shower_type: "transfer", width_in: 36, depth_in: 36, entry_width_in: 0 }).error, "zero entry refused");
});
