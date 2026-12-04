// Saturated steam properties: value-pin (calc-steamplant.js).
//
// computeSaturatedSteamProperties: the saturated steam table (IAPWS-IF97). absolute = gauge + atmosphere.
//   Expected values authored from a published US saturated-steam table (enthalpies from liquid water at 32 F),
//   compared within table-rounding tolerance -- not read from the code. At 14.696 psia Tsat = 212 F, hf = 180.1,
//   hfg = 970.3, hg = 1150.4 BTU/lb, vg = 26.80 ft^3/lb; latent heat falls as pressure rises. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSaturatedSteamProperties as compute } from "../../calc-steamplant.js";

const approx = (a, b, tol) => Math.abs(a - b) <= tol;

test("atmospheric (0 psig, 14.696 psia) matches the published steam table", () => {
  const r = compute({ gauge_pressure_psig: 0 });
  assert.ok(approx(r.absolute_pressure_psia, 14.696, 1e-9), "absolute = gauge + atmosphere");
  assert.ok(approx(r.sat_temp_f, 212.0, 0.1), "boiling point 212 F");
  assert.ok(approx(r.hf_btulb, 180.1, 0.3), "saturated liquid enthalpy");
  assert.ok(approx(r.hfg_btulb, 970.3, 0.3), "latent heat of vaporization");
  assert.ok(approx(r.hg_btulb, 1150.4, 0.3), "saturated vapor enthalpy");
  assert.ok(approx(r.spec_vol_ft3lb, 26.80, 0.05), "vg = 26.80 ft^3/lb");
});

test("100 psig (114.696 psia): hotter, denser, with less latent heat", () => {
  const r = compute({ gauge_pressure_psig: 100 });
  assert.ok(approx(r.sat_temp_f, 337.9, 0.2), "Tsat ~ 338 F");
  assert.ok(approx(r.hg_btulb, 1190.0, 0.3), "hg ~ 1190 BTU/lb");
  const atm = compute({ gauge_pressure_psig: 0 });
  assert.ok(r.hfg_btulb < atm.hfg_btulb, "latent heat falls as pressure rises");
  assert.ok(r.spec_vol_ft3lb < atm.spec_vol_ft3lb, "high-pressure steam takes far less volume");
});

test("a negative gauge pressure is a vacuum", () => {
  const r = compute({ gauge_pressure_psig: -10 });
  assert.equal(r.is_vacuum, true);
  assert.ok(approx(r.absolute_pressure_psia, 4.696, 1e-9), "below atmospheric");
});
