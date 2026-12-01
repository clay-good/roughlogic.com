// EPA SWTR baffling factors (calc-reliefwater.js).
//
// _BAFFLING is the EPA Surface Water Treatment Rule Guidance Manual set of
// baffling factors (the T10/T ratio by basin baffling condition) used to derive
// the disinfection contact time T10. A mutation screen
// (docs/table-mutation-screen.md) found its values held by no test. A wrong
// factor overstates contact time and understates the CT a basin actually
// achieves -- a disinfection-compliance hazard.
//
// Values authored here from the EPA SWTR Guidance Manual, not copied from the
// code: unbaffled (mixed) 0.1, poor 0.3, average 0.5, superior 0.7, perfect
// (plug flow) 1.0.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeContactTimeBaffling } from "../../calc-reliefwater.js";

const BAFFLING = { unbaffled: 0.1, poor: 0.3, average: 0.5, superior: 0.7, perfect: 1.0 };

test("EPA SWTR: computeContactTimeBaffling pins every baffling factor", () => {
  for (const [baffling_condition, factor] of Object.entries(BAFFLING)) {
    const r = computeContactTimeBaffling({ vessel_shape: "volume", volume_gal: 1000, peak_flow_gpm: 10, baffling_condition, residual_mg_l: 1 });
    assert.ok(!r.error, `${baffling_condition}: ${r.error || "ok"}`);
    assert.equal(r.baffling_factor, factor, `${baffling_condition} factor`);
  }
});
