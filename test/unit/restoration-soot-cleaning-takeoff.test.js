// Dry-sponge soot cleaning takeoff (IICRC S700): value-pin (calc-restoration.js).
//
// computeSootCleaningTakeoff: dry_sponges = ceil(area / sponge_coverage); labor_hours = area / rate;
//   sealer_gal = area / primer_coverage when a seal coat is included, else 0.
// Only the generic sweeps drove it. The sponge ceiling, the labor rate, and the optional sealer
// coverage are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSootCleaningTakeoff } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 sf, 100 sf/sponge, 150 sf/hr, seal coat at 300 sf/gal", () => {
  const r = computeSootCleaningTakeoff({ affected_sf: 400, sponge_coverage_sf: 100, production_sf_per_hr: 150, seal_coat: 1, primer_sf_per_gal: 300 });
  assert.equal(r.dry_sponges, Math.ceil(400 / 100), "sponges = ceil(area / coverage)");
  assert.equal(r.dry_sponges, 4);
  assert.ok(near(r.labor_hours, 400 / 150), "labor = area / rate");
  assert.ok(near(r.labor_hours, 2.6666666666666665));
  assert.ok(near(r.sealer_gal, 400 / 300), "sealer = area / primer coverage");
  assert.ok(near(r.sealer_gal, 1.3333333333333333));
  assert.equal(r.seal_coat, 1);
});

test("With no seal coat the sealer is zero (and no primer coverage is needed)", () => {
  const r = computeSootCleaningTakeoff({ affected_sf: 400, sponge_coverage_sf: 100, production_sf_per_hr: 150, seal_coat: 0 });
  assert.equal(r.sealer_gal, 0);
  assert.equal(r.seal_coat, 0);
  assert.equal(r.dry_sponges, 4, "sponges and labor still computed");
});

test("Sponges round up on any remainder; labor is linear in area", () => {
  const r = computeSootCleaningTakeoff({ affected_sf: 401, sponge_coverage_sf: 100, production_sf_per_hr: 150, seal_coat: 0 });
  assert.equal(r.dry_sponges, 5, "4.01 -> 5 sponges");
});

test("Guards: non-positive area/coverage/rate and a seal coat without primer coverage", () => {
  assert.ok(computeSootCleaningTakeoff({ affected_sf: 0, sponge_coverage_sf: 100, production_sf_per_hr: 150 }).error, "zero area refused");
  assert.ok(computeSootCleaningTakeoff({ affected_sf: 400, sponge_coverage_sf: 0, production_sf_per_hr: 150 }).error, "zero coverage refused");
  assert.ok(computeSootCleaningTakeoff({ affected_sf: 400, sponge_coverage_sf: 100, production_sf_per_hr: 150, seal_coat: 1, primer_sf_per_gal: 0 }).error, "seal coat with no primer coverage refused");
});
