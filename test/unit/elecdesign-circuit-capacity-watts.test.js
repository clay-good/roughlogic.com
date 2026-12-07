// spec-v2010 circuit-capacity-watts: value pins authored from NEC 2023 210.20(A)
// and 210.23(A), not from the code. watts = amps x volts; continuous at 80%
// (the inverse of the 125% overcurrent rule); fastened-in-place at 50%.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCircuitCapacityWatts as compute } from "../../calc-elecdesign.js";

test("15 A and 20 A at 120 V: maximum, continuous, fastened-in-place", () => {
  const a = compute({ breaker_a: 15, volts: 120 });
  assert.equal(a.max_w, 1800);
  assert.equal(a.continuous_w, 1440);
  assert.equal(a.continuous_a, 12);
  assert.equal(a.fixed_equipment_w, 900);
  const b = compute({ breaker_a: 20, volts: 120 });
  assert.equal(b.max_w, 2400);
  assert.equal(b.continuous_w, 1920);
  assert.equal(b.continuous_a, 16);
});

test("device count: 60 W lights on 15 A, exact fit not shorted", () => {
  const r = compute({ breaker_a: 15, volts: 120, device_w: 60 });
  assert.equal(r.devices_continuous, 24); // 1,440 / 60
  assert.equal(r.devices_max, 30); // 1,800 / 60
  // 1,440 / 120 is exactly 12; float slack keeps it from dropping to 11.
  assert.equal(compute({ device_w: 120 }).devices_continuous, 12);
  assert.equal(compute({}).devices_continuous, null);
});

test("NEC 220.14(I): 180 VA per receptacle yoke outside dwellings", () => {
  // 1,800 / 180 = 10 and 2,400 / 180 = 13.33 -> 13; 3,600 / 180 is exactly 20.
  assert.equal(compute({ breaker_a: 15, volts: 120 }).receptacles_180va, 10);
  assert.equal(compute({ breaker_a: 20, volts: 120 }).receptacles_180va, 13);
  assert.equal(compute({ breaker_a: 30, volts: 120 }).receptacles_180va, 20);
  assert.match(compute({ breaker_a: 20 }).note, /220\.14\(J\)/);
});

test("240 V and guards", () => {
  assert.equal(compute({ breaker_a: 30, volts: 240 }).continuous_w, 5760);
  for (const bad of [{ breaker_a: 0 }, { breaker_a: 201 }, { volts: 0 }, { volts: 601 }, { device_w: -1 }]) {
    assert.ok("error" in compute(bad), JSON.stringify(bad));
  }
});
