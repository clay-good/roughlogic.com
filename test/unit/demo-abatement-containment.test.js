import test from "node:test";
import assert from "node:assert/strict";
import { computeAbatementContainment as compute } from "../../calc-demo.js";

// Expected values authored from the asbestos/lead abatement containment take-off:
// poly = (floor_sf x floor_layers + wall_sf x wall_layers) x 1.10 (10% overlap);
// required airflow = volume x ACH / 60 (cfm); negative-air machines = ceil(req/each);
// waste bags = ceil(debris_cy x 27 / (4.4 x 0.7)) -- a 33-gal bag holds 4.4 ft^3
// brim-full but is filled to ~70%.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 20x15x10 room, 4 ACH, 1500 cfm NAMs, 5 cy debris", () => {
  const len = 20, wid = 15, ht = 10;
  const floorSf = len * wid, wallSf = 2 * (len + wid) * ht;
  const r = compute({ room_len_ft: 20, room_wid_ft: 15, room_ht_ft: 10, ach_target: 4, nam_cfm: 1500, debris_cy: 5, floor_layers: 2, wall_layers: 1 });
  assert.equal(r.volume_cf, len * wid * ht); // 3000
  assert.ok(near(r.poly_sf, (floorSf * 2 + wallSf * 1) * 1.10)); // (600 + 700) x 1.1 = 1430
  assert.ok(near(r.req_cfm, 3000 * 4 / 60)); // 200 cfm
  assert.equal(r.nam_count, Math.ceil(200 / 1500)); // 1 machine
  assert.equal(r.waste_bags, Math.ceil(5 * 27 / (4.4 * 0.7))); // 44 bags
});
