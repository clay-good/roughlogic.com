import { test } from "node:test";
import assert from "node:assert/strict";
import { computeGaussianDispersionScreen } from "../../calc-airquality.js";

// Gaussian plume ground-level screening concentration. Expected values authored
// from the published relations and exact unit conversions, NOT read from the
// code. The Pasquill-Gifford sigma_y / sigma_z come from the standard tabulated
// power-law fits (a code-side table), so the governing equation is verified
// against the returned sigmas, as for other table-coefficient correlations:
//   g/s = lb/hr * 453.59237 / 3600 ; m = ft * 0.3048
//   m/s = mph * 1609.344 / 3600 ; km = mi * 1.609344
//   C = Q / (pi * u * sy * sz) * exp(-H^2 / (2 sz^2))   (centreline, reflecting ground)
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const INPUT = { emission_rate_lb_hr: 10, effective_height_ft: 164, wind_mph: 11.2, distance_mi: 0.621, stability_class: "D" };

test("exact US -> SI unit conversions", () => {
  const r = computeGaussianDispersionScreen(INPUT);
  assert.ok(near(r.emission_rate_g_s, 10 * 453.59237 / 3600));
  assert.ok(near(r.effective_height_m, 164 * 0.3048));
  assert.ok(near(r.wind_speed_m_s, 11.2 * 1609.344 / 3600));
  assert.ok(near(r.distance_km, 0.621 * 1.609344));
});

test("height exponential term = exp(-H^2 / 2 sz^2)", () => {
  const r = computeGaussianDispersionScreen(INPUT);
  const H = r.effective_height_m, sz = r.sigma_z_m;
  assert.ok(near(r.exponential_term, Math.exp(-(H * H) / (2 * sz * sz))));
  assert.ok(near(r.exponential_term, 0.28357783798496033, 1e-6));
});

test("centreline concentration = Q / (pi u sy sz) * exp term, ug = g x 1e6", () => {
  const r = computeGaussianDispersionScreen(INPUT);
  const c = (r.emission_rate_g_s / (Math.PI * r.wind_speed_m_s * r.sigma_y_m * r.sigma_z_m)) * r.exponential_term;
  assert.ok(near(r.concentration_g_m3, c));
  assert.ok(near(r.concentration_ug_m3, c * 1e6));
  assert.ok(near(r.concentration_ug_m3, 10.615295571071192, 1e-6));
});

test("the reported maximum is at least the concentration at the entered distance", () => {
  const r = computeGaussianDispersionScreen(INPUT);
  assert.ok(r.max_concentration_ug_m3 >= r.concentration_ug_m3 - 1e-9);
  assert.equal(typeof r.at_max, "boolean");
});

test("guards: Pasquill-Gifford range, positive emission/wind/distance, valid class", () => {
  assert.ok(computeGaussianDispersionScreen({ ...INPUT, distance_mi: 63 }).error); // past ~100 km
  assert.ok(computeGaussianDispersionScreen({ ...INPUT, emission_rate_lb_hr: 0 }).error);
  assert.ok(computeGaussianDispersionScreen({ ...INPUT, wind_mph: 0 }).error); // model breaks at calm
  assert.ok(computeGaussianDispersionScreen({ ...INPUT, stability_class: "Z" }).error);
});
