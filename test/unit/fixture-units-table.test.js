// Per-fixture supply/drainage fixture units: value + relationship hold (calc-plumbing.js).
//
// FIXTURE_UNITS gives each fixture's water-supply fixture units (WSFU, IPC Table
// E103.3(2)) and drainage fixture units (DFU, IPC Table 709.1). The mutation
// screen (docs/table-mutation-screen.md) found 9 of its 18 numbers held by no
// test. These feed the supply and drain sizing.
//
// The DFU sub-column is value-pinned from IPC Table 709.1 (confirmed against
// SANITARY_DFU_VALUES in the same module). The WSFU sub-column is pinned for the
// fixtures whose E103.3(2) value is unambiguous (lavatory, shower, bathtub,
// kitchen sink, flushometer-valve WC); the remaining WSFU figures are left to the
// relationship checks pending a confirmed read of IPC Table E103.3(2). All
// expected values are authored from the standards, not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { FIXTURE_UNITS } from "../../calc-plumbing.js";

// DFU per fixture, IPC Table 709.1.
const DFU = {
  lavatory: 1,
  water_closet_flush_tank: 3,
  water_closet_flush_valve: 6,
  shower: 2,
  bathtub: 2,
  kitchen_sink: 2,
  laundry_tray: 2,
  dishwasher: 2,
  hose_bibb: 0,
};
// WSFU per fixture, IPC Table E103.3(2) -- the unambiguous entries.
const WSFU_ANCHORS = {
  lavatory: 1,
  shower: 2,
  bathtub: 4,
  kitchen_sink: 1.5,
  water_closet_flush_valve: 6,
};

test("fixture DFU values match IPC Table 709.1", () => {
  for (const [fixture, dfu] of Object.entries(DFU)) {
    assert.equal(FIXTURE_UNITS[fixture].dfu, dfu, `${fixture} DFU`);
  }
});

test("fixture WSFU values match IPC Table E103.3(2) for the unambiguous fixtures", () => {
  for (const [fixture, wsfu] of Object.entries(WSFU_ANCHORS)) {
    assert.equal(FIXTURE_UNITS[fixture].wsfu_total, wsfu, `${fixture} WSFU`);
  }
});

test("fixtures: every supply load is positive, and a hose bibb carries no drainage", () => {
  for (const [fixture, v] of Object.entries(FIXTURE_UNITS)) {
    assert.ok(v.wsfu_total > 0, `${fixture}: WSFU ${v.wsfu_total} not positive`);
    assert.ok(v.dfu >= 0, `${fixture}: DFU ${v.dfu} negative`);
  }
  // A hose bibb (outdoor sillcock) draws supply but discharges to grade, not the
  // drainage system.
  assert.equal(FIXTURE_UNITS.hose_bibb.dfu, 0);
});

test("fixtures: a flushometer-valve water closet loads more than a flush-tank one", () => {
  const tank = FIXTURE_UNITS.water_closet_flush_tank;
  const valve = FIXTURE_UNITS.water_closet_flush_valve;
  assert.ok(valve.wsfu_total > tank.wsfu_total, "flush valve WSFU > flush tank");
  assert.ok(valve.dfu > tank.dfu, "flush valve DFU > flush tank");
});
