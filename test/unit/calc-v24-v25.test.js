// spec-v24 (conduit-bending suite, welding/metal/layout, rolling offset, audio
// electronics, and the tire-gearing / spl-distance / bend-allowance
// enhancements) and spec-v25 (surveying coordinate, traverse, curve,
// earthwork, and grading) unit tests. Pins the published constants and the
// multiplier tables so a future edit that swaps an operator or a coefficient
// fails loudly. The canonical worked example for each tile is also exercised
// by the worked-examples runner; this file adds the alternate modes, the
// multiplier-table cross-checks, the inverse round-trips, and the additive
// enhancement behavior (backward-compatible defaults).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeConduitOffset, computeConduitSaddle, computeConduit90Stub,
} from "../../calc-fab.js";
import {
  computeWeldHeatInput, computeMetalWeight, computeLayoutSquaring,
  computeBendAllowance, computeLiquidWeight, computeGypsumBoardWeight, computeConcreteWeight, computeWoodPanelWeight, computeCmuBlockWeight, computeBrickWeight, computeStoneSlabWeight, computeSteelBeamWeight, computeJoistCount,
} from "../../calc-construction.js";
import {
  computeHorizontalCurve, computeVerticalCurve, computeEarthworkEndArea, computeSlopeStakeCutFill,
} from "../../calc-civil.js";
import { computeRollingOffset } from "../../calc-cross.js";
import { computeSpeakerImpedance, computeDecibelConverter, computeAmpPowerSpl, computeSPL } from "../../calc-stage.js";
import { computeTireGearing } from "../../calc-mechanic.js";
import { computeAreaByCoordinates, computeTraverseClosure } from "../../calc-survey.js";

const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

// --- A.1 conduit-offset: the cosecant multiplier table ---
test("conduit-offset: cosecant multipliers 30/45/22.5/60 deg match the field rules", () => {
  assert.ok(near(computeConduitOffset({ offset_in: 1, angle_deg: 30 }).multiplier, 2.0));
  assert.ok(near(computeConduitOffset({ offset_in: 1, angle_deg: 45 }).multiplier, 1.41421));
  assert.ok(near(computeConduitOffset({ offset_in: 1, angle_deg: 22.5 }).multiplier, 2.61313));
  assert.ok(near(computeConduitOffset({ offset_in: 1, angle_deg: 60 }).multiplier, 1.1547));
  assert.ok(near(computeConduitOffset({ offset_in: 1, angle_deg: 10 }).multiplier, 5.7588, 1e-3));
  assert.ok("error" in computeConduitOffset({ offset_in: 0, angle_deg: 30 }));
});

// --- A.2 conduit-saddle: both presets, four-point ---
test("conduit-saddle: 60/30 preset and four-point mode stay finite", () => {
  const s = computeConduitSaddle({ mode: "three-point", depth_in: 3, preset: "60/30" });
  assert.ok(near(s.mark_spacing_in, 6.0));
  assert.ok(near(s.shrink_in, 0.75));
  assert.strictEqual(s.center_bend_deg, 60);
  const f = computeConduitSaddle({ mode: "four-point", depth_in: 2, preset: "45/22.5", width_in: 6 });
  assert.ok(Number.isFinite(f.mark_spacing_in));
  assert.ok("error" in computeConduitSaddle({ mode: "three-point", depth_in: -1, preset: "45/22.5" }));
});

// --- A.3 conduit-90-stub: back-to-back, segment, impractical flag ---
test("conduit-90-stub: segment shot count, impractical-deduct flag", () => {
  assert.strictEqual(computeConduit90Stub({ mode: "segment-90", radius_in: 10, per_shot_deg: 5 }).n_shots, 18);
  assert.ok(near(computeConduit90Stub({ mode: "segment-90", radius_in: 10, per_shot_deg: 5 }).arc_per_shot_in, 0.87266, 1e-3));
  const imp = computeConduit90Stub({ mode: "stub-up", height_in: 4, deduct_in: 6 });
  assert.strictEqual(imp.impractical, true);
  assert.ok("error" in computeConduit90Stub({ mode: "segment-90", radius_in: 0, per_shot_deg: 5 }));
});

