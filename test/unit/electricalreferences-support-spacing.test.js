import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSupportSpacing } from "../../calc-electricalreferences.js";

// NEC raceway/cable support spacing. The expected figures are authored from the
// published NEC articles, NOT read from the code:
//   EMT 358.30            secure within 3 ft (36 in), support every 10 ft
//   RMC/IMC 344.30(B)     secure within 3 ft; interval by trade size (Table):
//                           1/2-3/4 -> 10, 1 -> 12, 1-1/4-1-1/2 -> 14,
//                           2-2-1/2 -> 16, 3 and up -> 20 ft
//   PVC 352.30(B)         secure within 3 ft; interval by trade size (Table):
//                           1/2-1 -> 3, 1-1/4-2 -> 5, 2-1/2-3 -> 6,
//                           3-1/2-5 -> 7, 6 -> 8 ft
//   NM 334.30             secure within 12 in, support every 4.5 ft
//   MC 330.30             secure within 12 in, support every 6 ft
//   AC/BX 320.30          secure within 12 in, support every 4.5 ft

test("EMT 358.30: 36 in / 10 ft, not size dependent", () => {
  const r = computeSupportSpacing({ wiring_method: "EMT" });
  assert.equal(r.secure_within_in, 36);
  assert.equal(r.max_interval_ft, 10);
  assert.equal(r.size_dependent, false);
  assert.equal(r.code, "358.30");
});

test("NM / MC / AC cable intervals per NEC 334/330/320.30", () => {
  const nm = computeSupportSpacing({ wiring_method: "NM cable (Romex)" });
  assert.equal(nm.secure_within_in, 12);
  assert.equal(nm.max_interval_ft, 4.5);
  assert.equal(nm.code, "334.30");

  const mc = computeSupportSpacing({ wiring_method: "MC cable" });
  assert.equal(mc.secure_within_in, 12);
  assert.equal(mc.max_interval_ft, 6);
  assert.equal(mc.code, "330.30");

  const ac = computeSupportSpacing({ wiring_method: "AC cable (BX)" });
  assert.equal(ac.secure_within_in, 12);
  assert.equal(ac.max_interval_ft, 4.5);
  assert.equal(ac.code, "320.30");
});

test("RMC/IMC 344.30(B) interval climbs with trade size", () => {
  const sizes = [[0.75, 10], [1, 12], [1.5, 14], [2.5, 16], [3, 20]];
  for (const [size, ft] of sizes) {
    const r = computeSupportSpacing({ wiring_method: "RMC/IMC", trade_size_in: size });
    assert.equal(r.max_interval_ft, ft, `RMC ${size} in -> ${ft} ft`);
    assert.equal(r.secure_within_in, 36);
    assert.equal(r.size_dependent, true);
    assert.equal(r.code, "344.30");
  }
});

test("PVC 352.30(B) interval climbs with trade size", () => {
  const sizes = [[1, 3], [2, 5], [3, 6], [5, 7], [6, 8]];
  for (const [size, ft] of sizes) {
    const r = computeSupportSpacing({ wiring_method: "PVC (rigid nonmetallic)", trade_size_in: size });
    assert.equal(r.max_interval_ft, ft, `PVC ${size} in -> ${ft} ft`);
    assert.equal(r.secure_within_in, 36);
    assert.equal(r.size_dependent, true);
    assert.equal(r.code, "352.30");
  }
});

test("unknown wiring method is rejected", () => {
  assert.ok(computeSupportSpacing({ wiring_method: "garden hose" }).error);
});
