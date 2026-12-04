// NFPA 291 hydrant rated flow at 20 psi: value-pin (calc-firewater.js).
//
// computeHydrantAvailableFlow: QR = QF x (hr/hf)^0.54, hf = static-residual, hr = static-20. Only the
//   generic sweeps drove it. Values authored from NFPA 291, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydrantAvailableFlow as compute } from "../../calc-firewater.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("static 70, residual 50, QF 1000 gpm", () => {
  const r = compute({ static_psi: 70, residual_psi: 50, qf_gpm: 1000 });
  assert.ok(near(r.hf_psi, 20), "test drop 20 psi");
  assert.ok(near(r.hr_psi, 50), "drop to 20 psi rated residual");
  assert.ok(near(r.qr_gpm, 1000 * Math.pow(50 / 20, 0.54)), "rated flow 1640 gpm");
  assert.equal(r.hydrant_class, "AA (light blue)", "class AA >= 1500 gpm");
});

test("Guards: residual at/above static, static at/below 20", () => {
  assert.ok(compute({ static_psi: 70, residual_psi: 70, qf_gpm: 1000 }).error, "residual must drop");
  assert.ok(compute({ static_psi: 20, residual_psi: 10, qf_gpm: 1000 }).error, "static must exceed 20");
});
