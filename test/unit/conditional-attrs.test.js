// Mode-branch bounds (scripts/extract-conditional-kinds.mjs, 2026-12-07).
// A box built inside a mode branch is invisible to the source-reading schema
// extractor, so square-footage's length and geometry's radius reached the agent
// door with no declared limit. The generator now publishes a control's min/max
// only after replaying the compute past it and seeing an error.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONDITIONAL_ATTRS } from "../fixtures/conditional-kinds.js";
import { COMPUTE_MAP } from "../fixtures/compute-map.js";
import { describe, run } from "../../mcp/catalog.mjs";

test("conditional attrs: every published bound reaches describe()", async () => {
  const ids = Object.keys(CONDITIONAL_ATTRS);
  assert.ok(ids.length >= 14, "expected at least 14 tiles, got " + ids.length);
  for (const id of ids) {
    const d = await describe({ id });
    const byKey = new Map(d.inputs.map((f) => [f.key, f]));
    for (const [key, at] of Object.entries(CONDITIONAL_ATTRS[id])) {
      const f = byKey.get(key);
      assert.ok(f, id + "." + key + " missing from describe()");
      assert.ok(f.attrs, id + "." + key + " has no attrs");
      for (const lim of Object.keys(at)) assert.equal(f.attrs[lim], at[lim], id + "." + key + "." + lim);
    }
  }
});

test("conditional attrs: run() warns past a published bound", async () => {
  // Enforcement itself is measured by the generator (--check runs in lint);
  // here every entry is a runnable tile with only min/max keys.
  for (const [id, keys] of Object.entries(CONDITIONAL_ATTRS)) {
    assert.ok(COMPUTE_MAP[id], id + " has no compute");
    for (const key of Object.keys(keys)) {
      for (const lim of Object.keys(keys[key])) assert.ok(lim === "min" || lim === "max", id + "." + key + ": " + lim);
    }
  }
  const sq = await run({ id: "square-footage", inputs: { shape: "rectangle", length_ft: -5, width_ft: 10 } });
  assert.ok(sq.result.error, "square-footage refuses a negative length");
  assert.ok(sq.warnings.some((w) => w.key === "length_ft" && w.rule === "min"), JSON.stringify(sq.warnings));
  const g = await run({ id: "geometry", inputs: { shape: "circle", radius: 2, sector_deg: 400 } });
  assert.ok(g.warnings.some((w) => w.key === "sector_deg" && w.rule === "max"), JSON.stringify(g.warnings));
});
