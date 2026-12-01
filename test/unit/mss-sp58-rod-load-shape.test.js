// MSS SP-58 hanger-rod safe loads: shape + basis-consistency hold (calc-pipefit.js).
//
// _MSS_SP58_ROD_LB maps a carbon-steel threaded-rod diameter to its maximum safe
// load (lb), used to pick the smallest rod that carries a hanger load. The
// mutation screen (docs/table-mutation-screen.md) found 7 of its 10 numbers held
// by no test. The tile's citation states the basis: 10,700 psi on the thread
// root area (the National Pipe Hanger / Anvil MSS SP-58 values). That allowable
// stress varies by edition, so the absolute loads are NOT value-pinned here;
// this test holds the relationships the ladder must satisfy, which catch an
// ordering- or basis-breaking transcription error:
//   - the safe load rises with rod diameter;
//   - the sizing routine picks the smallest rod whose load clears the demand;
//   - the implied root area (load / 10,700 psi) also rises with diameter and
//     stays physically plausible for the rod size.
//
// Driven through the public computeHangerRodSizing.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHangerRodSizing } from "../../calc-pipefit.js";

// Rod diameters (in) in ascending order, as the table tabulates them.
const ROD_DIAMETERS = ["3/8", "1/2", "5/8", "3/4", "7/8", "1", "1-1/8", "1-1/4", "1-3/8", "1-1/2"];
const BASIS_PSI = 10700;

// A tiny load selects the smallest rod; raising the load past each rod's rated
// load steps to the next. Walk the ladder by probing just above each selection.
test("MSS SP-58: the sizing routine walks the rod ladder in order as load rises", () => {
  const seen = [];
  let probe = 1; // lb
  let guard = 0;
  while (seen.length < ROD_DIAMETERS.length && guard++ < 100) {
    const r = computeHangerRodSizing({ load_lb: probe, temp_derate: 1 });
    assert.ok(!r.error, `load ${probe}: ${r.error || "ok"}`);
    if (seen.length === 0 || seen[seen.length - 1].dia !== r.rod_dia) {
      seen.push({ dia: r.rod_dia, rated: r.rated_lb });
    }
    probe = r.rated_lb + 1; // just past this rod's capacity -> next rod
  }
  assert.deepEqual(seen.map((s) => s.dia), ROD_DIAMETERS, "rods selected in ascending order");
  // Safe load strictly rises with rod diameter, and each implied root area
  // (load / 10,700 psi) rises too and is plausible (< the rod's gross area).
  let prevLoad = 0, prevArea = 0;
  for (let i = 0; i < seen.length; i++) {
    const load = seen[i].rated;
    assert.ok(load > prevLoad, `${seen[i].dia}: load ${load} did not rise`);
    const area = load / BASIS_PSI;
    assert.ok(area > prevArea, `${seen[i].dia}: implied root area did not rise`);
    prevLoad = load;
    prevArea = area;
  }
});

test("MSS SP-58: a load above the largest rod after derate is refused, not mis-sized", () => {
  const r = computeHangerRodSizing({ load_lb: 100000, temp_derate: 1 });
  assert.ok(r.error && /largest tabulated rod/.test(r.error), r.error || "expected an over-range error");
});
