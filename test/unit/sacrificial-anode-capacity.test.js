// Sacrificial-anode electrochemical capacities: value-pin + Faraday's law
// (calc-mechanic.js).
//
// _ANODE_CAPACITY_AH_PER_LB gives the electrochemical capacity (A-h/lb) of each
// galvanic anode material, which computeSacrificialAnodeLife uses in Faraday's
// law to project anode life. The mutation screen (docs/table-mutation-screen.md)
// found its values held by no test; a wrong capacity mis-projects anode life and
// can leave a hull unprotected. The aluminum value is the DNV-RP-B401 design
// capacity (an earlier wrong value once read anode life 27% long), so the
// capacities are value-pinned to the published figures.
//
// The table is internal but computeSacrificialAnodeLife returns capacity and the
// life, so both the values and Faraday's law (life_hours = mass * capacity *
// utilization / current) are pinned through the live path.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSacrificialAnodeLife } from "../../calc-mechanic.js";

// Published galvanic-anode capacities (A-h/lb): zinc ~354, aluminum (Al-Zn-In,
// DNV-RP-B401 design value) 907, magnesium ~500.
const CAPACITY = { zinc: 354, aluminum: 907, magnesium: 500 };

const run = (anode_material, over = {}) =>
  computeSacrificialAnodeLife({ anode_material, anode_mass_lb: 10, current_draw_a: 0.5, utilization_factor: 0.85, ...over });

test("anode capacity: each material's A-h/lb matches the published figure", () => {
  for (const [material, cap] of Object.entries(CAPACITY)) {
    assert.equal(run(material).capacity, cap, `${material} capacity`);
  }
});

test("anode capacity: the aluminum design value is the DNV-RP-B401 2,000 A-h/kg", () => {
  // 907 A-h/lb x 2.2046 lb/kg = 2,000 A-h/kg.
  assert.ok(Math.abs(CAPACITY.aluminum * 2.2046226 - 2000) / 2000 < 0.01, "907 A-h/lb ~ 2,000 A-h/kg");
});

test("anode capacity: aluminum carries more charge per pound than magnesium, which beats zinc", () => {
  assert.ok(run("aluminum").capacity > run("magnesium").capacity);
  assert.ok(run("magnesium").capacity > run("zinc").capacity);
});

test("anode life: Faraday's law holds -- life x current x 8760 = mass x capacity x utilization", () => {
  for (const material of Object.keys(CAPACITY)) {
    for (const [mass, current, u] of [[10, 0.5, 0.85], [25, 1.2, 0.8], [5, 0.3, 0.9]]) {
      const r = run(material, { anode_mass_lb: mass, current_draw_a: current, utilization_factor: u });
      const charge_delivered = mass * r.capacity * u;
      const charge_drawn = r.life_years * current * 8760;
      assert.ok(Math.abs(charge_delivered - charge_drawn) < 1e-6, `${material} ${mass}lb/${current}A: Faraday mismatch`);
    }
  }
});

test("anode life: at equal mass and current, aluminum lasts longest and zinc shortest", () => {
  const al = run("aluminum").life_years;
  const mg = run("magnesium").life_years;
  const zn = run("zinc").life_years;
  assert.ok(al > mg && mg > zn, `life order aluminum ${al} > magnesium ${mg} > zinc ${zn}`);
});

test("anode life: an unknown material and non-positive inputs are refused", () => {
  assert.ok(computeSacrificialAnodeLife({ anode_material: "platinum", anode_mass_lb: 10, current_draw_a: 0.5 }).error, "unknown material");
  assert.ok(run("zinc", { anode_mass_lb: 0 }).error, "zero mass");
  assert.ok(run("zinc", { current_draw_a: 0 }).error, "zero current");
});
