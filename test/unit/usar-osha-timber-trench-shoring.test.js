// OSHA Appendix C timber trench shoring: value-pin (calc-usar.js).
//
// computeOshaTimberTrenchShoring: 29 CFR 1926 Subpart P, Appendix C. The pressure printed on each table is
//   Pa = 25 H + 72 psf (Type A), 45 H + 72 (Type B), 80 H + 72 (Type C), including a 2 ft surcharge, and the
//   load a crossbrace carries is that pressure times its horizontal and vertical spacing. The lookup keys are
//   soil type, depth band (5-10, 10-15, 15-20 ft), the width column (up to 4, 6, 9, 12, 15 ft), and the chosen
//   crossbrace spacing. Expected values authored from the printed formula and OSHA's own Example 1, not read from
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOshaTimberTrenchShoring as compute } from "../../calc-usar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("OSHA Example 1: Type A, 13 ft deep, 5 ft wide, mixed oak", () => {
  const r = compute({ soil_type: "A", depth_ft: 13, width_ft: 5, table_set: "oak", crossbrace_spacing: "all", limitation_present: "no" });
  assert.ok(near(r.design_pressure_psf, 25 * 13 + 72), "Pa = 25H + 72 = 397 psf");
  assert.equal(r.table_name, "C-1.1", "Type A actual-size oak table");
  assert.equal(r.depth_band, "10-15", "13 ft falls in the 10-15 ft band");
  assert.equal(r.width_column_ft, 6, "5 ft trench uses the up-to-6-ft column");
  assert.equal(r.arrangement_count, 4, "four tabulated crossbrace spacings");
  assert.ok(near(r.first_crossbrace_load_lb, 397 * 6 * 4), "6 ft x 4 ft spacing -> 9,528 lb");
  assert.ok(near(r.max_crossbrace_load_lb, 397 * 12 * 4), "12 ft x 4 ft spacing -> 19,056 lb");
  assert.ok(r.misprint_flag.length > 0, "the #B3 6x6 misprint note fires for A / 10-15 / column 6");
});

test("Type C carries the heaviest pressure and takes close (tight) sheeting", () => {
  const r = compute({ soil_type: "C", depth_ft: 8, width_ft: 4, table_set: "oak", crossbrace_spacing: "all", limitation_present: "no" });
  assert.ok(near(r.design_pressure_psf, 80 * 8 + 72), "Pa = 80H + 72 = 712 psf");
  assert.equal(r.close_sheeting, true, "Type C needs close sheeting");
});

test("deeper than 20 ft is outside Appendix C and must be engineered", () => {
  const r = compute({ soil_type: "A", depth_ft: 22, width_ft: 5 });
  assert.ok(r.error && /20 ft/.test(r.error), "1926.652(b)(4)/(c)(4) applies");
});
