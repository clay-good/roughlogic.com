import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAcEnergyUse } from "../../calc-hvacservice.js";

// spec-v2067: running amps = kW x 1000 / volts.
test("spec-v2067: an AC's average running amps", () => {
  const a = computeAcEnergyUse({ tons: 3 });
  assert.ok(Math.abs(a.kw - 36 / 13.4) < 1e-12);
  assert.ok(Math.abs(a.running_amps - 36000 / 13.4 / 240) < 1e-9); // 11.19 A
  const b = computeAcEnergyUse({ tons: 3, seer2: 15.2, voltage_v: 208 });
  assert.ok(Math.abs(b.running_amps - 36000 / 15.2 / 208) < 1e-9); // 11.39 A
  assert.ok(Math.abs(computeAcEnergyUse({ tons: 5 }).running_amps - 18.66) < 0.01);
  assert.match(a.note, /MCA, not this, sizes the wire/);
  for (const bad of [0, -240, 601]) assert.match(computeAcEnergyUse({ tons: 3, voltage_v: bad }).error, /Voltage/);
});