// --- E.1 weld-heat-input: kJ/mm toggle, WPS pass/fail, eta bounds ---
test("weld-heat-input: kJ/mm conversion and WPS range flag", () => {
  const r = computeWeldHeatInput({ process: "SMAW", voltage_V: 25, current_A: 200, travel_in_min: 8, efficiency: 0.8 });
  assert.ok(near(r.heat_input_kj_mm, 30 * 0.0393701, 1e-4));
  // The WPS range is checked against the arc energy (37.5 kJ/in, ASME IX QW-409.1 / AWS D1.1), not the
  // efficiency-reduced EN 1011-1 figure (30 kJ/in): 32-40 passes, and 20-35 now fails.
  const pass = computeWeldHeatInput({ process: "SMAW", voltage_V: 25, current_A: 200, travel_in_min: 8, efficiency: 0.8, wps_min_kj_in: 32, wps_max_kj_in: 40 });
  assert.strictEqual(pass.pass, true);
  assert.strictEqual(computeWeldHeatInput({ process: "SMAW", voltage_V: 25, current_A: 200, travel_in_min: 8, efficiency: 0.8, wps_min_kj_in: 20, wps_max_kj_in: 35 }).pass, false);
  const fail = computeWeldHeatInput({ process: "SMAW", voltage_V: 25, current_A: 200, travel_in_min: 8, efficiency: 0.8, wps_min_kj_in: 5, wps_max_kj_in: 25 });
  assert.strictEqual(fail.pass, false);
  assert.ok("error" in computeWeldHeatInput({ process: "SMAW", voltage_V: 25, current_A: 200, travel_in_min: 8, efficiency: 1.5 }));
});

test("weld-heat-input: a blank efficiency takes the process k-factor; a typed one wins", () => {
  // GTAW k = 0.6 (EN 1011-1): 60 x 12 x 150 / 4 = 27,000 J/in arc energy, 16.2 kJ/in heat input.
  const gtaw = computeWeldHeatInput({ process: "GTAW", voltage_V: 12, current_A: 150, travel_in_min: 4 });
  assert.strictEqual(gtaw.efficiency_used, 0.6);
  assert.ok(near(gtaw.heat_input_kj_in, 16.2, 1e-9));
  assert.strictEqual(computeWeldHeatInput({ process: "SAW", voltage_V: 12, current_A: 150, travel_in_min: 4, efficiency: "" }).efficiency_used, 1);
  assert.strictEqual(computeWeldHeatInput({ process: "GTAW", voltage_V: 12, current_A: 150, travel_in_min: 4, efficiency: 0.7 }).efficiency_used, 0.7);
  assert.ok("error" in computeWeldHeatInput({ voltage_V: 12, current_A: 150, travel_in_min: 4 }));
});

// --- E.2 metal-weight: tube area, hex area, lb<->kg ---
test("metal-weight: tube and hex cross sections, kg round-trip", () => {
  assert.ok(near(computeMetalWeight({ shape: "round-tube", dia_in: 2, id_in: 1.5, length_in: 10, quantity: 1, density_lb_in3: 0.2836 }).cross_section_area_in2, 1.37445, 1e-4));
  assert.ok(near(computeMetalWeight({ shape: "hex-bar", width_in: 1, length_in: 10, quantity: 1, density_lb_in3: 0.2836 }).cross_section_area_in2, 0.866, 1e-3));
  const r = computeMetalWeight({ shape: "plate", width_in: 12, thickness_in: 1, length_in: 120, quantity: 1, density_lb_in3: 0.2836 });
  assert.ok(near(r.weight_total_kg, 408.384 * 0.453592, 1e-2));
  assert.ok("error" in computeMetalWeight({ shape: "plate", width_in: 12, thickness_in: 1, length_in: 120, quantity: 1, density_lb_in3: -1 }));
});

// --- E.2b liquid-weight: water density cross-check, SG scaling, internal consistency ---
test("liquid-weight: water density, specific-gravity scaling, volume-density consistency", () => {
  const w = computeLiquidWeight({ gallons: 55, specific_gravity: 1 });
  // Independent of the per-gallon constant the spec pins: water is ~62.4 lb/ft^3
  // (the standard density of water), which the gallon figure has to land on.
  assert.ok(near(w.density_pcf, 62.4, 0.05));
  // The returned pieces must hang together: total = cubic feet x density.
  assert.ok(near(w.weight_lb_total, w.cubic_feet * w.density_pcf, 1e-6));
  // Specific gravity scales the weight linearly; diesel (0.85) is lighter.
  const diesel = computeLiquidWeight({ gallons: 55, specific_gravity: 0.85 });
  assert.ok(near(diesel.weight_lb_total, w.weight_lb_total * 0.85, 1e-6));
  assert.ok("error" in computeLiquidWeight({ gallons: 0 }));
  assert.ok("error" in computeLiquidWeight({ gallons: 55, specific_gravity: 0 }));
});

