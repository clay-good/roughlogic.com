// IICRC S700 smoke residue method: value-pin (calc-restoration.js).
//
// computeSmokeResidueMethod: the IICRC S700 residue-type screen. Dry residue (fast, hot fire) is dry-sponged
//   first; wet residue (slow, smoldering) is wet-cleaned and sets if rubbed dry; protein residue (kitchen) must
//   NOT be dry-sponged; fuel-oil (puffback) needs petroleum solvents; synthetic (burning plastics) is acidic and
//   time-sensitive on metals. Expected content authored from the published S700 table, not read from the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSmokeResidueMethod as compute } from "../../calc-restoration.js";

test("dry residue comes from a fast hot fire and is dry-sponged first", () => {
  const r = compute({ residue_type: "dry" });
  assert.match(r.source, /fast, hot fire/);
  assert.match(r.method, /dry-sponge first/);
});

test("wet residue sets if rubbed dry -- do not dry-sponge", () => {
  const r = compute({ residue_type: "wet" });
  assert.match(r.source, /smoldering/);
  assert.match(r.caution, /sets if rubbed dry/);
});

test("protein residue must NOT be dry-sponged", () => {
  const r = compute({ residue_type: "protein" });
  assert.match(r.source, /kitchen/);
  assert.match(r.caution, /do NOT dry-sponge/);
});

test("fuel-oil puffback needs petroleum solvents; synthetic is acidic on metals", () => {
  assert.match(compute({ residue_type: "fueloil" }).method, /petroleum solvents/);
  assert.match(compute({ residue_type: "synthetic" }).caution, /corrodes/);
});

test("an unknown residue type is rejected", () => {
  assert.ok(compute({ residue_type: "steam" }).error);
});
