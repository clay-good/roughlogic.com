// Internal heat gains (Manual J): value-pin (calc-hvacsystems.js).
//
// computeInternalHeatGains: people sensible/latent = occupants * per-person; lighting/equipment = W *
//   3.412 * use factor; sensible = people_s + lighting + equipment; total = sensible + people latent.
//   Only the generic sweeps drove it. Values authored from the Manual J internal-gain method, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInternalHeatGains as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 people (250/200), 1000 W lighting, 500 W equipment, use 1.0", () => {
  const r = compute({ occupants: 5, sens_per_person: 250, lat_per_person: 200, lighting_w: 1000, equipment_w: 500, use_factor: 1.0 });
  assert.ok(near(r.q_people_sensible, 5 * 250), "occupants x sensible");
  assert.ok(near(r.q_people_latent, 5 * 200), "occupants x latent");
  assert.ok(near(r.q_lighting, 1000 * 3.412), "W x 3.412");
  assert.ok(near(r.q_equipment, 500 * 3.412), "W x 3.412");
  assert.ok(near(r.q_sensible, 1250 + 3412 + 1706), "sum of sensible");
  assert.ok(near(r.q_total, 6368 + 1000), "sensible + latent");
});

test("Use factor scales the lighting and equipment, not the people", () => {
  const r = compute({ occupants: 5, lighting_w: 1000, equipment_w: 500, use_factor: 0.5 });
  assert.ok(near(r.q_lighting, 1000 * 3.412 * 0.5), "half the lighting gain");
  assert.ok(near(r.q_people_sensible, 5 * 250), "people unaffected by use factor");
});

test("Guards: negative counts/power, use factor out of 0..1", () => {
  assert.ok(compute({ occupants: -1 }).error, "negative occupants");
  assert.ok(compute({ occupants: 5, lighting_w: -1 }).error, "negative lighting");
  assert.ok(compute({ occupants: 5, use_factor: 1.5 }).error, "use factor > 1");
});