// --- E.2c gypsum-board-weight: published 4x8 sheet weights, internal consistency ---
test("gypsum-board-weight: 5/8 Type X and 1/2 regular 4x8 sheet weights, consistency", () => {
  // Independent of the arithmetic: the industry-published weight of a 4x8 sheet
  // of 5/8 in Type X (2.2 lb/ft^2) is about 70 lb, and 1/2 in regular about 51.
  assert.ok(near(computeGypsumBoardWeight({ surface_weight_psf: 2.2, sheets: 1 }).weight_lb_per_sheet, 70, 1));
  assert.ok(near(computeGypsumBoardWeight({ surface_weight_psf: 1.6, sheets: 1 }).weight_lb_per_sheet, 51, 1));
  // The returned pieces hang together: total = per-sheet x sheets, area = w x l x sheets.
  const r = computeGypsumBoardWeight({ surface_weight_psf: 2.2, sheets: 10, sheet_width_ft: 4, sheet_length_ft: 8 });
  assert.ok(near(r.weight_lb_total, r.weight_lb_per_sheet * 10, 1e-9));
  assert.ok(near(r.area_ft2_total, 4 * 8 * 10, 1e-9));
  assert.ok("error" in computeGypsumBoardWeight({ surface_weight_psf: 0 }));
  assert.ok("error" in computeGypsumBoardWeight({ sheets: 1.5 }));
});

// --- E.2d concrete-weight: the 4,050 lb cubic yard, consistency, truckload flag ---
test("concrete-weight: a cubic yard of normal-weight concrete, consistency, lightweight", () => {
  // Independent of the arithmetic: a cubic yard of normal-weight concrete is the
  // widely published ~4,050 lb (27 ft^3 x ~150 lb/ft^3).
  assert.ok(near(computeConcreteWeight({ cubic_yards: 1, density_pcf: 150 }).weight_lb, 4050, 1));
  // Pieces hang together: tons = lb/2000, cubic feet = yards x 27, per-yard = 27 x unit weight.
  const r = computeConcreteWeight({ cubic_yards: 10, density_pcf: 150 });
  assert.ok(near(r.weight_tons, r.weight_lb / 2000, 1e-9));
  assert.ok(near(r.cubic_feet, 10 * 27, 1e-9));
  assert.ok(near(r.weight_per_yd3_lb, 27 * 150, 1e-9));
  // Lightweight concrete weighs proportionally less.
  assert.ok(near(computeConcreteWeight({ cubic_yards: 1, density_pcf: 110 }).weight_lb, 2970, 1e-9));
  assert.ok("error" in computeConcreteWeight({ cubic_yards: 0 }));
  assert.ok("error" in computeConcreteWeight({ cubic_yards: 1, density_pcf: 400 }));
});

// --- E.2e wood-panel-weight: published 4x8 plywood/OSB sheet weights, consistency ---
test("wood-panel-weight: a 3/4 in plywood sheet, OSB, half-inch, consistency", () => {
  // Independent of the arithmetic: a 4x8 sheet of 23/32 in softwood plywood at
  // ~36 lb/ft^3 is about 69 lb, within range of APA's widely published ~70 lb.
  assert.ok(near(computeWoodPanelWeight({ thickness_in: 0.71875, density_pcf: 36 }).weight_lb_per_sheet, 69, 1));
  // A 23/32 in OSB sheet at ~42 lb/ft^3 is heavier, about 80 lb.
  assert.ok(near(computeWoodPanelWeight({ thickness_in: 0.71875, density_pcf: 42 }).weight_lb_per_sheet, 80.5, 1));
  // Half-inch plywood: half the thickness is about half the 3/4 in weight.
  assert.ok(near(computeWoodPanelWeight({ thickness_in: 0.5, density_pcf: 36 }).weight_lb_per_sheet, 48, 1));
  // Pieces hang together: surface weight = thickness/12 x density; per-sheet = area x surface; total = per-sheet x sheets.
  const r = computeWoodPanelWeight({ thickness_in: 0.71875, density_pcf: 36, sheets: 50, sheet_width_ft: 4, sheet_length_ft: 8 });
  assert.ok(near(r.surface_weight_psf, (0.71875 / 12) * 36, 1e-9));
  assert.ok(near(r.weight_lb_per_sheet, 32 * r.surface_weight_psf, 1e-9));
  assert.ok(near(r.weight_lb_total, 50 * r.weight_lb_per_sheet, 1e-9));
  assert.ok(near(r.area_ft2_total, 50 * 32, 1e-9));
  assert.ok("error" in computeWoodPanelWeight({ thickness_in: 0 }));
  assert.ok("error" in computeWoodPanelWeight({ density_pcf: 0 }));
  assert.ok("error" in computeWoodPanelWeight({ density_pcf: 100 }));
  assert.ok("error" in computeWoodPanelWeight({ sheets: 1.5 }));
});

