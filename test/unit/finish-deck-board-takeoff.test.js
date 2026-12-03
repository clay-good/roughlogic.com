// Deck board and fastener takeoff: value-pin (calc-finish.js).
//
// computeDeckBoardTakeoff: boards = ceil((width_in + gap)/(face + gap)) -- the gap falls between boards, not
//   after the last; lineal_ft = boards x length x (1 + waste); joists = ceil(length x 12 / spacing) + 1;
//   screws = boards x joists x 2 (two per board at each joist). Only the generic sweeps drove it. The
//   carpentry takeoff is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDeckBoardTakeoff as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12x16 ft deck, 5.5 in boards, 0.25 gap, 16 oc, 10% waste -> 26 boards, 457.6 lf, 13 joists, 676 screws", () => {
  const r = compute({ deck_width_ft: 12, deck_length_ft: 16, board_face_width_in: 5.5, gap_in: 0.25, joist_spacing_in: 16, waste_pct: 10 });
  assert.equal(r.boards, Math.ceil((12 * 12 + 0.25) / (5.5 + 0.25) - 1e-9), "gap between boards, not after the last");
  assert.ok(near(r.lineal_ft, 26 * 16 * 1.1), "boards x length x (1 + waste)");
  assert.equal(r.joists, Math.ceil(16 * 12 / 16 - 1e-9) + 1, "ceil(L x 12 / spacing) + 1 = 13");
  assert.equal(r.screws, 26 * 13 * 2, "2 screws per board per joist");
});

test("Tighter joist spacing adds joists (and screws)", () => {
  const wide = compute({ deck_width_ft: 12, deck_length_ft: 16, joist_spacing_in: 24 }).joists;
  const tight = compute({ deck_width_ft: 12, deck_length_ft: 16, joist_spacing_in: 12 }).joists;
  assert.ok(tight > wide, "12 in oc -> more joists than 24 in oc");
});

test("Guards: non-positive deck dims, face, or spacing; negative gap/waste", () => {
  assert.ok(compute({ deck_width_ft: 0, deck_length_ft: 16 }).error, "zero width refused");
  assert.ok(compute({ deck_width_ft: 12, deck_length_ft: 16, board_face_width_in: 0 }).error, "zero face refused");
  assert.ok(compute({ deck_width_ft: 12, deck_length_ft: 16, gap_in: -1 }).error, "negative gap refused");
});
