// Steam relief Napier capacity: value-pin (calc-steampressure.js).
//
// computeSteamPrvNapier: for saturated steam, Napier's choked capacity is W = 51.5 Cd A P1 (lb/hr, P1 psia).
//   Flow chokes when the downstream absolute pressure is below 58% of the upstream; the choked capacity depends
//   only on the upstream pressure. Below the critical drop the valve is not choked and the rated choked figure
//   is withheld. Expected values authored from the published Napier relation, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamPrvNapier as compute } from "../../calc-steampressure.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 in^2 orifice, 100 psia upstream, atmospheric downstream: choked", () => {
  const r = compute({ orifice_area_in2: 0.5, upstream_p_psia: 100, downstream_p_psia: 14.7, discharge_coeff: 0.9 });
  assert.ok(near(r.choked_capacity_lb_hr, 51.5 * 0.9 * 0.5 * 100), "W = 51.5 Cd A P1 = 2,317.5 lb/hr");
  assert.ok(near(r.choke_threshold_psia, 0.58 * 100), "chokes below 58 psia");
  assert.equal(r.choked, true, "14.7 < 58 psia");
  assert.ok(near(r.steam_capacity_lb_hr, 2317.5), "choked capacity is returned");
});

test("downstream above 58% of upstream is not choked; the figure is withheld", () => {
  const r = compute({ orifice_area_in2: 0.5, upstream_p_psia: 100, downstream_p_psia: 70, discharge_coeff: 0.9 });
  assert.equal(r.choked, false, "70 psia > 58 psia threshold");
  assert.equal(r.steam_capacity_lb_hr, null, "not choked -> no Napier figure");
  assert.ok(near(r.choked_capacity_lb_hr, 51.5 * 0.9 * 0.5 * 100), "the would-be choked figure is still reported");
});
