// Propylene-glycol property tables: structural invariants (calc-hvacsystems.js).
//
// _PG_VISCOSITY_CP, _PG_DENSITY_LB_FT3, _PG_SPECIFIC_HEAT and _PG_FREEZE_F give
// the fluid properties of a water/propylene-glycol mix by glycol concentration
// and temperature. The mutation screen (docs/table-mutation-screen.md) found
// most of their values held by no test. The exact figures come from the glycol
// property tables, but the physical relationships are fixed, and the tables are
// internal, so this pins the shape through computeGlycolFluidFactor:
//   - more glycol -> more viscous, denser, lower specific heat, lower freeze pt;
//   - hotter -> less viscous, less dense, higher specific heat.
// Catches a transcription error that reverses any of those trends without
// claiming the absolute property values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGlycolFluidFactor } from "../../calc-hvacsystems.js";

const props = (glycol_pct, fluid_temp_f) =>
  computeGlycolFluidFactor({ glycol_pct, fluid_temp_f, load_btuh: 100000, delta_t_f: 20 });

test("glycol properties move the right way with concentration", () => {
  const pcts = [30, 35, 40, 45, 50, 55, 60];
  let prev = null;
  for (const p of pcts) {
    const r = props(p, 100);
    assert.ok(!r.error, `${p}%: ${r.error || "ok"}`);
    if (prev !== null) {
      assert.ok(r.viscosity_centipoise >= prev.viscosity_centipoise, `${p}%: viscosity should not fall with more glycol`);
      assert.ok(r.density_lb_ft3 >= prev.density_lb_ft3, `${p}%: density should not fall with more glycol`);
      assert.ok(r.specific_heat_btu_lb_f <= prev.specific_heat_btu_lb_f, `${p}%: specific heat should not rise with more glycol`);
      assert.ok(r.freeze_point_f <= prev.freeze_point_f, `${p}%: freeze point should not rise with more glycol`);
    }
    prev = r;
  }
});

test("glycol properties move the right way with temperature", () => {
  const temps = [40, 80, 120, 180, 250, 325];
  let prev = null;
  for (const t of temps) {
    const r = props(50, t);
    assert.ok(!r.error, `${t} F: ${r.error || "ok"}`);
    if (prev !== null) {
      assert.ok(r.viscosity_centipoise <= prev.viscosity_centipoise, `${t} F: viscosity should not rise as it warms`);
      assert.ok(r.density_lb_ft3 <= prev.density_lb_ft3, `${t} F: density should not rise as it warms`);
      assert.ok(r.specific_heat_btu_lb_f >= prev.specific_heat_btu_lb_f, `${t} F: specific heat should not fall as it warms`);
    }
    prev = r;
  }
});