// --- E.2f cmu-block-weight: published CMU unit weights, ASTM C90 dims, consistency ---
test("cmu-block-weight: normal/medium/light 8x8x16, solid, 12 in, consistency", () => {
  // Independent of the arithmetic: a normal-weight hollow 8x8x16 unit (135 lb/ft^3,
  // ~53% net area) is the widely published ~38 lb.
  assert.ok(near(computeCmuBlockWeight().weight_lb_per_block, 37.6, 1));
  // Lightweight (103) and medium (115) units fall below it.
  assert.ok(near(computeCmuBlockWeight({ density_pcf: 103 }).weight_lb_per_block, 28.7, 1));
  assert.ok(near(computeCmuBlockWeight({ density_pcf: 115 }).weight_lb_per_block, 32, 1));
  // A solid normal-weight 8x8x16 is about 71 lb; a 12 in normal-weight unit about 57 lb.
  assert.ok(near(computeCmuBlockWeight({ percent_solid: 100 }).weight_lb_per_block, 71, 1));
  assert.ok(near(computeCmuBlockWeight({ nominal_width_in: 12 }).weight_lb_per_block, 57.3, 1));
  // ASTM C90: specified size is nominal minus the 3/8 in mortar joint.
  const d = computeCmuBlockWeight();
  assert.ok(near(d.length_in, 15.625, 1e-9) && near(d.height_in, 7.625, 1e-9) && near(d.width_in, 7.625, 1e-9));
  // Pieces hang together: gross = product of actual dims /12; per block = gross x solid x density; total = per block x count.
  const r = computeCmuBlockWeight({ count: 90 });
  assert.ok(near(r.gross_ft3, (15.625 / 12) * (7.625 / 12) * (7.625 / 12), 1e-9));
  assert.ok(near(r.weight_lb_per_block, r.gross_ft3 * 0.53 * 135, 1e-9));
  assert.ok(near(r.weight_lb_total, 90 * r.weight_lb_per_block, 1e-9));
  assert.ok("error" in computeCmuBlockWeight({ nominal_length_in: 0 }));
  assert.ok("error" in computeCmuBlockWeight({ percent_solid: 0 }));
  assert.ok("error" in computeCmuBlockWeight({ percent_solid: 120 }));
  assert.ok("error" in computeCmuBlockWeight({ density_pcf: 0 }));
  assert.ok("error" in computeCmuBlockWeight({ density_pcf: 300 }));
  assert.ok("error" in computeCmuBlockWeight({ count: 1.5 }));
  assert.ok("error" in computeCmuBlockWeight({ nominal_width_in: 0.25 }));
});

// --- E.2g brick-weight: the widely cited ~4.5 lb modular brick, coring, consistency ---
test("brick-weight: solid modular, cored face, pallet, larger unit, consistency", () => {
  // Independent of the arithmetic: a solid modular brick (3-5/8 x 2-1/4 x 7-5/8 in)
  // at 125 lb/ft^3 is the widely cited ~4.5 lb.
  assert.ok(near(computeBrickWeight().weight_lb_per_brick, 4.5, 0.1));
  // Coring a face brick to 80% net area drops it to about 3.6 lb.
  assert.ok(near(computeBrickWeight({ percent_solid: 80 }).weight_lb_per_brick, 3.6, 0.1));
  // A taller queen brick (2-3/4 in) is heavier, about 5.5 lb.
  assert.ok(near(computeBrickWeight({ height_in: 2.75 }).weight_lb_per_brick, 5.5, 0.1));
  // Pieces hang together: volume = product of dims /12 x solid; per brick = volume x density; total = per brick x count.
  const r = computeBrickWeight({ count: 500 });
  assert.ok(near(r.volume_ft3, (7.625 / 12) * (3.625 / 12) * (2.25 / 12) * 1, 1e-9));
  assert.ok(near(r.weight_lb_per_brick, r.volume_ft3 * 125, 1e-9));
  assert.ok(near(r.weight_lb_total, 500 * r.weight_lb_per_brick, 1e-6));
  assert.ok(r.weight_lb_total > 2000); // a pallet of 500 is well over a ton
  assert.ok("error" in computeBrickWeight({ length_in: 0 }));
  assert.ok("error" in computeBrickWeight({ width_in: -1 }));
  assert.ok("error" in computeBrickWeight({ height_in: 25 }));
  assert.ok("error" in computeBrickWeight({ percent_solid: 0 }));
  assert.ok("error" in computeBrickWeight({ percent_solid: 101 }));
  assert.ok("error" in computeBrickWeight({ density_pcf: 0 }));
  assert.ok("error" in computeBrickWeight({ density_pcf: 201 }));
  assert.ok("error" in computeBrickWeight({ count: 2.5 }));
});

