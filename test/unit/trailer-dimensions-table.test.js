// Trailer / container dimensions: value + regression-guard hold (calc-trucking.js).
//
// TRAILER_DIMENSIONS_IN holds each trailer/container's interior L/W/H (in) and
// max payload (lb), used to estimate how much fits and whether a load weighs out.
// The mutation screen (docs/table-mutation-screen.md) found 18 of its 24 numbers
// held by no test. The ocean 20 ft payload was itself wrong (the pre-2005 24,000
// kg gross, ~47,500 lb payload) until a 2026-09-25 fix to the ISO 668 30,480 kg
// gross, so a weigh-out load counted ~30% too few pallets.
//
// Values are authored from the standards, not copied from the code: road-trailer
// interior lengths are the nominal trailer length x 12 in; the ocean payloads are
// the ISO 668 max gross less a typical tare. The table is exported.

import { test } from "node:test";
import assert from "node:assert/strict";

import { TRAILER_DIMENSIONS_IN as T } from "../../calc-trucking.js";

test("road-trailer interior lengths are the nominal length x 12 in", () => {
  assert.equal(T.dry_van_53.L, 53 * 12); // 636
  assert.equal(T.dry_van_48.L, 48 * 12); // 576
  assert.equal(T.pup_28.L, 28 * 12); // 336
  assert.equal(T.reefer_40.L, 40 * 12); // 480
});

test("ocean-container payloads reflect the post-2005 ISO 668 gross (not the old value)", () => {
  assert.equal(T.ocean_20.weight_max_lb, 62000);
  assert.equal(T.ocean_40.weight_max_lb, 59500);
  // Explicit guard against the old 47,500 lb (pre-2005) 20 ft payload returning.
  assert.ok(T.ocean_20.weight_max_lb >= 60000, "ocean 20 ft payload must reflect the 30,480 kg gross");
});

test("trailer dimensions are ordered and positive as expected", () => {
  // Longer trailers have longer boxes.
  assert.ok(T.dry_van_53.L > T.dry_van_48.L, "53 ft longer than 48 ft");
  assert.ok(T.dry_van_48.L > T.pup_28.L, "48 ft longer than 28 ft pup");
  // A reefer's insulated walls make it narrower and shorter inside than a dry van.
  assert.ok(T.reefer_40.W < T.dry_van_53.W, "reefer narrower than dry van");
  for (const [k, v] of Object.entries(T)) {
    assert.ok(v.L > 0 && v.W > 0 && v.H > 0 && v.weight_max_lb > 0, `${k}: a dimension or payload is not positive`);
  }
});
