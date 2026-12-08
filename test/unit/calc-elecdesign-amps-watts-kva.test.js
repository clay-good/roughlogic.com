// spec-v2018 amps-watts-kva: the power triangle. Expected values are worked by
// hand from S = V x I (single-phase) or sqrt(3) x V x I (three-phase).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAmpsWattsKva as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("single-phase: 5,000 W at 240 V is 20.83 A; 20 A at 120 V is 2,400 W", () => {
  near(compute({ watts: 5000, volts: 240 }).amps, 20.833333333, 1e-6);
  const r = compute({ amps: 20, watts: 0, volts: 120 });
  near(r.watts, 2400);
  near(r.kva, 2.4);
  near(r.kvar, 0);
});

test("three-phase: 50 kVA at 480 V is 60.14 A; 30 A at 208 V and pf 0.85 is 10.81 kVA, 9,187 W, 5.69 kVAR", () => {
  near(compute({ phase: "three", volts: 480, kva: 50, watts: 0 }).amps, 60.1407, 1e-4);
  const r = compute({ phase: "three", volts: 208, amps: 30, watts: 0, power_factor: 0.85 });
  near(r.kva, 10.808, 1e-3);
  near(r.watts, 9186.8, 0.1);
  near(r.kvar, 5.6935, 1e-4);
});

test("power factor below 1 raises the current for the same watts", () => {
  const unity = compute({ watts: 10000, volts: 240 }).amps;
  const lagging = compute({ watts: 10000, volts: 240, power_factor: 0.8 }).amps;
  near(lagging, unity / 0.8);
});

test("round trip: amps -> watts -> amps returns the input", () => {
  for (const phase of ["single", "three"]) {
    const w = compute({ phase, volts: 480, amps: 37, watts: 0, power_factor: 0.9 }).watts;
    near(compute({ phase, volts: 480, watts: w, power_factor: 0.9 }).amps, 37, 1e-9);
  }
});

test("exactly one of amps, watts, or kVA", () => {
  assert.match(compute({ amps: 10, watts: 5000 }).error, /exactly one/);
  // Amps alone solves the watts; the 5,000 W example is for a call with none.
  assert.equal(compute({ amps: 10, volts: 120 }).watts, 1200);
  assert.match(compute({ watts: 0 }).error, /exactly one/);
});