// --- E.2h stone-slab-weight: metric cross-check, thickness and stone, consistency ---
test("stone-slab-weight: 3 cm granite per square foot, 2 cm, quartz, consistency", () => {
  // Independent of the inch arithmetic: 3 cm granite at 2,723 kg/m^3 (170 lb/ft^3)
  // is 0.03 m x 2723 = 81.7 kg/m^2; 1 kg/m^2 = 0.204816 lb/ft^2 -> about 16.7 lb/ft^2
  // (3 cm = 1.181 in, the field takes the rounded 1.18).
  assert.ok(near(computeStoneSlabWeight().surface_weight_psf, 0.03 * 2723 * 0.204816, 0.05));
  // A 2 cm top is about two thirds as heavy per square foot.
  assert.ok(near(computeStoneSlabWeight({ thickness_in: 0.79 }).surface_weight_psf, 11.19, 0.01));
  // Pieces hang together: area x psf = per piece; per piece x count = total.
  const r = computeStoneSlabWeight({ length_in: 96, width_in: 25.5, density_pcf: 150, count: 2 });
  assert.ok(near(r.area_ft2, 17, 1e-9));
  assert.ok(near(r.weight_lb_per_piece, r.area_ft2 * r.surface_weight_psf, 1e-9));
  assert.ok(near(r.volume_ft3 * 150, r.weight_lb_per_piece, 1e-9));
  assert.ok(near(r.weight_lb_total, 2 * r.weight_lb_per_piece, 1e-9));
  assert.ok("error" in computeStoneSlabWeight({ length_in: 0 }));
  assert.ok("error" in computeStoneSlabWeight({ thickness_in: 13 }));
  assert.ok("error" in computeStoneSlabWeight({ density_pcf: 251 }));
  assert.ok("error" in computeStoneSlabWeight({ count: 1.5 }));
});

// --- spec-v2059 steel-beam-weight: nominal lb/ft from the designation ---
test("spec-v2059: a W-shape weighs its designation's lb/ft times its length", () => {
  // Independent of the designation: weight per foot = section area x steel
  // density. AISC lists W8x18 at A = 5.26 in^2 and W12x26 at 7.65 in^2; steel
  // is 490 lb/ft^3, so 5.26/144 x 490 = 17.9 and 7.65/144 x 490 = 26.0 lb/ft.
  assert.ok(near(computeSteelBeamWeight({ nominal_lb_per_ft: 18, length_ft: 1 }).weight_lb_total, 5.26 / 144 * 490, 0.3));
  assert.ok(near(computeSteelBeamWeight({ nominal_lb_per_ft: 26, length_ft: 1 }).weight_lb_total, 7.65 / 144 * 490, 0.3));
  // 20 ft of W8x18 is 360 lb; four 30 ft W12x26 are 3,120 lb, 1.56 tons.
  assert.equal(computeSteelBeamWeight({ nominal_lb_per_ft: 18, length_ft: 20 }).weight_lb_total, 360);
  const r = computeSteelBeamWeight({ nominal_lb_per_ft: 26, length_ft: 30, count: 4 });
  assert.equal(r.weight_lb_per_piece, 780);
  assert.equal(r.weight_lb_total, 3120);
  assert.ok(near(r.weight_tons, 1.56, 1e-9));
  for (const bad of [{ nominal_lb_per_ft: 0 }, { nominal_lb_per_ft: 1001 }, { length_ft: 0 }, { length_ft: 201 }, { count: 0 }, { count: 1.5 }]) {
    assert.ok("error" in computeSteelBeamWeight({ nominal_lb_per_ft: 18, length_ft: 20, ...bad }), JSON.stringify(bad));
  }
});

// --- E.2i joist-count: spaces-plus-one layout, stock length, rim ---
test("joist-count: 16 in and 24 in layouts, stock rounding, extras, last space", () => {
  // Authored from the layout rule, not the code: 16 ft = 192 in; /16 = 12 spaces -> 13 joists.
  const r = computeJoistCount({ run_ft: 16, span_ft: 12, spacing_in: 16 });
  assert.equal(r.joists, 13);
  assert.equal(r.order_length_ft, 12);
  assert.equal(r.rim_lf, 32);
  assert.equal(r.last_space_in, 16);
  // 24 in o.c.: 192 / 24 = 8 spaces -> 9 joists.
  assert.equal(computeJoistCount({ run_ft: 16, spacing_in: 24 }).joists, 9);
  // A run that does not divide: 10 ft at 16 in = 7.5 -> 8 spaces, 9 joists, last space 120 - 7 x 16 = 8 in.
  const odd = computeJoistCount({ run_ft: 10, spacing_in: 16 });
  assert.equal(odd.joists, 9);
  assert.equal(odd.last_space_in, 8);
  // Stock length rounds the span up to the next even foot, 8 ft minimum.
  assert.equal(computeJoistCount({ span_ft: 13 }).order_length_ft, 14);
  assert.equal(computeJoistCount({ span_ft: 5 }).order_length_ft, 8);
  assert.equal(computeJoistCount({ extra_joists: 2 }).joists, 15);
  for (const bad of [{ run_ft: 0 }, { span_ft: 41 }, { spacing_in: 0 }, { spacing_in: 49 }, { extra_joists: 1.5 }]) {
    assert.ok("error" in computeJoistCount(bad), JSON.stringify(bad));
  }
});

