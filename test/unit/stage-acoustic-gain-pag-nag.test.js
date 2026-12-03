// Sound-reinforcement feedback-stability check (PAG/NAG): value-pin (calc-stage.js).
//
// computeAcousticGainPagNag: PAG = 20logD1 + 20logD0 - 20logDs - 20logD2 - 10log(NOM) - 6 (the 6 dB is the
//   feedback-stability margin); NAG = 20 log(D0/EAD). The system is workable when PAG >= NAG. Only the generic
//   sweeps drove it. Both equations are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAcousticGainPagNag as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const L = Math.log10;

test("Textbook marginal case Ds2/D0 30/D1 8/D2 12/1 mic/EAD 6 -> PAG=NAG=14.0 dB", () => {
  const r = compute({ ds_ft: 2, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 1, ead_ft: 6 });
  assert.ok(near(r.pag_db, 20 * L(8) + 20 * L(30) - 20 * L(2) - 20 * L(12) - 10 * L(1) - 6), "PAG from the four distances + 6 dB margin");
  assert.ok(near(r.nag_db, 20 * L(30 / 6)), "NAG = 20 log(D0/EAD)");
  assert.ok(near(r.margin_db, r.pag_db - r.nag_db), "margin = PAG - NAG");
  assert.ok(near(r.pag_db, 14.0, 0.05) && near(r.nag_db, 14.0, 0.05), "both ~14 dB, essentially balanced");
  assert.ok(/OK/.test(r.verdict), "balanced reads OK");
});

test("Moving the mic in to 1 ft from the talker raises PAG by 20log(2) ~ 6 dB", () => {
  const far = compute({ ds_ft: 2, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 1, ead_ft: 6 });
  const near_mic = compute({ ds_ft: 1, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 1, ead_ft: 6 });
  assert.ok(near(near_mic.pag_db - far.pag_db, 20 * L(2)), "halving Ds adds ~6 dB of headroom");
});

test("Each doubling of open mics costs 3 dB of PAG (10 log NOM)", () => {
  const one = compute({ ds_ft: 2, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 1, ead_ft: 6 });
  const two = compute({ ds_ft: 2, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 2, ead_ft: 6 });
  assert.ok(near(one.pag_db - two.pag_db, 10 * L(2)), "doubling NOM -> -3.01 dB");
  assert.ok(/SHORT/.test(two.verdict), "two open mics tips it short");
});

test("Guards: non-positive distances, fewer than one open mic", () => {
  assert.ok(compute({ ds_ft: 0, d0_ft: 30, d1_ft: 8, d2_ft: 12, ead_ft: 6 }).error, "zero Ds refused");
  assert.ok(compute({ ds_ft: 2, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 0, ead_ft: 6 }).error, "zero mics refused");
  assert.ok(compute({ ds_ft: 2, d0_ft: 30, d1_ft: 8, d2_ft: 12, open_mics: 1, ead_ft: 0 }).error, "zero EAD refused");
});
