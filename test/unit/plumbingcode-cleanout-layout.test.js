// Cleanout layout screen (IPC 708): value-pin (calc-plumbingcode.js).
//
// computeCleanoutLayout: 708.1.1 puts cleanouts not more than the spacing apart along a horizontal
//   drain (intermediate count = ceil(L/spacing) - 1, assuming the run begins at one); 708.1.4 puts one
//   at each > 45 deg change of direction, but the first within any 40 ft of developed length serves
//   the rest, capping the change count at ceil(L/40); a cleanout <= 6 in needs 18 in of clear space,
//   and a crawl-space path needs 24 in of height. IPC 2021/2027 no longer require a stack-base
//   cleanout, so it is kept out of the code total. Authored from IPC 708, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCleanoutLayout as compute } from "../../calc-plumbingcode.js";

test("708.1.1 spacing: a 250 ft run at 100 ft spacing takes 2 intermediate cleanouts", () => {
  const r = compute({ horizontal_run_ft: 250, max_spacing_ft: 100, direction_changes: 0, pipe_size_in: 4, clear_space_in: 18 });
  // ceil(250/100) - 1 = 3 - 1 = 2
  assert.equal(r.spacing_cleanouts, 2);
});

test("708.1.4 changes add to spacing, under the 40 ft grouping cap", () => {
  const r = compute({ horizontal_run_ft: 250, max_spacing_ft: 100, direction_changes: 5, changes_grouped_away: 1, pipe_size_in: 4, clear_space_in: 18 });
  assert.equal(r.change_cap, 7, "ceil(250/40)");
  assert.equal(r.change_cleanouts, 4, "5 entered - 1 grouped, under the cap of 7");
  assert.equal(r.cap_governs, false);
  assert.equal(r.total_cleanouts, 6, "2 spacing + 4 change");
});

test("the 40 ft grouping allowance caps the change count", () => {
  const r = compute({ horizontal_run_ft: 50, max_spacing_ft: 100, direction_changes: 5, changes_grouped_away: 0, pipe_size_in: 4, clear_space_in: 18 });
  assert.equal(r.change_cap, 2, "ceil(50/40)");
  assert.equal(r.change_cleanouts, 2, "min(5, 2)");
  assert.equal(r.cap_governs, true, "5 claimed > cap of 2");
});

test("stack-base cleanouts are reported but kept out of the code total", () => {
  const r = compute({ horizontal_run_ft: 100, max_spacing_ft: 100, direction_changes: 0, stack_count: 3, pipe_size_in: 4, clear_space_in: 18 });
  assert.equal(r.stack_cleanouts, 3);
  assert.equal(r.spacing_cleanouts, 0, "ceil(100/100) - 1");
  assert.equal(r.total_cleanouts, 0, "IPC 2021/2027 drop the stack-base requirement");
});

test("a <= 6 in cleanout needs 18 in of clear space", () => {
  const ok = compute({ horizontal_run_ft: 100, max_spacing_ft: 100, pipe_size_in: 4, clear_space_in: 18 });
  assert.equal(ok.small_bore, true, "4 <= 6");
  assert.equal(ok.clear_ok, true, "18 >= 18");
  assert.equal(ok.access_ok, true);
  const tight = compute({ horizontal_run_ft: 100, max_spacing_ft: 100, pipe_size_in: 4, clear_space_in: 12 });
  assert.equal(tight.clear_ok, false, "12 < 18");
  assert.equal(tight.access_ok, false);
});

test("a crawl-space path needs 24 in of height", () => {
  const low = compute({ horizontal_run_ft: 100, max_spacing_ft: 100, pipe_size_in: 4, clear_space_in: 18, crawl_height_in: 20 });
  assert.equal(low.in_crawl, true);
  assert.equal(low.crawl_ok, false, "20 < 24");
  assert.equal(low.access_ok, false);
  const ok = compute({ horizontal_run_ft: 100, max_spacing_ft: 100, pipe_size_in: 4, clear_space_in: 18, crawl_height_in: 24 });
  assert.equal(ok.crawl_ok, true, "24 >= 24");
  assert.equal(ok.access_ok, true);
});