// --- E.3 layout-squaring: check-square mode ---
test("layout-squaring: check-square out-of-square and 12-16-20 triple", () => {
  assert.strictEqual(computeLayoutSquaring({ mode: "find-diagonal", side_a: 12, side_b: 16 }).ideal_diagonal, 20);
  const sq = computeLayoutSquaring({ mode: "check-square", side_a: 3, side_b: 4, diag1: 5, diag2: 5 });
  assert.strictEqual(sq.out_of_square, 0);
  const off = computeLayoutSquaring({ mode: "check-square", side_a: 3, side_b: 4, diag1: 5.2, diag2: 5 });
  assert.ok(near(off.out_of_square, 0.2));
  assert.ok("error" in computeLayoutSquaring({ mode: "find-diagonal", side_a: -1, side_b: 4 }));
});

// --- v25 E.1 horizontal-curve: degree mode + external + PC/PT ---
test("horizontal-curve: degree-definition mode and PC/PT stationing", () => {
  const r = computeHorizontalCurve({ mode: "degree", degree_of_curve: 5.72958, delta_deg: 30, pi_station_ft: 5000 });
  assert.ok(near(r.radius_ft, 1000, 0.5));
  assert.ok(near(r.external_ft, 35.276, 1e-2));
  assert.ok(near(r.pt_station_ft - r.pc_station_ft, r.curve_length_ft, 1e-6));
  assert.ok("error" in computeHorizontalCurve({ mode: "radius", radius_ft: 1000, delta_deg: 200 }));
});

// --- v25 E.2 vertical-curve: BVC/EVC + straight-grade degenerate ---
test("vertical-curve: BVC/EVC elevations and equal-grade straight path", () => {
  const r = computeVerticalCurve({ g1_pct: 3, g2_pct: -2, length_ft: 400, pvi_station_ft: 5000, pvi_elevation_ft: 100 });
  assert.ok(near(r.bvc_elev_ft, 94, 1e-6));
  assert.ok(near(r.evc_elev_ft, 96, 1e-6));
  assert.strictEqual(r.turning_type, "crest");
  const flat = computeVerticalCurve({ g1_pct: 2, g2_pct: 2, length_ft: 400, pvi_station_ft: 5000, pvi_elevation_ft: 100 });
  assert.strictEqual(flat.turning_station_ft, null);
  assert.ok("error" in computeVerticalCurve({ g1_pct: 3, g2_pct: -2, length_ft: 0, pvi_station_ft: 5000, pvi_elevation_ft: 100 }));
});

// --- v25 E.3 earthwork: prismoidal + swell factor + yd3 ---
test("earthwork-end-area: prismoidal equals end-area for a linear section; swell factor", () => {
  const r = computeEarthworkEndArea({ areas: [100, 100], interval_ft: 100, mid_area_ft2: 100 });
  assert.strictEqual(r.prismoidal_ft3, 10000);
  assert.ok(near(r.total_yd3, 370.3704, 1e-3));
  const adj = computeEarthworkEndArea({ areas: [100, 100], interval_ft: 100, swell_shrink_factor: 1.25 });
  assert.strictEqual(adj.adjusted_ft3, 12500);
  assert.ok("error" in computeEarthworkEndArea({ areas: [100], interval_ft: 100 }));
});

// 2026-11-16: the End areas box is a comma-separated list. Its schema said
// "number", so a typed question "end areas 100,100" filled the single value
// 100100. It is advertised as text now, and the compute takes the same text the
// page's box holds.
test("earthwork-end-area: the areas list is text, and the compute reads it", async () => {
  const { default: S } = await import("../fixtures/bespoke-schemas.js").then((m) => ({ default: Object.values(m)[0] }));
  assert.strictEqual(S["earthwork-end-area"].inputs.find((i) => i.key === "areas").kind, "text");
  assert.strictEqual(computeEarthworkEndArea({ areas: "100, 120, 80", interval_ft: 100 }).total_ft3, 21000);
  assert.ok("error" in computeEarthworkEndArea({ areas: "100100", interval_ft: 100 }));
});

