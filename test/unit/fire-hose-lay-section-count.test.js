// Hose lay section count, reach and charged weight: value-pin (calc-fire.js).
//
// computeHoseLaySectionCount: lay length = map x (1 + slack); sections = ceil(lay / section length);
//   reach = sections x section length; gal/ft = pi (id/2)^2 x 12 / 231; water/section = gal/ft x
//   section length x 8.34 lb/gal; charged weight = sections x (dry + water). Authored from geometry and
//   the weight of water, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHoseLaySectionCount as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("600 ft map at 20% slack is 720 ft -> 15 sections, not the 12 the map alone says", () => {
  const r = compute({ map_distance_ft: 600, slack_fraction: 0.20, section_length_ft: 50, hose_id_in: 2.5, dry_weight_per_section_lb: 30 });
  assert.ok(near(r.lay_length_ft, 720), "600 * 1.20");
  assert.equal(r.sections, 15, "ceil(720/50)");
  assert.equal(r.sections_by_map, 12, "ceil(600/50) - undercounts by 3");
  assert.ok(near(r.actual_reach_ft, 750), "15 * 50");
});

test("2.5 in line holds 0.255 gal/ft; a 50 ft section ~106 lb of water", () => {
  const r = compute({ map_distance_ft: 600, slack_fraction: 0.20, section_length_ft: 50, hose_id_in: 2.5, dry_weight_per_section_lb: 30 });
  const gpf = Math.PI * (2.5 / 2) ** 2 * 12 / 231;
  assert.ok(near(r.gal_per_ft, gpf), "0.255 gal/ft");
  assert.ok(near(r.water_per_section_lb, gpf * 50 * 8.34), "~106.3 lb");
  assert.ok(near(r.gallons, gpf * 750), "over the actual reach");
  assert.ok(near(r.charged_weight_lb, 15 * (30 + gpf * 50 * 8.34)), "sections x (dry + water)");
  assert.equal(r.dry_weight_entered, true);
});
