import { test } from "node:test";
import assert from "node:assert/strict";
import { RENDERER_MAP } from "../fixtures/renderer-map.js";
import { COMPUTE_MAP } from "../fixtures/compute-map.js";
import { run } from "../../mcp/catalog.mjs";

// A field with `whenBlank` is a box the page fills with the compute's own
// default when it is left blank (the browser passes undefined). The agent door
// spells "absent" as an explicit null, and a destructuring default does not
// apply to null -- so on 33 fields the door's answer silently took 0 instead
// of the default: paint-mix-ratio with no hardener parts mixed NO hardener and
// printed "4:null" (2026-12-12). For every whenBlank field, null must either
// refuse (the door then asks for it) or answer exactly as a blank box does.
test("an explicit null on a whenBlank field answers as a blank box, or refuses", async () => {
  const strip = (o) => JSON.stringify(o, (k, v) => (k === "note" ? undefined : v));
  const diverge = [];
  let fields = 0;
  for (const [id, reg] of Object.entries(RENDERER_MAP)) {
    const rmod = await import(new URL(reg.module, new URL("../fixtures/", import.meta.url)).href);
    const fn = (rmod[reg.exportName] || {})[id];
    const blanks = fn && fn.schema && fn.schema.blankDefaults;
    if (!blanks || !Object.keys(blanks).length) continue;
    const creg = COMPUTE_MAP[id];
    if (!creg) continue;
    const cmod = await import(new URL(creg.module, new URL("../fixtures/", import.meta.url)).href);
    const compute = cmod[creg.fn];
    const ex = { ...((await run({ id, inputs: {} })).inputs || {}) };
    for (const key of Object.keys(blanks)) {
      fields += 1;
      const omit = { ...ex };
      delete omit[key];
      const a = compute(omit);
      const b = compute({ ...ex, [key]: null });
      if (!a || a.error || (b && b.error)) continue;
      if (strip(a) !== strip(b)) diverge.push(`${id}.${key}`);
    }
  }
  assert.ok(fields > 700, `only ${fields} whenBlank fields found`);
  assert.deepEqual(diverge, []);
});
