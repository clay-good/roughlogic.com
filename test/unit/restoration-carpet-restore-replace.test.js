// IICRC S500 carpet restore/replace decision: value-pin (calc-restoration.js).
//
// computeCarpetRestoreReplace: the IICRC S500 water-damage decision for carpet and cushion. Delaminated carpet
//   is replaced regardless of category; Category 3 (black) porous flooring is removed and disposed; a saturated
//   cushion is removed; Category 2 (gray) carpet is restorable case-by-case after cleaning; Category 1 (clean)
//   carpet that is not delaminated can be dried in place. Expected decisions authored from the published S500
//   rules, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCarpetRestoreReplace as compute } from "../../calc-restoration.js";

test("delaminated carpet is replaced regardless of category", () => {
  const r = compute({ water_category: "cat1", component: "carpet", delaminated: 1 });
  assert.match(r.decision, /Replace/, "delamination forces replacement even on clean water");
  assert.match(r.rationale, /regardless of category/);
});

test("Category 3 porous flooring is removed and disposed", () => {
  const r = compute({ water_category: "cat3", component: "carpet", delaminated: 0 });
  assert.match(r.decision, /Remove and dispose/, "black water is not restorable");
});

test("a saturated cushion is removed; replacement beats drying", () => {
  const r = compute({ water_category: "cat1", component: "cushion", delaminated: 0 });
  assert.match(r.decision, /remove and replace/i, "cushion is removed");
});

test("Category 1 carpet, not delaminated, can be dried and saved", () => {
  const r = compute({ water_category: "cat1", component: "carpet", delaminated: 0 });
  assert.match(r.decision, /dried in place|floated and restored/, "clean water carpet is restorable");
  assert.equal(r.water_category, "Category 1 (clean)");
});

test("Category 2 carpet is restorable case-by-case after cleaning", () => {
  const r = compute({ water_category: "cat2", component: "carpet", delaminated: 0 });
  assert.match(r.decision, /Restorable case-by-case/, "gray water carpet may be cleaned and saved");
});
