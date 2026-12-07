// pool-bonding-680-26: a categorical checklist, not a formula, so this holds its
// CONTENT against NEC 2023 680.26 rather than a computed number. Authored from
// the section's structure: 680.26(B) lists seven bonded parts, (B)(1) through
// (B)(7); 680.26(C) bonds the pool water through at least 9 sq in of conductive
// surface; 680.26(B) requires a solid copper conductor not smaller than 8 AWG;
// the perimeter surface reaches 3 ft horizontally ((B)(2)) and metal piping,
// awnings and fences 5 ft ((B)(7)). Storable pools fall under 680.31/680.32.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePoolBonding68026 as compute } from "../../calc-electricalreferences.js";

test("a permanent pool lists every 680.26(B) part and the (C) water bond, in order", () => {
  const r = compute({ pool_type: "permanent pool/spa" });
  assert.equal(r.item_count, 8);
  assert.equal(r.items.length, r.item_count);
  for (let k = 1; k <= 7; k++) {
    assert.ok(r.items[k - 1].includes("680.26(B)(" + k + ")"), "item " + k + " cites 680.26(B)(" + k + ")");
  }
  assert.ok(r.items[7].includes("680.26(C)") && /9 sq in/.test(r.items[7]), "the water bond is (C), 9 sq in");
});

test("the distances and the conductor match the section", () => {
  const r = compute({});
  assert.ok(/3 ft/.test(r.items[1]), "perimeter surface 3 ft horizontally, (B)(2)");
  assert.ok(/5 ft/.test(r.items[6]), "metal piping, awnings and fences within 5 ft, (B)(7)");
  assert.ok(/[Ss]olid copper/.test(r.conductor) && /#8 AWG/.test(r.conductor), "solid copper, 8 AWG minimum");
});

test("a permanently installed spa takes the same checklist; a storable pool does not", () => {
  assert.deepEqual(compute({ pool_type: "permanently installed spa/hot tub" }).items, compute({ pool_type: "permanent pool/spa" }).items);
  const s = compute({ pool_type: "storable pool (limited)" });
  assert.equal(s.item_count, 2);
  assert.ok(s.items.some((t) => /680\.31|680\.32/.test(t)), "storable pools point to 680.31/680.32");
  assert.ok(!s.items.some((t) => /680\.26\(B\)\(\d\)/.test(t)), "no (B) grid items for a storable pool");
});

test("an unknown pool type is refused, and the list is a copy, not the shared table", () => {
  assert.ok("error" in compute({ pool_type: "fountain" }));
  const a = compute({});
  a.items.push("mutated");
  assert.equal(compute({}).item_count, 8);
});
