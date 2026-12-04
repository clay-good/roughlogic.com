import test from "node:test";
import assert from "node:assert/strict";
import { computeIdealGasLaw as compute } from "../../calc-lab.js";

// Expected values authored from the ideal gas law PV = nRT, with
// R = 0.0820573 L atm/(mol K) and temperature in kelvin (entered in C). One mole
// fills 22.414 L at STP (0 C, 1 atm) and 24.465 L at 25 C, 1 atm.
const R = 0.0820573;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("solve for moles: 24.465 L at 1 atm, 25 C is one mole", () => {
  const Tk = 25 + 273.15;
  const r = compute({ solve_for: "moles", pressure_atm: 1, volume_l: 24.465, temperature_c: 25 });
  assert.ok(near(r.moles, 1 * 24.465 / (R * Tk))); // ~1.0 mol
  assert.ok(Math.abs(r.moles - 1) < 1e-4);
  assert.ok(near(r.molar_volume_l, 24.465 / r.moles)); // 24.465 L/mol
  assert.ok(near(r.temperature_k, Tk));
});

test("solve for pressure: one mole in 22.414 L at 0 C is 1 atm", () => {
  const Tk = 0 + 273.15;
  const r = compute({ solve_for: "pressure", moles: 1, volume_l: 22.414, temperature_c: 0 });
  assert.ok(near(r.pressure_atm, 1 * R * Tk / 22.414)); // ~1.0 atm (STP)
  assert.ok(Math.abs(r.pressure_atm - 1) < 1e-4);
});

test("solve for temperature: 1 atm x 22.414 L / (1 mol x R) is 273.15 K", () => {
  const r = compute({ solve_for: "temperature", pressure_atm: 1, volume_l: 22.414, moles: 1 });
  assert.ok(near(r.temperature_k, 1 * 22.414 / (1 * R))); // ~273.15 K
  assert.ok(near(r.temperature_c, r.temperature_k - 273.15));
});
