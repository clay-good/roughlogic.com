// NEC 314.16 box-fill tables: completeness (calc-electrical.js).
//
// BOX_FILL_PER_CONDUCTOR_IN3 (Table 314.16(B), free space per conductor) and
// NEC_314_16A_BOX_IN3 (Table 314.16(A), standard metal box volumes) drive the
// box-fill check. A mutation screen (docs/table-mutation-screen.md) found most
// of their values held by no test. Under-counting fill or over-stating a box
// volume passes an overfilled box -- an overheating hazard.
//
// Values authored here from NEC Table 314.16(A) and 314.16(B), not copied from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoxFill } from "../../calc-electrical.js";

// NEC Table 314.16(B): free space required per conductor, by AWG (cu in).
const FILL_PER_CONDUCTOR = {
  "18": 1.5, "16": 1.75, "14": 2.0, "12": 2.25, "10": 2.5, "8": 3.0, "6": 5.0,
};

test("NEC 314.16(B): computeBoxFill pins free space per conductor for every AWG", () => {
  for (const [awg, vol] of Object.entries(FILL_PER_CONDUCTOR)) {
    // One conductor of this size, no clamps/devices/grounding -> fill == its volume.
    const r = computeBoxFill({ box_volume_in3: 1000, conductors_by_size: { [awg]: 1 }, devices: 0, internal_clamps: false, grounding_conductors: 0 });
    assert.ok(!r.error, `${awg}: ${r.error || "ok"}`);
    assert.equal(r.fill_in3, vol, `${awg} AWG fill`);
  }
});

// NEC Table 314.16(A): standard metal box volumes (cu in).
const BOX_VOLUMES = {
  "round_4x1.25": 12.5, "round_4x1.5": 15.5, "round_4x2.125": 21.5,
  "square_4x1.25": 18.0, "square_4x1.5": 21.0, "square_4x2.125": 30.3,
  "square_4.6875x1.5": 29.5, "square_4.6875x2.125": 42.0,
  "device_3x2x2": 10.0, "device_3x2x2.5": 12.5, "device_3x2x2.75": 14.0, "device_3x2x3.5": 18.0,
  "handy_4x2.125x1.875": 13.0, "handy_4x2.125x2.125": 14.0,
};

test("NEC 314.16(A): computeBoxFill pins every standard box volume", () => {
  for (const [box, vol] of Object.entries(BOX_VOLUMES)) {
    const r = computeBoxFill({ standard_box: box, conductors_by_size: {}, devices: 0, internal_clamps: false, grounding_conductors: 0 });
    assert.ok(!r.error, `${box}: ${r.error || "ok"}`);
    assert.equal(r.box_volume_in3, vol, `${box} volume`);
  }
});
