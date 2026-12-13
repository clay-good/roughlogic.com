import { test } from "node:test";
import assert from "node:assert/strict";
import { computeConduitFill } from "../../calc-electrical.js";

// spec-v2066: the smallest trade size that passes, from one flat wire size.
test("spec-v2066: smallest trade size matches NEC Annex C counts", () => {
  const s = (a) => computeConduitFill(a).smallest_trade_size;
  assert.equal(s({ conduit: "EMT", awg: "6", count: 3 }), "3/4");
  assert.equal(s({ conduit: "EMT", awg: "8", count: 6 }), "3/4"); // 41.2%, Note 7
  assert.equal(s({ conduit: "EMT", awg: "8", count: 7 }), "1");
  assert.equal(s({ conduit: "EMT", awg: "12", count: 9 }), "1/2");
  assert.equal(s({ conduit: "EMT", awg: "12", count: 10 }), "3/4");
  assert.equal(s({ conduit: "PVC_40", awg: "4/0", count: 4 }), "2");
  // Smallest by AREA: "1" is not tried before "1/2".
  assert.equal(s({ conduit: "EMT", awg: "14", count: 1 }), "1/2");
  assert.match(computeConduitFill({ conduit: "EMT", awg: "4/0", count: 8 }).error, /no bundled trade size/);
  // The search result is the check at that size.
  const at = computeConduitFill({ conduit: "EMT", trade_size: "3/4", awg: "6", count: 3 });
  assert.equal(computeConduitFill({ conduit: "EMT", awg: "6", count: 3 }).fill_percent, at.fill_percent);
  // A list still wins, and the worked example is unchanged.
  const ex = computeConduitFill({ conduit: "EMT", trade_size: "3/4", conductors: [{ insulation: "THHN", awg: "12", count: 4 }], awg: "4/0", count: 9 });
  assert.ok(Math.abs(ex.fill_percent - 9.98) < 0.01);
});
