// spec-v2035 led-resistor, authored from Ohm's law and the E12 series, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLedResistor } from "../../calc-stage.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);

test("led-resistor: one red LED on 12 V", () => {
  // (12 - 2) / 0.020 = 500 ohms; the next E12 value up is 560. I = 10 / 560 = 17.857 mA.
  // P = 0.017857^2 x 560 = 0.1786 W; 2x = 0.357 W -> 1/2 W.
  const r = computeLedResistor({});
  near(r.resistance_ohms, 500, 1e-9, "exact");
  assert.equal(r.standard_ohms, 560);
  near(r.led_current_ma, 17.857, 0.001, "current");
  near(r.resistor_power_w, 0.17857, 1e-5, "heat");
  assert.equal(r.rating_w, 0.5);
});

test("led-resistor: three in series, and values that land on a decade boundary", () => {
  // (12 - 6) / 0.020 = 300 -> 330 ohms, 18.18 mA, 0.109 W -> 1/4 W.
  const a = computeLedResistor({ leds_in_series: 3 });
  assert.equal(a.standard_ohms, 330);
  assert.equal(a.rating_w, 0.25);
  // (5 - 3.2) / 0.020 = 90 ohms: no E12 value between 82 and 90, so the next is 100.
  assert.equal(computeLedResistor({ supply_voltage_v: 5, forward_voltage_v: 3.2 }).standard_ohms, 100);
  // An exact E12 value stays put: (12 - 2) / (10 / 470) = 470.
  assert.equal(computeLedResistor({ current_ma: 1000 * 10 / 470 }).standard_ohms, 470);
});

test("led-resistor: a string that needs more than the supply is refused", () => {
  assert.ok("error" in computeLedResistor({ leds_in_series: 6 }));
});
