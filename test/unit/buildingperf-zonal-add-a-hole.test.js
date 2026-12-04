import { test } from "node:test";
import assert from "node:assert/strict";
import { computeZonalAddAHole } from "../../calc-buildingperf.js";

// BPI/RESNET "add-a-hole" zonal pressure diagnostic. Two leakage planes in
// series obey the power-law Q = C * dP^n with the field exponent n = 0.65.
// Opening a hole in one plane and re-reading adds the missing equation: the
// unopened plane carries the whole flow change at an unchanged coefficient.
// Expected values authored from that model, NOT read from the code:
//   hole in HOUSE plane:  C_zo = dQ / (za^n - zb^n),  C_hz = C_zo * zb^n / hzb^n
//   hole in OUTSIDE plane: C_hz = dQ / (hza^n - hzb^n), C_zo = C_hz * hzb^n / zb^n
//   path flow = C_hz * hzb^n ; per-plane CFM50 = C * house^n
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const N = 0.65;
const pw = (x) => Math.pow(x, N);

test("hole in the house plane: coefficients from the power-law balance", () => {
  const H = 50, zb = 20, za = 35, cb = 2000, ca = 2600;
  const r = computeZonalAddAHole({ house_pressure_pa: H, hole_side: "house", zone_before_pa: zb, zone_after_pa: za, cfm_before: cb, cfm_after: ca });
  const dQ = ca - cb, hzb = H - zb;
  const c_zo = dQ / (pw(za) - pw(zb));
  const c_hz = c_zo * pw(zb) / pw(hzb);
  assert.equal(r.flow_change_cfm, 600);
  assert.ok(near(r.path_flow_cfm, c_hz * pw(hzb)));
  assert.ok(near(r.house_to_zone_cfm50, c_hz * pw(H)));
  assert.ok(near(r.zone_to_outside_cfm50, c_zo * pw(H)));
  assert.ok(near(r.path_flow_cfm, 1367.6308785419708));
  assert.ok(near(r.house_to_zone_cfm50, 1906.2093043567816));
  assert.ok(near(r.zone_to_outside_cfm50, 2481.0179331600325));
  assert.ok(near(r.path_share_pct, 100 * (c_hz * pw(hzb)) / cb));
  assert.equal(r.small_change, false);
});

test("hole in the outside plane: the house plane coefficient is fixed by dQ", () => {
  const H = 50, zb = 30, za = 15, cb = 2000, ca = 2500;
  const r = computeZonalAddAHole({ house_pressure_pa: H, hole_side: "outside", zone_before_pa: zb, zone_after_pa: za, cfm_before: cb, cfm_after: ca });
  const dQ = ca - cb, hzb = H - zb, hza = H - za;
  const c_hz = dQ / (pw(hza) - pw(hzb));
  const c_zo = c_hz * pw(hzb) / pw(zb);
  assert.ok(near(r.path_flow_cfm, c_hz * pw(hzb)));
  assert.ok(near(r.house_to_zone_cfm50, c_hz * pw(H)));
  assert.ok(near(r.zone_to_outside_cfm50, c_zo * pw(H)));
  assert.ok(near(r.path_flow_cfm, 1139.6923987849757));
});

test("a zone move under a tenth of house pressure is flagged small", () => {
  const r = computeZonalAddAHole({ house_pressure_pa: 50, hole_side: "house", zone_before_pa: 20, zone_after_pa: 24, cfm_before: 2000, cfm_after: 2100 });
  assert.equal(r.small_change, true); // 4 Pa < 0.1 * 50
});

test("guards: both zone readings required, direction must match the hole side", () => {
  assert.ok(computeZonalAddAHole({ house_pressure_pa: 50, hole_side: "house", zone_before_pa: null, zone_after_pa: 40, cfm_before: 2000, cfm_after: 2600 }).error);
  // house-side hole must raise the zone reading toward house pressure
  assert.ok(computeZonalAddAHole({ house_pressure_pa: 50, hole_side: "house", zone_before_pa: 30, zone_after_pa: 20, cfm_before: 2000, cfm_after: 2600 }).error);
  // flow after must exceed flow before
  assert.ok(computeZonalAddAHole({ house_pressure_pa: 50, hole_side: "house", zone_before_pa: 20, zone_after_pa: 35, cfm_before: 2000, cfm_after: 1900 }).error);
});
