// IPC Table 712.4.2 sewage-ejector minimum capacity: value hold (calc-drainage.js).
//
// _IPC_712_4_2_MIN_GPM holds the minimum sewage pump/ejector capacity (gpm) by
// discharge pipe size, each sized to keep a 2 ft/s scouring velocity. The
// mutation screen (docs/table-mutation-screen.md) found 2 of its 3 numbers held
// by no test. A capacity set too low lets solids settle in the discharge.
//
// The expected values are authored from IPC Table 712.4.2 (2 in -> 21 gpm,
// 2-1/2 in -> 30 gpm, 3 in -> 46 gpm), not copied from the code. The table is
// internal, so each is driven through computeSumpBasinSizing, which returns
// ipc_min_gpm.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSumpBasinSizing } from "../../calc-drainage.js";

const IPC = { 2: 21, 2.5: 30, 3: 46 };

const minGpm = (discharge_in) =>
  computeSumpBasinSizing({ basin_dia: 24, drawdown_in: 12, inflow_gpm: 20, pump_gpm: 40, discharge_in }).ipc_min_gpm;

test("IPC 712.4.2: minimum ejector capacity matches the standard for each discharge size", () => {
  for (const [d, g] of Object.entries(IPC)) {
    assert.equal(minGpm(Number(d)), g, `${d} in discharge`);
  }
});

test("IPC 712.4.2: a larger discharge pipe needs a larger minimum capacity", () => {
  assert.ok(minGpm(2) < minGpm(2.5), "2 in < 2.5 in");
  assert.ok(minGpm(2.5) < minGpm(3), "2.5 in < 3 in");
});
