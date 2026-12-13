import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRoomSupplyCfm } from "../../calc-hvacairside.js";
import { computeInfiltrationLoad } from "../../calc-hvacservice.js";

const near = (a, b, tol) => Math.abs(a - b) <= tol;

// spec-v2068: CFM = Q_sensible / (1.08 x dT).
test("spec-v2068: the 1.08 constant is standard air's density x specific heat x 60", () => {
  // 0.075 lb/ft^3 x 0.24 Btu/lb-F x 60 min/hr = 1.08 Btu/hr per cfm-F.
  const r = computeRoomSupplyCfm({ room_sensible_btuh: 6000, delta_t_f: 20 });
  assert.ok(near(r.cfm, 6000 / (0.075 * 0.24 * 60 * 20), 1e-9)); // 277.8 cfm
  // 12,000 Btu/hr (a ton, all sensible) at 20 F is 555.6 cfm -- the familiar
  // ~400 cfm/ton figure is for a ~0.75 sensible heat ratio at the coil.
  assert.ok(near(computeRoomSupplyCfm({ room_sensible_btuh: 12000 }).cfm, 555.56, 0.01));
  // Heating at a 50 F rise needs far less air for the same load.
  assert.ok(near(computeRoomSupplyCfm({ room_sensible_btuh: 6000, delta_t_f: 50 }).cfm, 111.11, 0.01));
});

test("spec-v2068: the airflow carries back the load it was sized for", () => {
  // Round trip through a sibling's own sensible equation (Qs = 1.08 CFM dT).
  for (const [q, dt] of [[6000, 20], [2500, 18], [15000, 35]]) {
    const { cfm } = computeRoomSupplyCfm({ room_sensible_btuh: q, delta_t_f: dt });
    assert.ok(near(computeInfiltrationLoad({ cfm, delta_t_f: dt }).q_sensible, q, 1e-6));
  }
});

test("spec-v2068: a blank load is asked for, and the difference is bounded", () => {
  assert.match(computeRoomSupplyCfm({}).error, /sensible load/);
  for (const bad of [{ room_sensible_btuh: 0 }, { room_sensible_btuh: -5 }, { room_sensible_btuh: 2e6 }, { delta_t_f: 4 }, { delta_t_f: 81 }]) {
    assert.ok("error" in computeRoomSupplyCfm({ room_sensible_btuh: 6000, ...bad }), JSON.stringify(bad));
  }
  assert.match(computeRoomSupplyCfm({ room_sensible_btuh: 6000 }).note, /SENSIBLE load/);
});
