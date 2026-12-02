// ACI 318-19 tied-column concentric axial strength: value-pin (calc-concrete.js).
//
// computeRcColumnAxial is the ACI 318-19 22.4.2 axial strength of a short tied
// column: Po = 0.85*f'c*(Ag - Ast) + fy*Ast (fy capped at 80,000 psi), with the
// design cap phi*Pn,max = 0.80*0.65*Po. Only the generic bounds sweeps drove it;
// no test pinned the values. They are the ACI 22.4.2 equations, not read from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcColumnAxial } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { b_in: 16, h_in: 16, fc_psi: 4000, fy_psi: 60000, ast_in2: 6.32 };

test("Po = 0.85 f'c (Ag - Ast) + fy Ast; phi Pn,max = 0.80*0.65*Po", () => {
  const r = computeRcColumnAxial(base);
  assert.ok(near(r.ag_in2, 16 * 16), "Ag = b h");
  assert.ok(near(r.rho_g, 6.32 / 256), "rho_g = Ast/Ag");
  assert.ok(/within/i.test(r.rho_flag), "2.47% is within 1-8%");
  const po = 0.85 * 4000 * (256 - 6.32) + 60000 * 6.32;
  assert.ok(near(r.po_kip, po / 1000), "Po formula");
  assert.ok(Math.abs(r.po_kip - 1228.11) < 0.01, `~1228 kip, got ${r.po_kip}`);
  assert.ok(near(r.phi_pn_kip, 0.80 * 0.65 * po / 1000), "phi Pn,max = 0.52 Po");
  assert.ok(Math.abs(r.phi_pn_kip - 638.62) < 0.01, `~638.6 kip, got ${r.phi_pn_kip}`);
});

test("fy is capped at 80,000 psi in Po (22.4.2.1)", () => {
  const g100 = computeRcColumnAxial({ ...base, fy_psi: 100000 });
  const capped = 0.85 * 4000 * (256 - 6.32) + 80000 * 6.32;
  assert.ok(near(g100.po_kip, capped / 1000), "Grade 100 credited at 80 ksi");
  assert.ok(g100.po_kip < (0.85 * 4000 * (256 - 6.32) + 100000 * 6.32) / 1000, "below the uncapped value");
});

test("The longitudinal steel ratio flag follows the 1-8% band", () => {
  assert.ok(/below/i.test(computeRcColumnAxial({ ...base, ast_in2: 2.0 }).rho_flag), "0.78% below 1%");
  assert.ok(/above/i.test(computeRcColumnAxial({ ...base, ast_in2: 22 }).rho_flag), "8.6% above 8%");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcColumnAxial({ ...base, b_in: 0 }).error, "b <= 0");
  assert.ok(computeRcColumnAxial({ ...base, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeRcColumnAxial({ ...base, ast_in2: 0 }).error, "Ast <= 0");
  assert.ok(computeRcColumnAxial({ ...base, ast_in2: 300 }).error, "Ast >= Ag");
});
