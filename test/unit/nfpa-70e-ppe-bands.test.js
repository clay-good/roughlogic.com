// NFPA 70E arc-flash PPE category thresholds (calc-electrical.js).
//
// _PPE_BANDS maps incident energy (cal/cm^2) to an arc-flash PPE category in the
// arc-flash screen. A mutation screen (docs/table-mutation-screen.md) found all
// its values held by no test. A shifted band boundary assigns the wrong PPE
// category -- an under-protection hazard.
//
// The band thresholds are authored here from NFPA 70E / Stoll: 1.2 cal/cm^2
// (second-degree-burn onset), then CAT 1-4 at 4 / 8 / 25 / 40 cal/cm^2. The Lee
// incident-energy formula is linear in clearing time (E = 7.935e-4 * V * I * t /
// D^2), so the clearing time is set to put the incident energy just below or
// just above each threshold, and the assigned category is checked.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeArcFlashScreen } from "../../calc-electrical.js";

const V = 480, I = 10000, D = 18;
const COEF = (7.935e-4 * V * I) / (D * D); // incident energy per second of clearing time
const bandAtEnergy = (E) => computeArcFlashScreen({ voltage_V: V, bolted_fault_A: I, clearing_time_s: E / COEF, working_distance_in: D, equipment_config: "open_air" });

// [energy just below a threshold, expected category marker, energy just above, next marker]
const CASES = [
  [1.1, "No PPE", 1.3, "CAT 1"],
  [3.9, "CAT 1", 4.1, "CAT 2"],
  [7.9, "CAT 2", 8.1, "CAT 3"],
  [24, "CAT 3", 26, "CAT 4"],
  [39, "CAT 4", 41, "No standard PPE"],
];

test("NFPA 70E: computeArcFlashScreen assigns the right PPE band across every threshold", () => {
  for (const [eLow, lowMarker, eHigh, highMarker] of CASES) {
    const low = bandAtEnergy(eLow);
    assert.ok(!low.error, `E=${eLow}: ${low.error || "ok"}`);
    assert.ok(Math.abs(low.incident_energy_cal_cm2 - eLow) < 1e-6, `E=${eLow} energy`);
    assert.ok(low.ppe_band.includes(lowMarker), `E=${eLow} -> "${lowMarker}" (got ${low.ppe_band})`);

    const high = bandAtEnergy(eHigh);
    assert.ok(high.ppe_band.includes(highMarker), `E=${eHigh} -> "${highMarker}" (got ${high.ppe_band})`);
  }
});
