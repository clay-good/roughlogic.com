import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { computePullout } from "../../calc-construction.js";

// The size select is rebuilt from the chosen fastener type, so the schema
// extractor could not see it: the door advertised three fields, an agent filled
// all three, and got "Unknown fastener size." with no way to learn what a size
// looks like (2026-12-09). It is now advertised, and the message names the
// sizes the chosen type accepts.
test("the error names the sizes that type accepts", () => {
  const nail = computePullout({ fastener_type: "nail", fastener_size: "", species: "DF-L", penetration_in: 1.5 });
  assert.match(nail.error, /^Unknown fastener size\. Use one of: /);
  assert.match(nail.error, /16d_common/);
  const screw = computePullout({ fastener_type: "screw", fastener_size: "nope", species: "DF-L", penetration_in: 1.5 });
  assert.match(screw.error, /#8/);
  // The lists differ by type, and each is read off the table it checks against,
  // so neither can drift from what is accepted.
  assert.notEqual(nail.error, screw.error);
});

test("the size is advertised as a select, and required", () => {
  let row = null;
  for (const f of readdirSync("data/fields")) {
    if (f === "manifest.json") continue;
    const j = JSON.parse(readFileSync("data/fields/" + f, "utf8"));
    const rows = (j.tiles || j)["fastener-pullout"];
    if (Array.isArray(rows)) row = rows.find((r) => r.d === "fastener_size");
    if (row) break;
  }
  assert.ok(row, "fastener_size has no row in the field index");
  // A select, never a number: a numeric fill would put a figure in a size name.
  assert.equal(row.k, "select");
  assert.equal(row.n !== undefined ? row.n : row.r, 1);
});

// NDS 12.2.1: W = 1380 G^2.5 D for nails. A 16d common (0.162 in shank) in
// DF-L (G = 0.50) is 39.5 lb per inch of penetration, 59.3 lb at 1.5 in.
test("a 16d common in DF-L still answers as before", () => {
  const r = computePullout({ fastener_type: "nail", fastener_size: "16d_common", species: "DF-L", penetration_in: 1.5 });
  assert.ok(Math.abs(r.withdrawal_per_inch_lb - 39.52) < 0.01);
  assert.ok(Math.abs(r.total_withdrawal_lb - 59.28) < 0.01);
});
