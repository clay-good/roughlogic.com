// Hunter's curve water-supply demand (IPC Table E103.3(3)): value hold (calc-plumbing.js).
//
// WSFU_FLUSH_TANK and WSFU_FLUSH_VALVE map a water-supply fixture-unit load to a
// peak demand (gpm), for predominantly flush-tank vs flush-valve systems (the
// Hunter's curve, IPC Table E103.3(3)). The mutation screen
// (docs/table-mutation-screen.md) found most of their numbers held by no test
// (flush valve 20/30, flush tank 9/32). Demand sizes the service, so a wrong
// value under- or over-sizes the supply.
//
// The expected demands are authored from IPC Table E103.3(3), not copied from the
// code (key rows cross-checked: 10 WSFU -> 14.6 / 27.0 gpm, 50 -> 29.1 / 50.0,
// 100 -> 43.5 / 67.5). Both tables are exported, so the pairs are asserted
// directly, with the monotonic demand and the flush-valve > flush-tank
// relationship -- the exact bug a 2026-10-07 fix addressed (a flush-valve load
// read off the flush-tank curve).

import { test } from "node:test";
import assert from "node:assert/strict";

import { WSFU_FLUSH_TANK, WSFU_FLUSH_VALVE } from "../../calc-plumbing.js";

// IPC Table E103.3(3): [WSFU, demand gpm].
const FLUSH_TANK = [[1, 3.0], [5, 9.4], [10, 14.6], [20, 19.6], [30, 23.3], [40, 26.3], [50, 29.1], [60, 32.0], [80, 38.0], [100, 43.5], [120, 48.0], [140, 52.5], [160, 57.0], [200, 65.0], [250, 75.0], [300, 85.0]];
const FLUSH_VALVE = [[5, 15.0], [10, 27.0], [20, 35.0], [30, 42.0], [40, 46.0], [50, 50.0], [60, 54.0], [80, 61.2], [100, 67.5], [120, 73.0], [140, 77.0], [160, 81.0], [200, 90.0], [250, 101.0], [300, 108.0]];

test("Hunter's curve: flush-tank demand matches IPC Table E103.3(3)", () => {
  assert.deepEqual(WSFU_FLUSH_TANK, FLUSH_TANK);
});

test("Hunter's curve: flush-valve demand matches IPC Table E103.3(3)", () => {
  assert.deepEqual(WSFU_FLUSH_VALVE, FLUSH_VALVE);
});

test("Hunter's curve: both WSFU and demand rise monotonically along each curve", () => {
  for (const [name, curve] of [["flush tank", WSFU_FLUSH_TANK], ["flush valve", WSFU_FLUSH_VALVE]]) {
    let prevW = -1, prevQ = -1;
    for (const [wsfu, gpm] of curve) {
      assert.ok(wsfu > prevW, `${name}: WSFU ${wsfu} not increasing`);
      assert.ok(gpm > prevQ, `${name}: demand ${gpm} not increasing`);
      prevW = wsfu;
      prevQ = gpm;
    }
  }
});

test("Hunter's curve: a flush-valve system demands more than a flush-tank system at the same load", () => {
  const tank = new Map(WSFU_FLUSH_TANK);
  for (const [wsfu, valveGpm] of WSFU_FLUSH_VALVE) {
    if (!tank.has(wsfu)) continue;
    assert.ok(valveGpm > tank.get(wsfu), `at ${wsfu} WSFU: flush valve ${valveGpm} not greater than flush tank ${tank.get(wsfu)}`);
  }
});
