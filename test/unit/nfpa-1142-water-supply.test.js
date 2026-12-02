// NFPA 1142 rural water supply: occupancy / construction factors + formula
// value-pin (calc-fire.js).
//
// NFPA1142_OCCUPANCY (Occupancy Hazard Classification Number) and
// NFPA1142_CONSTRUCTION (Construction Classification Number) feed the NFPA 1142
// Ch. 4 water-supply formula WS = (Volume x CCN) / OHC. The mutation screen
// (docs/table-mutation-screen.md) found both held by no test. An undersized rural
// water supply can leave a fire under-resourced, so each factor and the formula
// are value-pinned to NFPA 1142 (2022), authored from the standard, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { NFPA1142_OCCUPANCY, NFPA1142_CONSTRUCTION, computeNFPA1142WaterSupply } from "../../calc-fire.js";

// NFPA 1142 Ch. 6 Construction Classification Numbers. Note Class IV (heavy
// timber) equals Class II at 0.75 and is below Class III -- not monotone in the
// class numeral, so the values are pinned exactly, not by ordering.
const CCN = { I: 0.5, II: 0.75, III: 1.0, IV: 0.75, V: 1.5 };

test("NFPA 1142 Ch. 5: each Occupancy Hazard Classification Number equals its OHC (3..7)", () => {
  for (const ohc of [3, 4, 5, 6, 7]) {
    assert.ok(NFPA1142_OCCUPANCY[ohc], `OHC ${ohc} present`);
    assert.equal(NFPA1142_OCCUPANCY[ohc].factor, ohc, `OHC ${ohc} factor`);
  }
});

test("NFPA 1142 Ch. 6: the Construction Classification Numbers match the standard", () => {
  for (const [cls, factor] of Object.entries(CCN)) {
    assert.ok(NFPA1142_CONSTRUCTION[cls], `Class ${cls} present`);
    assert.equal(NFPA1142_CONSTRUCTION[cls].factor, factor, `Class ${cls} CCN`);
  }
  // Heavy timber (IV) outperforms ordinary (III) in the standard.
  assert.ok(NFPA1142_CONSTRUCTION.IV.factor < NFPA1142_CONSTRUCTION.III.factor, "IV below III");
});

test("NFPA 1142 Ch. 4: WS = Volume x CCN / OHC (documented 30,000 ft^3 example)", () => {
  const r = computeNFPA1142WaterSupply({ volume_ft3: 30000, occupancy_class: 7, construction_class: "V", exposure_within_50_ft: false, sprinkler_listed: false });
  assert.ok(!r.error, r.error);
  assert.ok(Math.abs(r.Q_min_gal - (30000 * 1.5) / 7) < 1e-9, `Q ${r.Q_min_gal} vs 30000*1.5/7`);
  assert.equal(r.occupancy_factor, 7, "echoes the OHC factor");
  assert.equal(r.construction_factor, 1.5, "echoes the CCN factor");
});

test("NFPA 1142: the formula uses every factor combination as Volume x CCN / OHC", () => {
  for (const ohc of [3, 5, 7]) {
    for (const [cls, ccn] of Object.entries(CCN)) {
      const r = computeNFPA1142WaterSupply({ volume_ft3: 20000, occupancy_class: ohc, construction_class: cls });
      assert.ok(Math.abs(r.Q_min_gal - (20000 * ccn) / ohc) < 1e-6, `OHC ${ohc} Class ${cls}: ${r.Q_min_gal}`);
    }
  }
});

test("NFPA 1142: a 50 ft exposure multiplies the supply by 1.5 and a listed sprinkler halves it", () => {
  const base = computeNFPA1142WaterSupply({ volume_ft3: 30000, occupancy_class: 7, construction_class: "V" });
  const exposed = computeNFPA1142WaterSupply({ volume_ft3: 30000, occupancy_class: 7, construction_class: "V", exposure_within_50_ft: true });
  assert.ok(Math.abs(exposed.Q_min_gal - base.Q_min_gal * 1.5) < 1e-9, "exposure x1.5");
  const sprinklered = computeNFPA1142WaterSupply({ volume_ft3: 30000, occupancy_class: 7, construction_class: "V", sprinkler_listed: true });
  assert.ok(Math.abs(sprinklered.Q_min_gal - base.Q_min_gal * 0.5) < 1e-9, "sprinkler x0.5");
});

test("NFPA 1142: a bad occupancy class, construction class or volume is refused", () => {
  assert.ok(computeNFPA1142WaterSupply({ volume_ft3: 30000, occupancy_class: 2, construction_class: "V" }).error);
  assert.ok(computeNFPA1142WaterSupply({ volume_ft3: 30000, occupancy_class: 7, construction_class: "VI" }).error);
  assert.ok(computeNFPA1142WaterSupply({ volume_ft3: 0, occupancy_class: 7, construction_class: "V" }).error);
});
