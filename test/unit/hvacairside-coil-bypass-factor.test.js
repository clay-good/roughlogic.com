// Coil bypass / contact factor: value-pin (calc-hvacairside.js).
//
// computeCoilBypassFactor: BF = (t_lvg - t_adp)/(t_ent - t_adp), CF = 1 - BF, with the apparatus dew
//   point the effective coil-surface temperature. Authored from the bypass-factor definition, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoilBypassFactor as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("80 F entering, 55 F leaving, 50 F ADP", () => {
  const r = compute({ t_ent_f: 80, t_lvg_f: 55, t_adp_f: 50 });
  assert.ok(near(r.bf, (55 - 50) / (80 - 50)), "5/30 = 0.1667");
  assert.ok(near(r.cf, 1 - (55 - 50) / (80 - 50)), "0.8333 contact");
});

test("Guards: entering not above ADP, leaving outside [ADP, entering]", () => {
  assert.ok(compute({ t_ent_f: 50, t_lvg_f: 55, t_adp_f: 50 }).error, "entering > ADP");
  assert.ok(compute({ t_ent_f: 80, t_lvg_f: 45, t_adp_f: 50 }).error, "leaving >= ADP (BF in [0,1])");
});
