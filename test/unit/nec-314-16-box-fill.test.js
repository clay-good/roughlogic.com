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

// NEC 314.16(B) also sets the clamp, device, and grounding allowances, all taken
// on the LARGEST conductor present. The two tests above pin only the per-conductor
// volumes, so these multipliers were held by no test. A wrong multiplier
// under-counts fill and passes an overfilled box. Values are the NEC rule, not
// the code: base two 12 AWG conductors (2 * 2.25 = 4.50 in^3), largest = 12 AWG
// (2.25 in^3), and read each allowance as the delta from that base.
const BASE = { box_volume_in3: 1000, conductors_by_size: { "12": 2 }, largest_awg_for_clamp_and_device: "12" };
const LARGEST = 2.25; // 12 AWG volume
const baseFill = (over) => computeBoxFill({ ...BASE, devices: 0, internal_clamps: false, grounding_conductors: 0, ...over }).fill_in3;

test("NEC 314.16(B)(4): a device (yoke/strap) counts twice the largest conductor", () => {
  assert.ok(Math.abs((baseFill({ devices: 1 }) - baseFill({})) - 2 * LARGEST) < 1e-9, "one device = 2 * largest");
  assert.ok(Math.abs((baseFill({ devices: 3 }) - baseFill({})) - 6 * LARGEST) < 1e-9, "three devices = 6 * largest");
});

test("NEC 314.16(B)(2): internal cable clamps count one largest conductor, total", () => {
  assert.ok(Math.abs((baseFill({ internal_clamps: true }) - baseFill({})) - LARGEST) < 1e-9, "clamps present = 1 * largest");
});

test("NEC 314.16(B)(5): one grounding allowance for up to four EGCs, a quarter each beyond", () => {
  const g = (n) => computeBoxFill({ ...BASE, grounding_conductors: n }).grounding_in3;
  assert.equal(g(0), 0, "no EGC -> 0");
  assert.ok(Math.abs(g(1) - LARGEST) < 1e-9, "1 EGC -> 1 * largest");
  assert.ok(Math.abs(g(4) - LARGEST) < 1e-9, "4 EGC -> 1 * largest (one allowance for up to four)");
  assert.ok(Math.abs(g(5) - 1.25 * LARGEST) < 1e-9, "5 EGC -> 1.25 * largest");
  assert.ok(Math.abs(g(8) - 2 * LARGEST) < 1e-9, "8 EGC -> 2 * largest");
});

test("NEC 314.16(B): the documented example totals the conductor, device, and clamp allowances", () => {
  // 6x12 AWG + 1 device + clamps, largest 12 AWG: 6*2.25 + 2*2.25 + 2.25.
  const r = computeBoxFill({ box_volume_in3: 22.5, conductors_by_size: { "12": 6 }, devices: 1, internal_clamps: true, largest_awg_for_clamp_and_device: "12" });
  assert.equal(r.fill_in3, 6 * 2.25 + 2 * 2.25 + 2.25, "example fill");
  assert.equal(r.pass, true, "22.5 in^3 box just holds 22.5 in^3 of fill");
});
