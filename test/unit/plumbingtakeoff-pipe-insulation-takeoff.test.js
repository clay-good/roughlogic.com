import { test } from "node:test";
import assert from "node:assert/strict";
import { computePipeInsulationTakeoff } from "../../calc-plumbingtakeoff.js";

// Mechanical pipe-insulation material take-off. The expected figures below are
// authored from the published geometry of a cylindrical insulation jacket, NOT
// read back from the code:
//   cut length  = straight run x (1 + waste) + fittings x length allowance
//   sections    = cut length / section length, rounded UP (you cut the next section)
//   jacket area = (jacket circumference) x (cut length), circumference = pi * OD
// Jacket OD is the INSULATION outside diameter, not the pipe's. A 2 in-wall
// jacket laps, so a lap allowance scales the area. Fitting/valve covers are a
// separate PIECE count, never square footage.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("cut length = run x (1 + waste) + fittings x allowance", () => {
  const r = computePipeInsulationTakeoff();
  // 250 ft at 5% waste = 262.5, plus 12 fittings x 1 ft allowance = 274.5 ft.
  assert.ok(near(r.cut_ft, 250 * 1.05 + 12 * 1));
  assert.ok(near(r.cut_ft, 274.5));
});

test("sections round UP: 274.5 ft / 3 ft = 91.5 -> 92 sections", () => {
  const r = computePipeInsulationTakeoff();
  assert.equal(r.sections, 92);
  // Exactly on a section boundary stays flat (no phantom extra section).
  const even = computePipeInsulationTakeoff({ pipe_ft: 300, waste_pct: 0, num_fittings: 0, section_len_ft: 3 });
  assert.ok(near(even.cut_ft, 300));
  assert.equal(even.sections, 100);
});

test("jacket area uses the insulation circumference pi * OD", () => {
  const r = computePipeInsulationTakeoff();
  // circumference of a 4.5 in OD jacket = pi * 4.5/12 ft = 1.178 ft.
  assert.ok(near(r.jacket_circumference_ft, Math.PI * (4.5 / 12)));
  assert.ok(near(r.jacket_circumference_ft, 1.1780972450961724));
  // area = circumference x cut length.
  assert.ok(near(r.jacket_sf, Math.PI * (4.5 / 12) * 274.5));
  assert.ok(near(r.jacket_sf, 323.38769377889935));
});

test("jacket OD derives from pipe OD + two insulation walls; lap scales the area", () => {
  // 4.5 in pipe + 2 x 2 in insulation = 8.5 in jacket OD; 10% lap.
  const r = computePipeInsulationTakeoff({ pipe_od_in: 4.5, insul_thickness_in: 2, insul_od_in: 8.5, jacket_overlap_pct: 10 });
  assert.ok(near(r.derived_jacket_od_in, 4.5 + 2 * 2));
  assert.equal(r.derived_jacket_od_in, 8.5);
  // insulation circumference (2.225 ft) far exceeds the bare pipe's (1.178 ft).
  assert.ok(near(r.jacket_circumference_ft, Math.PI * (8.5 / 12)));
  assert.ok(near(r.jacket_circumference_ft, 2.2252947962927703));
  assert.ok(near(r.pipe_circumference_ft, Math.PI * (4.5 / 12)));
  // lap allowance scales the bare jacket area by 1.10.
  assert.ok(near(r.jacket_with_lap_sf, r.jacket_sf * 1.1));
  assert.ok(near(r.jacket_with_lap_sf, 671.927763740602));
  assert.equal(r.od_mismatch, false);
});

test("fitting and valve covers are a piece count, kept out of the square footage", () => {
  const r = computePipeInsulationTakeoff({ elbow_count: 4, tee_count: 2, valve_count: 3 });
  assert.equal(r.fitting_covers, 4 + 2); // elbows + tees
  assert.equal(r.valve_covers, 3);
  assert.equal(r.total_covers, 9);
});

test("guards: positive run, whole fitting counts, non-negative waste", () => {
  assert.ok(computePipeInsulationTakeoff({ pipe_ft: 0 }).error);
  assert.ok(computePipeInsulationTakeoff({ waste_pct: -1 }).error);
  assert.ok(computePipeInsulationTakeoff({ elbow_count: 1.5 }).error);
  assert.ok(computePipeInsulationTakeoff({ insul_od_in: 0 }).error);
});