// --- v25 E.4 slope-stake: fill direction + on-grade ---
test("slope-stake-cut-fill: fill case and on-grade zero", () => {
  const fill = computeSlopeStakeCutFill({ existing_elev_ft: 98, design_elev_ft: 100, slope_ratio_h: 2, offset_at_hinge_ft: 0 });
  assert.strictEqual(fill.which, "fill");
  assert.strictEqual(fill.catch_offset_ft, 4);
  const on = computeSlopeStakeCutFill({ existing_elev_ft: 100, design_elev_ft: 100, slope_ratio_h: 2 });
  assert.strictEqual(on.which, "on grade");
  assert.strictEqual(on.magnitude_ft, 0);
  assert.ok("error" in computeSlopeStakeCutFill({ existing_elev_ft: 100, design_elev_ft: 99, slope_ratio_h: 0 }));
});

// --- G.1 rolling-offset: multiplier table + degenerate ---
test("rolling-offset: cosecant table and run advance", () => {
  assert.ok(near(computeRollingOffset({ rise_in: 0, roll_in: 1, angle_deg: 22.5 }).multiplier, 2.61313));
  assert.ok(near(computeRollingOffset({ rise_in: 0, roll_in: 1, angle_deg: 11.25 }).multiplier, 5.12583, 1e-3));
  const r = computeRollingOffset({ rise_in: 12, roll_in: 9, angle_deg: 45 });
  assert.ok(near(r.travel_in, 21.2132));
  assert.ok(near(r.run_advance_in, 15));
  assert.ok("error" in computeRollingOffset({ rise_in: 12, roll_in: 9, angle_deg: 90 }));
});

// --- N.1 speaker-impedance: series + below-min flag ---
test("speaker-impedance: series sum, parallel split, below-amp-min verdict", () => {
  assert.strictEqual(computeSpeakerImpedance({ topology: "series", z_ohm: 8, count: 2 }).z_total_ohm, 16);
  assert.strictEqual(computeSpeakerImpedance({ topology: "parallel", z_ohm: 8, count: 4, amp_min_ohm: 4 }).safe, false);
  assert.strictEqual(computeSpeakerImpedance({ topology: "parallel", z_ohm: 8, count: 2, amp_min_ohm: 4 }).safe, true);
  assert.ok("error" in computeSpeakerImpedance({ topology: "series", z_ohm: 8, count: 0 }));
});

// --- N.2 decibel-converter: 20log voltage, dBu reference, combine ---
test("decibel-converter: voltage 20log, dBu back-solve, incoherent combine", () => {
  assert.ok(near(computeDecibelConverter({ mode: "voltage-ratio", v1: 1, v2: 2 }).db, 6.0206));
  assert.ok(near(computeDecibelConverter({ mode: "reference-level", level_db: 4, ref_type: "dBu" }).linear_value, 1.2283, 1e-3));
  assert.ok(near(computeDecibelConverter({ mode: "combine", levels: [90, 90] }).db, 93.0103));
  assert.ok("error" in computeDecibelConverter({ mode: "voltage-ratio", v1: 1, v2: 0 }));
});

// --- N.3 amp-power-spl: +3 dB doubling + inverse round-trip ---
test("amp-power-spl: power doubling gives +3 dB; inverse round-trips", () => {
  assert.ok(near(computeAmpPowerSpl({ sensitivity_db: 90, power_w: 200, distance_m: 1 }).spl_db, 113.0103));
  const inv = computeAmpPowerSpl({ sensitivity_db: 90, power_w: 100, distance_m: 1, target_spl_db: 110 });
  assert.ok(near(inv.power_for_target_w, 100, 1e-6));
  assert.ok("error" in computeAmpPowerSpl({ sensitivity_db: 90, power_w: 0, distance_m: 1 }));
});

// --- P.1 area-by-coordinates: winding flip + triangle ---
test("area-by-coordinates: winding sign and 3-4-5 triangle area", () => {
  const ccw = computeAreaByCoordinates({ points: [{ n: 0, e: 0 }, { n: 0, e: 100 }, { n: 100, e: 100 }, { n: 100, e: 0 }] });
  const cw = computeAreaByCoordinates({ points: [{ n: 0, e: 0 }, { n: 100, e: 0 }, { n: 100, e: 100 }, { n: 0, e: 100 }] });
  assert.strictEqual(ccw.area_ft2, cw.area_ft2);
  assert.notStrictEqual(ccw.winding, cw.winding);
  assert.strictEqual(computeAreaByCoordinates({ points: [{ n: 0, e: 0 }, { n: 0, e: 4 }, { n: 3, e: 0 }] }).area_ft2, 6);
  assert.ok("error" in computeAreaByCoordinates({ points: [{ n: 0, e: 0 }, { n: 1, e: 1 }] }));
});

