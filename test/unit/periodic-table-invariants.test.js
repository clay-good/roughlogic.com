// Periodic-table data: physical-bound invariants (calc-edu.js).
//
// PERIODIC_EXT holds per-element facts (period, group, block, Pauling
// electronegativity, ...) for the bundled elements, served by
// computePeriodicElement. The mutation screen (docs/table-mutation-screen.md)
// flagged most of its ~200 numbers as held by no test. These are per-element
// facts, not a monotonic table, but each field has a hard physical/definitional
// range: the period is 1-7, the group is 1-18, the block is s/p/d/f, and a
// Pauling electronegativity is between ~0.79 (Cs) and ~3.98 (F). Pinning those
// bounds (and that each element reports its own atomic number) catches a
// transcription error that pushes a value out of range without reproducing the
// whole periodic table.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePeriodicElement } from "../../calc-edu.js";

// Bundled atomic numbers: 1-36 plus 47, 53, 79, 80, 82.
const ZS = [...Array(36)].map((_, i) => i + 1).concat([47, 53, 79, 80, 82]);

test("PERIODIC_EXT: every bundled element reports in-range period, group, block and electronegativity", () => {
  for (const z of ZS) {
    const e = computePeriodicElement({ query: String(z) });
    assert.ok(!e.error, `Z ${z}: ${e.error || "ok"}`);
    assert.equal(e.atomic_number, z, `Z ${z}: wrong atomic number ${e.atomic_number}`);
    assert.ok(Number.isInteger(e.period) && e.period >= 1 && e.period <= 7, `Z ${z}: period ${e.period} out of 1-7`);
    assert.ok(Number.isInteger(e.group) && e.group >= 1 && e.group <= 18, `Z ${z}: group ${e.group} out of 1-18`);
    assert.ok(["s", "p", "d", "f"].includes(e.block), `Z ${z}: block ${e.block} not s/p/d/f`);
    const en = e.electronegativity_pauling;
    assert.ok(en === null || (en >= 0.7 && en <= 4.0), `Z ${z}: electronegativity ${en} out of (0.7, 4.0)`);
  }
});
