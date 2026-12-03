// Chimney theoretical and net draft (stack effect): value-pin (calc-hvacservice.js).
//
// computeChimneyDraft: the theoretical no-flow draft from the stack effect is
//   D = 0.52 x B x H x (1/T_o - 1/T_m), with B in psia, H in ft, and temperatures absolute
//   (Rankine = F + 460). The net available draft after flow and fitting losses = net_factor x D
//   (0.5 to 0.8 typical). Only the generic sweeps drove it. The stack-effect coefficient is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChimneyDraft } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 ft stack, 60 F ambient, 350 F mean flue, 14.7 psia, 0.6 factor", () => {
  const r = computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: 60, mean_flue_temp_f: 350, baro_psia: 14.7, net_factor: 0.6 });
  const To = 60 + 460, Tm = 350 + 460;
  const theo = 0.52 * 14.7 * 30 * (1 / To - 1 / Tm);
  assert.ok(near(r.draft_theoretical_inwc, theo), "D = 0.52 B H (1/To - 1/Tm)");
  assert.ok(near(r.draft_net_inwc, 0.6 * theo), "net = factor x theoretical");
  assert.ok(r.draft_theoretical_inwc > 0 && r.draft_theoretical_inwc < 0.3, "sanity: a fraction of an inch of water");
});

test("Draft grows with stack height and with the flue-ambient temperature difference", () => {
  const base = computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: 60, mean_flue_temp_f: 350 });
  const taller = computeChimneyDraft({ stack_height_ft: 60, ambient_temp_f: 60, mean_flue_temp_f: 350 });
  const hotter = computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: 60, mean_flue_temp_f: 500 });
  assert.ok(near(taller.draft_theoretical_inwc, base.draft_theoretical_inwc * 2), "draft is linear in height");
  assert.ok(hotter.draft_theoretical_inwc > base.draft_theoretical_inwc, "a hotter flue draws harder");
});

test("Guards: missing temps, flue not above ambient, factor over 1, non-positive height/pressure", () => {
  assert.ok(computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: null, mean_flue_temp_f: 350 }).error, "missing ambient refused");
  assert.ok(computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: 350, mean_flue_temp_f: 60 }).error, "flue not above ambient refused");
  assert.ok(computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: 60, mean_flue_temp_f: 350, net_factor: 1.2 }).error, "factor over 1 refused");
  assert.ok(computeChimneyDraft({ stack_height_ft: 0, ambient_temp_f: 60, mean_flue_temp_f: 350 }).error, "zero height refused");
});
