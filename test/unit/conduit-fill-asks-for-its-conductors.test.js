import { test } from "node:test";
import assert from "node:assert/strict";
import { computeConduitFill } from "../../calc-electrical.js";

// The conductor list was destructured with no default and iterated straight
// away, so asking without one threw a TypeError that reached the reader as
// "could not run on these inputs (conductors is not iterable)" -- the only
// compute in the catalogue still leaking a JavaScript message (2026-12-09).
test("a missing conductor list is asked for, not thrown", () => {
  for (const conductors of [undefined, null, "THHN", 12, {}]) {
    const r = computeConduitFill({ conduit: "EMT", trade_size: "3/4", conductors });
    assert.equal(r.error, "Enter the conductors to pull.", String(conductors));
  }
});

// The conduit and its trade size are still reported first, since those name
// the reader's own mistake more precisely.
test("the more specific errors still come first", () => {
  assert.equal(computeConduitFill({ conduit: "NOPE", trade_size: "3/4" }).error, "Unknown conduit type.");
  assert.equal(computeConduitFill({ conduit: "EMT", trade_size: "99" }).error, "Unknown trade size for this conduit.");
});

// NEC Chapter 9 Table 4 gives 3/4 in EMT 0.533 in2 of total area; four 12 AWG
// THHN at 0.0133 in2 each is 0.0532 in2, under the 40% allowance for over two
// conductors.
test("a real pull is unchanged", () => {
  const r = computeConduitFill({ conduit: "EMT", trade_size: "3/4", conductors: [{ insulation: "THHN", awg: "12", count: 4 }] });
  assert.equal(r.fill_in2, 0.0532);
  assert.equal(r.conduit_area_in2, 0.533);
  assert.equal(r.threshold_percent, 40);
  assert.equal(r.pass, true);
});
