// Door-only parameters (a compute accepts them; the page never shows them) were
// unguarded: the page's min="0" could not protect a value only an agent sends.
// Found 2026-12-07 by negating every door-only numeric default through run().
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRacewayExpansion } from "../../calc-pipefit.js";
import { computeTapingCorrections } from "../../calc-survey.js";
import { computeEmployerPayrollTax } from "../../calc-accounting.js";

test("door-only guards: a negative physical constant or base is refused, not used", () => {
  const rw = { run_length_ft: 100, temp_range_f: 100 };
  assert.ok("error" in computeRacewayExpansion({ ...rw, threshold_in: -0.25 }));
  assert.ok(!("error" in computeRacewayExpansion(rw)));
  const tp = { l_ft: 100, t_f: 90, t0_f: 68 };
  assert.ok("error" in computeTapingCorrections({ ...tp, alpha_f: -6.45e-6 }));
  assert.ok("error" in computeTapingCorrections({ ...tp, e_psi: -29e6 }));
  // Steel tape, 22 F warm over 100 ft: +6.45e-6 x 22 x 100 = +0.01419 ft.
  assert.ok(Math.abs(computeTapingCorrections(tp).ct_ft - 6.45e-6 * 22 * 100) < 1e-12);
  const pt = { wages: 50000, ss_base: 176100 };
  assert.ok("error" in computeEmployerPayrollTax({ ...pt, futa_base: -7000 }));
  assert.ok(!("error" in computeEmployerPayrollTax(pt)));
});
