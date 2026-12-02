// McLeod chip-seal design method (US DOT public procedure): value-pin (calc-construction.js).
//
// computeChipSealMcleod is the published McLeod method: average least dimension
// H = M/(1.139285 + 0.011506*FI), loose voids V = 1 - W/(62.4*G), aggregate rate
// C = 46.8*(1 - 0.4*V)*H*G*E lb/SY, and binder rate B = (2.244*H*T*V + S + A)/R
// gal/SY, with residual = B*R. Only the generic bounds sweeps drove it; no test
// pinned the values. These are the McLeod coefficients, authored from the method,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChipSealMcleod } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { median_size_in: 0.375, flakiness_index_pct: 18, loose_unit_weight_pcf: 95, bulk_specific_gravity: 2.65, wastage_factor: 1.05, traffic_factor: 0.75, surface_factor_gal_sy: 0.02, absorption_gal_sy: 0, residual_asphalt: 0.67 };

test("Example seal: ALD, voids, aggregate and binder rates by the McLeod formulas", () => {
  const r = computeChipSealMcleod(EX);
  const H = 0.375 / (1.139285 + 0.011506 * 18);
  const V = 1 - 95 / (62.4 * 2.65);
  const C = 46.8 * (1 - 0.4 * V) * H * 2.65 * 1.05;
  const B = (2.244 * H * 0.75 * V + 0.02 + 0) / 0.67;
  assert.ok(near(r.ald_in, H), "ALD = M/(1.139285 + 0.011506 FI)");
  assert.ok(Math.abs(r.ald_in - 0.2785) < 0.001, `ALD ~0.2785 in, got ${r.ald_in}`);
  assert.ok(near(r.voids, V), "voids = 1 - W/(62.4 G)");
  assert.ok(Math.abs(r.voids - 0.4255) < 0.001, `voids ~0.4255, got ${r.voids}`);
  assert.ok(near(r.aggregate_lb_sy, C), "aggregate = 46.8 (1 - 0.4 V) H G E");
  assert.ok(Math.abs(r.aggregate_lb_sy - 30.10) < 0.05, `aggregate ~30.1 lb/SY, got ${r.aggregate_lb_sy}`);
  assert.ok(near(r.binder_gal_sy, B), "binder = (2.244 H T V + S + A)/R");
  assert.ok(Math.abs(r.binder_gal_sy - 0.3276) < 0.001, `binder ~0.328 gal/SY, got ${r.binder_gal_sy}`);
});

test("Residual asphalt = binder * R (the emulsion carries water the residual drops)", () => {
  const r = computeChipSealMcleod(EX);
  assert.ok(near(r.residual_gal_sy, r.binder_gal_sy * 0.67), "residual = B * R");
  // and the residual equals the binder numerator 2.244 H T V + S + A
  const H = r.ald_in, V = r.voids;
  assert.ok(near(r.residual_gal_sy, 2.244 * H * 0.75 * V + 0.02), "residual = 2.244 H T V + S + A");
});

test("Flakiness thins the ALD: flatter stones give a smaller effective thickness", () => {
  const flat0 = computeChipSealMcleod({ ...EX, flakiness_index_pct: 0 }).ald_in;
  const flat30 = computeChipSealMcleod({ ...EX, flakiness_index_pct: 30 }).ald_in;
  assert.ok(near(flat0, 0.375 / 1.139285), "FI=0 -> ALD = M/1.139285");
  assert.ok(flat30 < flat0, "more flat particles -> smaller ALD");
});

test("Heavier traffic (lower T) wants LESS binder; the aggregate rate is unchanged", () => {
  const light = computeChipSealMcleod({ ...EX, traffic_factor: 0.85 });
  const heavy = computeChipSealMcleod({ ...EX, traffic_factor: 0.60 });
  assert.ok(heavy.binder_gal_sy < light.binder_gal_sy, "heavier traffic embeds the stone -> less binder");
  assert.ok(near(heavy.aggregate_lb_sy, light.aggregate_lb_sy), "aggregate is fixed by geometry, independent of T");
});

test("Project quantities scale the per-SY rates by the area; blank area yields nulls", () => {
  const r = computeChipSealMcleod({ ...EX, project_area_sy: 10000 });
  assert.ok(near(r.project_aggregate_tons, r.aggregate_lb_sy * 10000 / 2000), "tons = C * area / 2000");
  assert.ok(near(r.project_binder_gal, r.binder_gal_sy * 10000), "binder gal = B * area");
  const none = computeChipSealMcleod(EX);
  assert.equal(none.project_aggregate_tons, null, "no area -> null project tons");
  assert.equal(none.project_binder_gal, null, "no area -> null project binder");
});

test("Out-of-range factors and a too-heavy aggregate are refused", () => {
  assert.ok(computeChipSealMcleod({ ...EX, median_size_in: 0 }).error, "zero median size refused");
  assert.ok(computeChipSealMcleod({ ...EX, flakiness_index_pct: 120 }).error, "FI > 100 refused");
  assert.ok(computeChipSealMcleod({ ...EX, traffic_factor: 1.2 }).error, "T > 1 refused");
  assert.ok(computeChipSealMcleod({ ...EX, residual_asphalt: 0 }).error, "zero residual refused");
  // W >= 62.4*G makes voids non-positive
  assert.ok(computeChipSealMcleod({ ...EX, loose_unit_weight_pcf: 200 }).error, "W above 62.4 G -> voids out of range");
});
