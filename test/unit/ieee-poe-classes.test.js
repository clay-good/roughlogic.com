// IEEE 802.3 PoE power classes (calc-electrical.js).
//
// POE_CLASSES carries the PSE output and PD guaranteed power for each PoE type,
// used by the PoE power-budget tool. A mutation screen
// (docs/table-mutation-screen.md) found its values held by no test. A wrong
// power figure mis-states what a powered device can draw.
//
// Values authored here from IEEE 802.3af / 802.3at / 802.3bt, not copied from
// the code: PSE output 15.4 / 30 / 60 / 90 W and PD guaranteed 12.95 / 25.5 /
// 51 / 71.3 W for Types 1-4.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePoEBudget } from "../../calc-electrical.js";

// [class key, PSE output W, PD guaranteed W]
const POE = [
  ["af", 15.4, 12.95],  // 802.3af Type 1
  ["at", 30.0, 25.5],   // 802.3at Type 2
  ["bt3", 60.0, 51.0],  // 802.3bt Type 3
  ["bt4", 90.0, 71.3],  // 802.3bt Type 4
];

test("IEEE 802.3: computePoEBudget pins every class's PSE and PD power", () => {
  for (const [poe_class, pse, pd] of POE) {
    const r = computePoEBudget({ poe_class, category: "Cat6", run_length_ft: 100, ambient_C: 25 });
    assert.ok(!r.error, `${poe_class}: ${r.error || "ok"}`);
    assert.equal(r.pse_W, pse, `${poe_class} PSE output`);
    assert.equal(r.pd_min_W, pd, `${poe_class} PD guaranteed`);
  }
});