// --- P.2 traverse-closure: perfect closure + open precision ---
test("traverse-closure: rectangle closes perfectly; open traverse precision ratio", () => {
  const rect = computeTraverseClosure({ courses: [{ azimuth_deg: 0, distance: 100 }, { azimuth_deg: 90, distance: 200 }, { azimuth_deg: 180, distance: 100 }, { azimuth_deg: 270, distance: 200 }] });
  assert.ok(rect.linear_misclosure < 1e-6);
  assert.strictEqual(rect.relative_precision_denominator, null);
  const open = computeTraverseClosure({ courses: [{ azimuth_deg: 0, distance: 100 }, { azimuth_deg: 90, distance: 100 }] });
  assert.ok(near(open.relative_precision_denominator, 1.41421));
  assert.ok("error" in computeTraverseClosure({ courses: [] }));
});

// --- EN.1 tire-gearing: speedometer error (additive, backward-compatible) ---
test("tire-gearing EN.1: equal tires give 0% error; larger tire under-reads; legacy fields intact", () => {
  const same = computeTireGearing({ original_size: "265/70R17", new_size: "265/70R17", axle_ratio: 3.55, top_gear_ratio: 0.69, indicated_mph: 60 });
  assert.strictEqual(same.speedo_error_pct, 0);
  assert.strictEqual(same.actual_mph, 60);
  assert.ok(Number.isFinite(same.cruise_mph)); // legacy output still present
  const bigger = computeTireGearing({ original_size: "265/70R17", new_size: "285/75R17", axle_ratio: 3.55, top_gear_ratio: 0.69, indicated_mph: 60 });
  assert.ok(bigger.speedo_error_pct > 0);
  assert.ok(bigger.actual_mph > 60);
  const noind = computeTireGearing({ original_size: "265/70R17", new_size: "285/75R17", axle_ratio: 3.55, top_gear_ratio: 0.69 });
  assert.strictEqual(noind.actual_mph, null);
});

// --- EN.2 spl-distance: incoherent source summation (additive) ---
test("spl-distance EN.2: N=1 reproduces base SPL; N=2 adds 3.01 dB; N<1 rejected", () => {
  const one = computeSPL({ L1_dB: 110, d1: 1, d2: 30, mode: "free_field", n_sources: 1 });
  assert.strictEqual(one.L2_combined_dB, one.L2_dB);
  const two = computeSPL({ L1_dB: 110, d1: 1, d2: 30, mode: "free_field", n_sources: 2 });
  assert.ok(near(two.L2_combined_dB - two.L2_dB, 3.0103));
  const base = computeSPL({ L1_dB: 110, d1: 1, d2: 30, mode: "free_field" });
  assert.ok(Number.isFinite(base.L2_dB)); // default n_sources keeps prior output
  assert.ok("error" in computeSPL({ L1_dB: 110, d1: 1, d2: 30, n_sources: 0 }));
});

// --- EN.3 bend-allowance: bend deduction (additive) ---
test("bend-allowance EN.3: BD = 2*OSSB - BA and flat = legs - BD", () => {
  const r = computeBendAllowance({ thickness_in: 0.06, bend_angle_deg: 90, inside_radius_in: 0.125, k_factor: 0.44, leg_a_in: 2, leg_b_in: 3 });
  assert.ok(Number.isFinite(r.bend_deduction_in));
  assert.ok(near(r.bend_deduction_in, 2 * r.setback_in - r.bend_allowance_in, 1e-9));
  assert.ok(near(r.flat_blank_in, 2 + 3 - r.bend_deduction_in, 1e-9));
});

// 2026-11-16: the area calculator also reports square yards, square meters and acres.
test("square-footage: acres, square yards and square meters; a rectangle by default", async () => {
  const { computeArea } = await import("../../calc-construction.js");
  const r = computeArea({ length_ft: 300, width_ft: 400 });
  assert.equal(r.area_ft2, 120000);
  assert.ok(Math.abs(r.acres - 120000 / 43560) < 1e-12);
  assert.ok(Math.abs(r.area_yd2 - 13333.3333333) < 1e-6);
  assert.ok(Math.abs(r.area_m2 - 11148.3648) < 1e-9);
  assert.equal(computeArea({ shape: "circle", radius_ft: 1 }).acres, Math.PI / 43560);
});
