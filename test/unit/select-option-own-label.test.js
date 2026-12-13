import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe as describeCalc } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

// A dropdown option's own label, written as a question, must never select a
// DIFFERENT option of that dropdown: the reader would get another mode, rope
// or spring end, and an answer with no warning. "subcooling" answered a
// negative superheat; "installed ducts inside conditioned space" filled
// `installed`; "double braided nylon" filled `nylon` (2026-12-12).
// The four below are solve-for wording ("VP from velocity") that names both
// options' words; the ratchet keeps the list from growing.
const KNOWN = new Set([
  "radiant-floor-output.mode", "duct-velocity-pressure.solve_for",
  "sine-bar.solve_for", "dovetail-over-pins.known",
]);

test("no dropdown option's own label selects a different option", async () => {
  const dir = new URL("../../data/fields/", import.meta.url);
  const T = {};
  for (const f of readdirSync(dir)) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL(f, dir), "utf8")).tiles);
  const wrong = [];
  let checked = 0;
  for (const [id, rows] of Object.entries(T)) {
    const sels = rows.filter((r) => r.k === "select" && Array.isArray(r.o) && r.o.length >= 2);
    if (!sels.length) continue;
    let d;
    try { d = await describeCalc({ id }); } catch { continue; }
    for (const r of sels) {
      const f = (d.inputs || []).find((i) => i.key === r.d);
      if (!f || !Array.isArray(f.options)) continue;
      for (const o of f.options) {
        const v = String(o && typeof o === "object" ? o.value : o);
        const label = String(o && typeof o === "object" ? o.label : o);
        if (v === String(f.default) || /\d/.test(label) || label.length < 3) continue;
        checked += 1;
        const got = queryFill(label, rows).filled[r.d];
        if (got !== undefined && String(got) !== v && !KNOWN.has(`${id}.${r.d}`)) wrong.push(`${id}.${r.d}: "${label}" -> ${got}`);
      }
    }
  }
  assert.ok(checked > 1000, `only ${checked} word options checked`);
  assert.deepEqual(wrong, []);
});

// The natural phrasings that went wrong, and the short forms that must not.
test("a multi-word option outranks the short option it contains", async () => {
  const T = {};
  const dir = new URL("../../data/fields/", import.meta.url);
  for (const f of readdirSync(dir)) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL(f, dir), "utf8")).tiles);
  const pick = (id, key, q) => queryFill(q, T[id]).filled[key];
  assert.equal(pick("duct-leakage-cfm25", "configuration", "duct leakage test for installed ducts inside conditioned space 2000 sq ft"), "installed-inside");
  assert.equal(pick("duct-leakage-cfm25", "configuration", "duct leakage installed 2000 sq ft"), "installed");
  assert.equal(pick("tiedown-wll", "material", "double braided nylon rope 1/2 inch working load"), "nylon_double_braid");
  assert.equal(pick("tiedown-wll", "material", "nylon rope 1/2 inch"), "nylon");
  assert.equal(pick("spring-wire-stress", "end_type", "plain and ground ends spring"), "plain-ground");
  assert.equal(pick("pipe-velocity", "mode", "max flow for 5 fps velocity in 2 inch pipe"), "max-flow-for-velocity");
});
