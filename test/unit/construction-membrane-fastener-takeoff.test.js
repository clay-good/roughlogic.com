// Mechanically attached membrane fastener takeoff: value-pin (calc-construction.js).
//
// computeMembraneFastenerTakeoff sizes the fastener/plate count for a mechanically
// attached single-ply roof. On that system the fasteners run through the side lap and
// the next sheet welds over them, so the fastener rows ARE the seams:
//   usable width = roll width - side lap/12
//   seam LF      = roof area / usable width
//   perimeter LF = seam LF x perimeter fraction/100 ; field LF = seam LF - perimeter LF
//   field fasteners     = ceil(field LF x 12 / field spacing)
//   perimeter fasteners = ceil(perimeter LF x 12 / perimeter spacing)
//   total        = ceil((field + perimeter) x (1 + waste/100))   ; one plate per fastener
// Only the generic sweeps drove it. The seam geometry (shared with the landed
// membrane-roof-takeoff) and the spacing-to-count conversion are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMembraneFastenerTakeoff } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const IN = { roof_area_sf: 8000, roll_width_ft: 10, sidelap_in: 6, field_spacing_in: 12, perimeter_spacing_in: 6, perimeter_fraction_pct: 25, field_seam_covered: "no", waste_pct: 5 };

test("Seam LF = area / (roll width - side lap/12), rows on the USABLE width", () => {
  const r = computeMembraneFastenerTakeoff(IN);
  assert.ok(near(r.usable_w_ft, 10 - 6 / 12), "10 ft - 6 in lap = 9.5 ft usable");
  assert.ok(near(r.usable_w_ft, 9.5));
  assert.ok(near(r.seam_lf, 8000 / 9.5), "8,000 sf / 9.5 ft = 842.1 LF of seam");
  assert.ok(near(r.seam_lf, 842.1052631578947));
});

test("Perimeter/field split follows the entered fraction", () => {
  const r = computeMembraneFastenerTakeoff(IN);
  assert.ok(near(r.perimeter_lf, 842.1052631578947 * 0.25), "25% of 842.1 = 210.5 LF enhanced");
  assert.ok(near(r.field_lf, 842.1052631578947 - r.perimeter_lf), "the rest is field");
  assert.ok(near(r.field_lf + r.perimeter_lf, r.seam_lf), "field + perimeter = seam");
});

test("Fastener counts = ceil(LF x 12 / on-center spacing)", () => {
  const r = computeMembraneFastenerTakeoff(IN);
  assert.equal(r.field_fasteners, Math.ceil(631.578947368421 * 12 / 12 - 1e-9), "ceil(631.6 ft at 12 in oc) = 632");
  assert.equal(r.field_fasteners, 632);
  assert.equal(r.perimeter_fasteners, Math.ceil(210.52631578947367 * 12 / 6 - 1e-9), "ceil(210.5 ft at 6 in oc) = 422");
  assert.equal(r.perimeter_fasteners, 422);
});

test("Total = ceil((field + perimeter) x (1 + waste/100)); one plate each", () => {
  const r = computeMembraneFastenerTakeoff(IN);
  assert.equal(r.base_fasteners, 632 + 422, "632 + 422 = 1,054 before waste");
  assert.equal(r.total_fasteners, Math.ceil(1054 * 1.05 - 1e-9), "ceil(1,054 x 1.05) = 1,107");
  assert.equal(r.total_fasteners, 1107);
  assert.equal(r.plates, r.total_fasteners, "one plate per fastener");
});

test("Per-square density and average spacing report the layout", () => {
  const r = computeMembraneFastenerTakeoff(IN);
  assert.ok(near(r.fasteners_per_square, 1107 / (8000 / 100)), "1,107 / 80 squares = 13.84 per square");
  assert.ok(near(r.fasteners_per_square, 13.8375));
  assert.ok(near(r.avg_spacing_in, 842.1052631578947 * 12 / 1054), "seam in / base count = 9.59 in average");
});

test("Tighter perimeter spacing raises the count; no cover tape unless enabled", () => {
  const r = computeMembraneFastenerTakeoff(IN);
  assert.equal(r.cover_tape_lf, 0, "field_seam_covered=no -> no cover tape");
  const covered = computeMembraneFastenerTakeoff({ ...IN, field_seam_covered: "yes" });
  assert.equal(covered.cover_tape_lf, Math.ceil(842.1052631578947 * 1.05 - 1e-9), "cover tape over the full seam x waste");
  const tight = computeMembraneFastenerTakeoff({ ...IN, perimeter_spacing_in: 3 });
  assert.ok(tight.perimeter_fasteners > r.perimeter_fasteners, "3 in perimeter spacing packs more fasteners than 6 in");
});

test("Guards: bad area, spacing, fraction, waste, and covered flag are refused", () => {
  assert.ok(computeMembraneFastenerTakeoff({ ...IN, roof_area_sf: 0 }).error, "zero area refused");
  assert.ok(computeMembraneFastenerTakeoff({ ...IN, field_spacing_in: 0 }).error, "zero field spacing refused");
  assert.ok(computeMembraneFastenerTakeoff({ ...IN, perimeter_fraction_pct: 150 }).error, "fraction over 100% refused");
  assert.ok(computeMembraneFastenerTakeoff({ ...IN, waste_pct: 60 }).error, "waste over 50% refused");
  assert.ok(computeMembraneFastenerTakeoff({ ...IN, field_seam_covered: "maybe" }).error, "non yes/no covered flag refused");
});
