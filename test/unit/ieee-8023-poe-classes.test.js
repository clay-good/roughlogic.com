// IEEE 802.3 Power-over-Ethernet class power levels: value-pin (calc-electrical.js).
//
// POE_CLASSES gives the PSE output power and the guaranteed PD input power for
// each IEEE 802.3 PoE type (802.3af Type 1, 802.3at Type 2, 802.3bt Type 3/4).
// The mutation screen (docs/table-mutation-screen.md) found these held by no
// test. A wrong figure over-promises a PoE power budget, so each value is pinned
// to the IEEE 802.3 standard -- authored from the standard, not read from code.
//
// POE_CLASSES is exported, and computePoEBudget reads cls.pse_W as the budget;
// the test pins both the exported constants and that the budget uses them.

import { test } from "node:test";
import assert from "node:assert/strict";

import { POE_CLASSES, computePoEBudget } from "../../calc-electrical.js";

// IEEE 802.3 PSE output power (W) and PD guaranteed input power (W) per type.
const IEEE = {
  af: { pse_W: 15.4, pd_min_W: 12.95 }, // 802.3af Type 1 (PoE)
  at: { pse_W: 30.0, pd_min_W: 25.5 }, //  802.3at Type 2 (PoE+)
  bt3: { pse_W: 60.0, pd_min_W: 51.0 }, // 802.3bt Type 3
  bt4: { pse_W: 90.0, pd_min_W: 71.3 }, // 802.3bt Type 4
};

test("IEEE 802.3: the PSE and PD power levels match the standard for every PoE type", () => {
  for (const [cls, { pse_W, pd_min_W }] of Object.entries(IEEE)) {
    assert.ok(POE_CLASSES[cls], `class ${cls} exists`);
    assert.equal(POE_CLASSES[cls].pse_W, pse_W, `${cls} PSE output W`);
    assert.equal(POE_CLASSES[cls].pd_min_W, pd_min_W, `${cls} PD input W`);
  }
});

test("IEEE 802.3: PSE output rises af < at < bt3 < bt4, and each PD stays below its PSE", () => {
  const order = ["af", "at", "bt3", "bt4"];
  for (let i = 1; i < order.length; i++) {
    assert.ok(POE_CLASSES[order[i]].pse_W > POE_CLASSES[order[i - 1]].pse_W, `${order[i]} PSE > ${order[i - 1]}`);
  }
  for (const cls of order) {
    assert.ok(POE_CLASSES[cls].pd_min_W < POE_CLASSES[cls].pse_W, `${cls}: PD guarantee below PSE output`);
  }
});

test("IEEE 802.3: the power budget starts from the class PSE output", () => {
  // At zero run length there is no cable loss, so the available power at the PD
  // equals the PSE output for the class.
  for (const cls of Object.keys(IEEE)) {
    const r = computePoEBudget({ poe_class: cls, category: "Cat6", run_length_ft: 0, ambient_C: 25 });
    assert.ok(!r.error, `${cls}: ${r.error || "ok"}`);
    assert.equal(r.pse_W, IEEE[cls].pse_W, `${cls}: budget PSE output`);
    assert.equal(r.pd_available_W, IEEE[cls].pse_W, `${cls}: no loss at 0 ft -> full PSE power at PD`);
  }
});

test("IEEE 802.3: an unknown PoE class is refused", () => {
  assert.ok(computePoEBudget({ poe_class: "bt5", category: "Cat6" }).error);
});
