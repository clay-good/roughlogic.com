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

test("shard attrs: magnetic-declination publishes the bounds its engine enforces", async () => {
  const { SHARD_ATTRS } = await import("../../mcp/catalog.mjs");
  const d = await describe({ id: "magnetic-declination" });
  const byKey = new Map(d.inputs.map((f) => [f.key, f]));
  for (const [key, at] of Object.entries(SHARD_ATTRS["magnetic-declination"])) {
    assert.deepEqual(byKey.get(key).attrs, at, key);
    for (const [lim, past] of [["min", -1], ["max", 1]]) {
      const inputs = { lat_deg: 39.74, lon_deg: -104.99, date: "2026-06-01", bearing_deg: 90, [key]: Number(at[lim]) + past };
      const r = await run({ id: "magnetic-declination", inputs });
      const refused = key === "bearing_deg" ? r.result.bearing_error : r.result.error;
      assert.ok(refused, key + " past " + lim + " must be refused: " + JSON.stringify(r.result));
      assert.ok(r.warnings.some((w) => w.key === key && w.rule === lim), key + " " + lim + ": " + JSON.stringify(r.warnings));
    }
  }
});
