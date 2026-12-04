// Surface-supplied (umbilical) air supply: value-pin (calc-diving.js).
//
// computeUmbilicalAirSupply: per-diver demand scfm = rate_acfm x absolute pressure (1 + depth/33) (Navy
//   Diving Manual 13-8.1); required = per-diver x divers; max depth = 33 x (compressor/(rate x divers) - 1);
//   reserve = rate x ata x minutes x divers; the volume tank only delivers gas above bottom pressure
//   (depth/33 x 14.7 psig). Expected values authored from those relations, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUmbilicalAirSupply as compute } from "../../calc-diving.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 divers at 100 ft, 1.4 acfm each, 60 scfm compressor, 50 cuft/200 psi tank", () => {
  const r = compute({ diver_count: 3, depth_ft: 100, rate_per_diver_acfm: 1.4, compressor_scfm: 60, alt_depth_ft: 60, reserve_minutes: 10, volume_tank_cuft: 50, tank_pressure_psi: 200, feet_per_atm: 33 });
  const ata = 1 + 100 / 33;
  assert.ok(near(r.depth_ata, ata), "4.03 ata");
  assert.ok(near(r.per_diver_scfm, 1.4 * ata), "scfm = ata x acfm ~ 5.64");
  assert.ok(near(r.required_scfm, 1.4 * ata * 3), "~ 16.93 scfm for the spread");
  assert.ok(near(r.compressor_margin_scfm, 60 - 1.4 * ata * 3), "~ 43.07 scfm margin");
  assert.ok(near(r.max_depth_ft, 33 * (60 / (1.4 * 3) - 1)), "compressor supports ~ 438 ft");
  assert.ok(near(r.reserve_per_diver_cuft, 1.4 * ata * 10), "~ 56.42 cuft each");
  assert.ok(near(r.reserve_required_cuft, 1.4 * ata * 10 * 3), "~ 169.3 cuft for every diver");
  // The tank delivers only gas above bottom pressure (100/33 x 14.7 psig).
  const bottomPsig = 100 / 33 * 14.7;
  assert.ok(near(r.tank_free_gas_cuft, 50 * (200 - bottomPsig) / 14.7), "~ 528.8 cuft free gas");
});

test("the reserve is for every diver, standby included (not one diver's worth)", () => {
  const r = compute({ diver_count: 3, depth_ft: 100, rate_per_diver_acfm: 1.4, compressor_scfm: 60, alt_depth_ft: 60, reserve_minutes: 10, volume_tank_cuft: 50, tank_pressure_psi: 200, feet_per_atm: 33 });
  assert.ok(near(r.reserve_required_cuft, 3 * r.reserve_per_diver_cuft), "reserve scales with the diver count");
});
