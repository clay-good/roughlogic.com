// Gas appliance connection screen (IFGC 409/408/411): value-pin (calc-gas.js).
//
// computeGasApplianceConnection: shutoff must be in the same room, within 6 ft, and upstream (409.5.1);
//   a sediment trap is required (408.4) unless the appliance type is exempt (range, dryer, illuminating,
//   decorative-vented, gas-fireplace, outdoor-grill) or one is built in; the connector is <= 6 ft for
//   every appliance (411.1.3.1, 2021/2027). Ranges and dryers are movable: trap-exempt AND get the
//   behind-appliance accessibility allowance. Authored from the IFGC, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasApplianceConnection as compute } from "../../calc-gas.js";

test("a compliant hard-connected furnace passes", () => {
  const r = compute({ appliance: "furnace", shutoff_same_room: "yes", shutoff_distance_ft: 3, shutoff_upstream: "yes", trap_present: "yes", connector_length_ft: 5 });
  assert.equal(r.movable, false);
  assert.equal(r.distance_ok, true, "3 <= 6");
  assert.equal(r.shutoff_ok, true);
  assert.equal(r.trap_required, true, "furnace is not exempt");
  assert.equal(r.trap_ok, true);
  assert.equal(r.connector_ok, true, "5 <= 6");
  assert.equal(r.passes, true);
});

test("the 6 ft connector limit applies to every appliance (not 3 ft)", () => {
  const r = compute({ appliance: "furnace", shutoff_same_room: "yes", shutoff_distance_ft: 3, shutoff_upstream: "yes", trap_present: "yes", connector_length_ft: 5.5 });
  assert.equal(r.connector_limit_ft, 6);
  assert.equal(r.connector_ok, true, "5.5 ft would fail the old 3 ft rule, passes the 6 ft rule");
});

test("a shutoff past 6 ft fails on distance", () => {
  const r = compute({ appliance: "water-heater", shutoff_same_room: "yes", shutoff_distance_ft: 8, shutoff_upstream: "yes", trap_present: "yes", connector_length_ft: 4 });
  assert.equal(r.distance_ok, false, "8 > 6");
  assert.ok(near6(r.shutoff_distance_deficit_ft, 2), "8 - 6");
  assert.equal(r.shutoff_ok, false);
  assert.equal(r.passes, false);
});

function near6(a, b) { return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)); }

test("a range is movable: trap-exempt and no trap required", () => {
  const r = compute({ appliance: "range", shutoff_same_room: "yes", shutoff_distance_ft: 2, shutoff_upstream: "yes", trap_present: "no", connector_length_ft: 5 });
  assert.equal(r.movable, true);
  assert.equal(r.trap_exempt, true);
  assert.equal(r.trap_required, false);
  assert.equal(r.trap_ok, null, "not evaluated when exempt");
  assert.equal(r.passes, true, "missing trap is fine on an exempt appliance");
});

test("a furnace with no sediment trap fails", () => {
  const r = compute({ appliance: "furnace", shutoff_same_room: "yes", shutoff_distance_ft: 3, shutoff_upstream: "yes", trap_present: "no", connector_length_ft: 4 });
  assert.equal(r.trap_required, true);
  assert.equal(r.trap_ok, false);
  assert.equal(r.passes, false);
});

test("an over-length connector fails", () => {
  const r = compute({ appliance: "furnace", shutoff_same_room: "yes", shutoff_distance_ft: 3, shutoff_upstream: "yes", trap_present: "yes", connector_length_ft: 8 });
  assert.equal(r.connector_ok, false, "8 > 6");
  assert.ok(near6(r.connector_over_ft, 2), "8 - 6");
  assert.equal(r.passes, false);
});
