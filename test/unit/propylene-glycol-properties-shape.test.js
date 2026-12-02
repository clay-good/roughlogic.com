// Propylene-glycol property tables: shape hold (calc-hvacsystems.js).
//
// _PG_FREEZE_F, _PG_VISCOSITY_CP, _PG_DENSITY_LB_FT3 and _PG_SPECIFIC_HEAT hold
// Dow's published DOWFROST HD typical properties by volume percent (30/40/50/60)
// and temperature (40/180/325 F). The mutation screen
// (docs/table-mutation-screen.md) found most of these numbers held by no test.
//
// The exact figures are manufacturer data (Dow's bulletin), so they are not value-
// verified here. But each property has a physically required shape, and
// computeGlycolFluidFactor exposes all four. Driving it across the table's own
// breakpoints (no interpolation) pins the required monotonicity, which catches a
// transcription error that reverses an ordering (and would mis-size the loop flow
// or the freeze protection) without claiming the absolute values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGlycolFluidFactor } from "../../calc-hvacsystems.js";

const PERCENTS = [30, 40, 50, 60];
const TEMPS_F = [40, 180, 325];

const props = (glycol_pct, fluid_temp_f) => computeGlycolFluidFactor({ glycol_pct, fluid_temp_f });

test("PG: at a fixed temperature, more glycol means more viscosity and density but less specific heat", () => {
  for (const t of TEMPS_F) {
    const row = PERCENTS.map((p) => props(p, t));
    for (let i = 1; i < row.length; i++) {
      assert.ok(row[i].viscosity_centipoise > row[i - 1].viscosity_centipoise, `viscosity rises with glycol at ${t}F`);
      assert.ok(row[i].density_lb_ft3 > row[i - 1].density_lb_ft3, `density rises with glycol at ${t}F`);
      assert.ok(row[i].specific_heat_btu_lb_f < row[i - 1].specific_heat_btu_lb_f, `specific heat falls with glycol at ${t}F`);
    }
  }
});

test("PG: at a fixed concentration, a hotter fluid is thinner, less dense and higher in specific heat", () => {
  for (const p of PERCENTS) {
    const col = TEMPS_F.map((t) => props(p, t));
    for (let i = 1; i < col.length; i++) {
      assert.ok(col[i].viscosity_centipoise < col[i - 1].viscosity_centipoise, `viscosity falls with temperature at ${p}%`);
      assert.ok(col[i].density_lb_ft3 < col[i - 1].density_lb_ft3, `density falls with temperature at ${p}%`);
      assert.ok(col[i].specific_heat_btu_lb_f > col[i - 1].specific_heat_btu_lb_f, `specific heat rises with temperature at ${p}%`);
    }
  }
});

test("PG: freeze point strictly falls as concentration rises, and every property stays physical", () => {
  const freezes = PERCENTS.map((p) => props(p, 40).freeze_point_f);
  for (let i = 1; i < freezes.length; i++) {
    assert.ok(freezes[i] < freezes[i - 1], `freeze point falls from ${PERCENTS[i - 1]}% to ${PERCENTS[i]}%`);
  }
  // Even the weakest mix freezes below water's 32 F.
  assert.ok(freezes[0] < 32, "30% mix freezes below 32 F");
  for (const t of TEMPS_F) {
    for (const p of PERCENTS) {
      const r = props(p, t);
      assert.ok(r.specific_heat_btu_lb_f > 0 && r.specific_heat_btu_lb_f <= 1.1, `specific heat in (0, 1.1] at ${p}%/${t}F`);
      assert.ok(r.density_lb_ft3 > 50 && r.density_lb_ft3 < 70, `density 50-70 lb/ft3 at ${p}%/${t}F`);
      assert.ok(r.viscosity_centipoise > 0, `viscosity positive at ${p}%/${t}F`);
    }
  }
});
