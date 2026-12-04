import test from "node:test";
import assert from "node:assert/strict";
import { computeTempHousingParkDemand as compute } from "../../calc-relief.js";

// Expected values authored from the NEC: a travel-trailer park is Article 551,
// where a 50 A site is 12,000 VA in the 2017 and later editions (9,600 VA before),
// a 30 A site 3,600 VA, a 20 A-only site 2,400 VA, and a tent site 600 VA, all
// times the Table 551.73(A) demand factor. A manufactured-home park is Article
// 550 at 16,000 VA per lot (or more) times the Table 550.31 factor.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 fifty-amp RV sites on the 2017+ value, with the pre-2017 comparison", () => {
  const r = compute({
    sites_50a_count: 100, nec_edition: "nec_2017_and_later",
    rv_demand_factor: 0.41, service_voltage_v: 240, phase: "single_phase",
  });
  assert.equal(r.rv_sites_count, 100);
  assert.equal(r.site_50a_va, 12000); // 2017 and later
  assert.equal(r.rv_connected_va, 100 * 12000); // 1,200,000 VA
  assert.ok(near(r.rv_demand_va, 1200000 * 0.41)); // 492,000 VA
  assert.ok(near(r.rv_current_a, 1200000 * 0.41 / 240)); // 2050 A
  // Pre-2017 used 9,600 VA per 50 A site; the 2017 change is a 25% increase.
  assert.ok(near(r.rv_other_edition_demand_va, 100 * 9600 * 0.41)); // 393,600 VA
  assert.ok(near(r.edition_change_pct, 100 * (12000 - 9600) / 9600)); // 25%
});

test("20 manufactured-home lots at the 16,000 VA floor", () => {
  const r = compute({ mh_lots_count: 20, mh_lot_va: 16000, mh_demand_factor: 0.24, service_voltage_v: 240 });
  assert.equal(r.mh_entered, true);
  assert.equal(r.mh_lot_va_used, 16000); // the 550.31 minimum, entered value not below it
  assert.equal(r.mh_lot_floor_applied, false);
  assert.equal(r.mh_connected_va, 20 * 16000); // 320,000 VA
  assert.ok(near(r.mh_demand_va, 320000 * 0.24)); // 76,800 VA
  assert.ok(near(r.mh_current_a, 320000 * 0.24 / 240)); // 320 A
});

test("a per-lot load below 16,000 VA is floored up to the 550.31 minimum", () => {
  const r = compute({ mh_lots_count: 10, mh_lot_va: 10000, mh_demand_factor: 0.5, service_voltage_v: 240 });
  assert.equal(r.mh_lot_va_used, 16000); // floored up from 10,000
  assert.equal(r.mh_lot_floor_applied, true);
  assert.equal(r.mh_connected_va, 10 * 16000); // 160,000 VA
});
