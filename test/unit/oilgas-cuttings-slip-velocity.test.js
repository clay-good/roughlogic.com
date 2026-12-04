import test from "node:test";
import assert from "node:assert/strict";
import { computeCuttingsSlipVelocity as compute } from "../../calc-oilgas.js";

// Expected values authored from Moore's cuttings-slip correlation. A settling
// cutting obeys Newton's law v_s^2 = 4 g d (rho_s - rho_f) / (3 Cd rho_f), with a
// friction factor Cd that depends on the particle Reynolds number: 40/Re laminar,
// 22/sqrt(Re) transitional, 1.5 turbulent. The governing regime is the one giving
// the smallest slip velocity. Here rho_s = SG x 8.3454 ppg (fresh-water density).
// The net rise is the annular velocity less the slip; transport ratio = net/annular.
const G = 32.2, WATER = 8.3454;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 0.25 in cutting, SG 2.6, 10 ppg mud, 20 cP, 120 ft/min annulus", () => {
  const d = 0.25, sg = 2.6, mud = 10, mu = 20, av = 120;
  const r = compute({
    cutting_diameter_in: 0.25, cutting_sg: 2.6, mud_weight_ppg: 10,
    viscosity_mode: "apparent", apparent_viscosity_cp: 20, annular_velocity_ft_min: 120,
  });
  assert.equal(r.apparent_viscosity_used_cp, 20); // passed through in apparent mode
  // This case lands in the transitional regime (smallest of the three forms).
  assert.match(r.slip_verdict, /transitional slip \(friction factor 22\/sqrt\(Re\)\)/);
  // Newton's law with the transitional friction factor Cd = 22/sqrt(Re), using the
  // reported particle Reynolds number, in a density ratio (ppg cancels).
  const rhoS = sg * WATER, buoyancy = (rhoS - mud) / mud;
  const Cd = 22 / Math.sqrt(r.particle_reynolds);
  const vSq = 4 * G * (d / 12) * buoyancy / (3 * Cd);
  assert.ok(near(r.slip_velocity_fps, Math.sqrt(vSq), 1e-3)); // ~0.640 ft/s
  // Unit and transport algebra.
  assert.ok(near(r.slip_velocity_ft_min, r.slip_velocity_fps * 60));
  assert.ok(near(r.net_velocity_ft_min, av - r.slip_velocity_ft_min));
  assert.ok(near(r.transport_ratio, r.net_velocity_ft_min / av)); // ~0.68
});
