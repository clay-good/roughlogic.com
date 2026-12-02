// NESC loading districts: value hold (calc-lineworker.js).
//
// _NESC_DISTRICTS holds the NESC Rule 250B loading-district parameters (radial
// ice, wind pressure, the K constant, and design temperature) used to compute a
// conductor's design load. The mutation screen (docs/table-mutation-screen.md)
// found 4 of its 12 numbers held by no test. A wrong district parameter
// under-states the storm load on the line.
//
// The expected values are authored from NESC Table 250-1, not copied from the
// code: Heavy 0.50 in / 4 psf / K 0.30 / 0 F, Medium 0.25 / 4 / 0.20 / 15 F,
// Light 0.00 / 9 / 0.05 / 30 F. The table is internal, so each district is driven
// through computeNescDistrictLoading, which returns the preset parameters.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNescDistrictLoading } from "../../calc-lineworker.js";

// NESC Table 250-1: district -> [ice_in, wind_psf, k, temp_f].
const NESC_250_1 = {
  1: { name: "Heavy", ice_in: 0.5, wind_psf: 4, k: 0.3, temp_f: 0 },
  2: { name: "Medium", ice_in: 0.25, wind_psf: 4, k: 0.2, temp_f: 15 },
  3: { name: "Light", ice_in: 0.0, wind_psf: 9, k: 0.05, temp_f: 30 },
};

const loading = (district) => computeNescDistrictLoading({ bare_diameter_in: 1, bare_weight_lb_per_ft: 1, district });

test("NESC Table 250-1: each district's parameters match the standard", () => {
  for (const [d, p] of Object.entries(NESC_250_1)) {
    const r = loading(Number(d));
    assert.equal(r.district_name, p.name, `district ${d} name`);
    assert.equal(r.ice_in, p.ice_in, `district ${d} ice`);
    assert.equal(r.wind_psf, p.wind_psf, `district ${d} wind`);
    assert.equal(r.k_lb_per_ft, p.k, `district ${d} K`);
    assert.equal(r.design_temp_f, p.temp_f, `district ${d} temp`);
  }
});

test("NESC districts: colder/icier heavy, windier/warmer light -- the trends hold", () => {
  const h = loading(1), m = loading(2), l = loading(3);
  // Ice decreases Heavy -> Medium -> Light (Light is bare).
  assert.ok(h.ice_in > m.ice_in && m.ice_in > l.ice_in, "ice falls Heavy -> Medium -> Light");
  assert.equal(l.ice_in, 0, "Light district has no ice");
  // The K constant falls the same way.
  assert.ok(h.k_lb_per_ft > m.k_lb_per_ft && m.k_lb_per_ft > l.k_lb_per_ft, "K falls Heavy -> Light");
  // Design temperature rises Heavy -> Light, and the Light wind is the highest.
  assert.ok(h.design_temp_f < m.design_temp_f && m.design_temp_f < l.design_temp_f, "temperature rises Heavy -> Light");
  assert.ok(l.wind_psf > h.wind_psf, "Light district has the highest wind pressure");
});
