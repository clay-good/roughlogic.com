// Lift-station outage storage and pump-and-haul: value-pin (calc-reliefwater.js).
//
// computeLiftStationOutageStorage: emergency storage by mass balance (Ten States Standards). Wet-well
//   volume = area x depth x 7.48052 gal/ft^3; full-pipe sewer storage = (pi/4)(d/12)^2 x 7.48052 per ft =
//   3 pi d^2 / 231 gal/ft; time to overflow = storage / inflow; the response (detection + travel + hookup)
//   must beat it; haul volume = outage inflow - storage, loads = ceil(haul / truck). Expected values
//   authored from that geometry and the exact 1728/231 gal/ft^3 conversion, not read from the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLiftStationOutageStorage as compute } from "../../calc-reliefwater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAL_PER_FT3 = 1728 / 231;

test("8 ft round wet well, 3 ft of storage, 1,200 ft of 8 in sewer, 100 gpm inflow", () => {
  const r = compute({ wet_well_shape: "round", wet_well_diameter_ft: 8, storage_depth_ft: 3, sewer_length_ft: 1200, sewer_diameter_in: 8, inflow_gpm: 100, detection_min: 20, travel_min: 60, hookup_min: 25, outage_hr: 8, truck_capacity_gal: 3000 });
  const wetWell = (Math.PI / 4 * 64) * 3 * GAL_PER_FT3;
  const sewer = (Math.PI / 4 * (8 / 12) ** 2) * GAL_PER_FT3 * 1200;
  const storage = wetWell + sewer;
  assert.ok(near(r.wet_well_gal, wetWell), "~ 1128 gal in the wet well");
  assert.ok(near(r.sewer_gal, sewer), "~ 3133 gal of full-pipe sewer storage");
  assert.ok(near(r.storage_gal, storage), "~ 4261 gal total");
  assert.ok(near(r.time_to_overflow_min, storage / 100), "~ 42.6 min to overflow");
  assert.ok(near(r.response_min, 20 + 60 + 25), "105 min response");
  assert.ok(near(r.margin_min, storage / 100 - 105), "~ -62.4 min: the response loses the race");
  assert.equal(r.response_wins, false);
  assert.ok(near(r.shortfall_gal, 100 * 105 - storage), "~ 6239 gal spills");
  assert.ok(near(r.haul_volume_gal, 100 * 8 * 60 - storage), "48000 gal in minus storage");
  assert.equal(r.truck_loads, 15, "ceil(43739 / 3000) = 15 vacuum-truck loads");
});

test("with no response time entered the request is rejected (would read as instant)", () => {
  assert.ok(compute({ wet_well_shape: "round", wet_well_diameter_ft: 8, storage_depth_ft: 3, inflow_gpm: 100, truck_capacity_gal: 3000 }).error);
});
