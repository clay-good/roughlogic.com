// spec-v1184: the MCP catalog exposes renderer field schemas (select options,
// labels, units-in-label, min/max) and validates enums on run.

import { test } from "node:test";
import assert from "node:assert/strict";
import { describe, run, runMany } from "../../mcp/catalog.mjs";

test("describe exposes select options for a schema-covered tile", async () => {
  const d = await describe({ id: "pull-box-sizing" });
  assert.equal(d.inputs_source, "renderer");
  const pt = d.inputs.find((i) => i.key === "pull_type");
  assert.ok(pt, "pull_type field present");
  assert.equal(pt.kind, "select");
  const values = pt.options.map((o) => o.value);
  assert.deepEqual(values, ["straight", "angle"]);
  // Outputs are exposed with their human labels.
  assert.ok(Array.isArray(d.outputs) && d.outputs.length > 0);
  assert.ok(d.outputs.every((o) => typeof o.key === "string" && typeof o.label === "string"));
});

test("run rejects an out-of-set enum, naming the allowed values", async () => {
  await assert.rejects(
    () => run({ id: "pull-box-sizing", inputs: { pull_type: "diagonal", largest_raceway_in: 3, other_raceways_in: 0 } }),
    (e) => {
      assert.match(e.message, /pull_type/);
      assert.match(e.message, /"straight"/);
      assert.match(e.message, /"angle"/);
      return true;
    },
  );
});

test("run accepts a valid enum and computes", async () => {
  const r = await run({ id: "pull-box-sizing", inputs: { pull_type: "angle", largest_raceway_in: 3, other_raceways_in: 2 } });
  assert.equal(r.result.angle_min, 20); // 6*3 + 2
  assert.equal(r.result.governing, 20);
});

test("run renders outputs with the display string a person sees (spec-v1189)", async () => {
  const r = await run({ id: "pull-box-sizing", inputs: { pull_type: "straight", largest_raceway_in: 3, other_raceways_in: 0 } });
  assert.ok(Array.isArray(r.outputs));
  const g = r.outputs.find((o) => o.key === "g");
  assert.equal(g.display, "24.0 in (straight pull)");
  assert.equal(g.label, "Minimum box dimension");
  // The raw result stays authoritative alongside the rendered view.
  assert.equal(r.result.governing, 24);
});

test("describe outputs carry label + unit but never leak the format closure", async () => {
  const d = await describe({ id: "pull-box-sizing" });
  assert.ok(d.outputs.every((o) => typeof o.label === "string" && !("format" in o)));
});

test("a bespoke-renderer tile still names its answers from its printed captions", async () => {
  // No schema means no format closure, so no display string -- but the caption
  // the calculator prints above each number is extracted for its own page, and
  // the door reports it keyed by the compute result key.
  const d = await describe({ id: "final-grade-needed" });
  // The subject here is the ANSWER side: this renderer carries no output
  // descriptors, so the captions it prints are what names its numbers. Its
  // input source is deliberately not asserted -- it became schema-covered when
  // the extractor learned to keep a partial map, and that is an improvement,
  // not a change to what this test is about.
  assert.equal(d.outputs_source, "captions");
  const needed = d.outputs.find((o) => o.key === "needed_pct");
  assert.equal(needed.label, "Needed final score");
  assert.equal(needed.unit, null, "an extracted display affix is not a unit and is not reported as one");

  const r = await run({ id: "final-grade-needed" });
  const row = r.outputs.find((o) => o.key === "needed_pct");
  assert.equal(row.label, "Needed final score");
  assert.equal(row.display, null, "a bespoke renderer has no format closure");
  assert.ok("needed_pct" in r.result, "and the key joins straight onto the raw result");
});

test("a captioned output is never a key the result does not carry", async () => {
  // The captions are extracted from display code, which can name an input
  // element or a mode the tile is not in. On a page that caption has nothing to
  // label; through the door it would be a claim about an answer that is absent.
  const r = await run({ id: "conduit-90-stub" });
  for (const o of r.outputs || []) {
    assert.ok(Object.prototype.hasOwnProperty.call(r.result, o.key),
      `advertised output ${o.key} is absent from the result`);
  }
});

test("a schema tile keeps its display-line outputs and marks their source", async () => {
  // The two key spaces are deliberate and distinguishable: a schema output is
  // keyed by the renderer's display line and carries a formatted string; a
  // captioned output is keyed by the compute result key and carries none.
  const d = await describe({ id: "pull-box-sizing" });
  assert.equal(d.outputs_source, "renderer");
  const r = await run({ id: "pull-box-sizing", inputs: { pull_type: "straight", largest_raceway_in: 3, other_raceways_in: 0 } });
  assert.equal(r.outputs.find((o) => o.key === "g").display, "24.0 in (straight pull)");
});

test("run warns on an out-of-range number but still returns a result (spec-v1190)", async () => {
  const inputs = { mounting_height_ft: 10, angle_deg: 95, target_fc: 30 };
  const r = await run({ id: "luminaire-height-for-illuminance", inputs });
  const w = r.warnings.find((x) => x.key === "angle_deg");
  assert.ok(w, "angle_deg warning present");
  assert.equal(w.rule, "max");
  assert.equal(w.limit, 89.9);
  assert.ok("result" in r, "result still returned despite the warning");
});

test("run on an in-range worked example carries no warnings", async () => {
  const r = await run({ id: "pull-box-sizing" });
  assert.deepEqual(r.warnings, []);
});

test("describe and run expose the limitation banner for a screening tile (spec-v1190)", async () => {
  const d = await describe({ id: "manual-j-cooling" });
  assert.match(d.limitation.headline, /Not a Manual J/);
  const r = await run({ id: "manual-j-cooling" });
  assert.match(r.limitation.headline, /Not a Manual J/);
});

test("a tile without a limitation banner reports limitation: null", async () => {
  const d = await describe({ id: "pull-box-sizing" });
  assert.equal(d.limitation, null);
});

test("run_calculators evaluates a batch, isolating a bad item (spec-v1187)", async () => {
  const r = await runMany({ calls: [
    { id: "pull-box-sizing", inputs: { pull_type: "straight", largest_raceway_in: 2, other_raceways_in: 0 } },
    { id: "no-such-tile", inputs: {} },
    { id: "pull-box-sizing", inputs: { pull_type: "straight", largest_raceway_in: 3, other_raceways_in: 0 } },
  ] });
  assert.equal(r.count, 3);
  assert.equal(r.results[0].result.governing, 16);
  assert.match(r.results[1].error, /no-such-tile/);
  assert.equal(r.results[2].result.governing, 24);
});

test("run_calculators rejects an over-cap batch, naming the cap", async () => {
  await assert.rejects(
    () => runMany({ calls: new Array(51).fill({ id: "pull-box-sizing" }) }),
    /max 50/,
  );
});

test("describe returns the full example gallery with an example alias (spec-v1193)", async () => {
  const d = await describe({ id: "ohms-law" }); // ohms-law ships two worked examples
  assert.ok(Array.isArray(d.examples) && d.examples.length >= 2);
  assert.ok(d.examples.every((e) => e.inputs && e.outputs));
  // The single `example`/`source` aliases stay = examples[0] for older callers.
  assert.deepEqual(d.example.inputs, d.examples[0].inputs);
  assert.equal(d.source, d.examples[0].source);
});

test("describe returns a structured citation and resolved related tiles (spec-v1185)", async () => {
  const d = await describe({ id: "pull-box-sizing" });
  assert.match(d.citation.text, /NEC/);
  assert.ok(d.citation.locator, "locator from the worked example");
  assert.ok(Array.isArray(d.related) && d.related.length > 0);
  assert.ok(d.related.every((r) => typeof r.id === "string" && typeof r.name === "string"));
  // The flat `source` string stays as a compatibility alias.
  assert.equal(typeof d.source, "string");
});

test("related drops a dangling id that points at a never-landed tile (spec-v1185)", async () => {
  // rc-tbeam-flexure's curated list includes rc-beam-doubly-reinforced, which
  // is not a real tile; the resolver must drop it rather than surface a name-less id.
  const d = await describe({ id: "rc-tbeam-flexure" });
  assert.ok(d.related.every((r) => r.name), "every related id resolved to a real name");
  assert.ok(!d.related.some((r) => r.id === "rc-beam-doubly-reinforced"), "the dangling id is dropped");
});

test("flagship electrical tiles expose hand-authored schemas (spec-v1184 coverage growth)", async () => {
  const vd = await describe({ id: "voltage-drop" });
  assert.equal(vd.inputs_source, "renderer");
  assert.deepEqual(vd.inputs.find((i) => i.key === "phase").options.map((o) => o.value), ["single", "three"]);
  await assert.rejects(
    () => run({ id: "voltage-drop", inputs: { phase: "dual", material: "copper", awg: "12", length_ft: 100, current_A: 20, source_voltage_V: 120 } }),
    /Allowed: "single", "three"/,
  );
  const r = await run({ id: "voltage-drop", inputs: { phase: "single", material: "copper", awg: "12", length_ft: 100, current_A: 20, source_voltage_V: 120 } });
  assert.match(r.outputs.find((o) => o.key === "drop_V").display, /V$/);
  const ol = await describe({ id: "ohms-law" });
  assert.equal(ol.inputs_source, "renderer");
});

test("extracted bespoke schemas expose enum options and validate (spec-v1184 growth)", async () => {
  const d = await describe({ id: "conduit-fill" }); // bespoke renderer, schema from the extractor fixture
  assert.equal(d.inputs_source, "renderer");
  const conduit = d.inputs.find((i) => i.key === "conduit");
  assert.deepEqual(conduit.options.map((o) => o.value), ["EMT", "PVC_40", "RMC"]);
  await assert.rejects(() => run({ id: "conduit-fill", inputs: { conduit: "FLEX" } }), /Allowed/);
  // The extractor also carries the tile's citation text (attribution).
  assert.match(d.citation.text, /NEC/);
});

test("a numeric-select tile publishes its enum as numbers, and run honors both forms", async () => {
  // wire-ampacity's renderer does `Number(sel.select.value)`, so the compute
  // wants a number. The extractor publishes the enum as numbers rather than
  // withholding it, and run() snaps a string form onto the same option.
  const d = await describe({ id: "wire-ampacity" });
  assert.equal(d.inputs_source, "renderer");
  const rating = d.inputs.find((i) => i.key === "insulation_rating_C");
  assert.deepEqual(rating.options.map((o) => o.value), [60, 75, 90]);
  const asNumber = await run({ id: "wire-ampacity", inputs: { awg: "12", material: "copper", insulation_rating_C: 75 } });
  const asString = await run({ id: "wire-ampacity", inputs: { awg: "12", material: "copper", insulation_rating_C: "75" } });
  assert.deepEqual(asString.result, asNumber.result);
  await assert.rejects(() => run({ id: "wire-ampacity", inputs: { insulation_rating_C: 105 } }), /Allowed/);
});

test("a bespoke-renderer tile degrades to compute introspection, no crash", async () => {
  // A bespoke renderer whose only inputs are LISTS: nothing static can project
  // a list-valued field, so this tile keeps degrading. (anchor-embedment stood
  // here until 2026-11-23, when the extractor learned to read a yes/no select
  // the renderer turns into a boolean itself, and it gained a real schema.)
  const d = await describe({ id: "panel-rebalance" });
  assert.equal(d.inputs_source, "compute");
  assert.ok(Array.isArray(d.inputs) && d.inputs.length > 0);
  assert.ok(d.inputs.every((i) => typeof i.name === "string"));
  // ...but its citation is still exposed via the extracted renderer citations.
  assert.match(d.citation.text, /Citation:/);
});

test("a US-facing tile over a metric correlation advertises the units its page shows", async () => {
  // dyno-correction-sae's fields are US units (baro_inhg) over a correlation
  // published in SI (baro_mbar). The compute takes BOTH families, so the door
  // advertises the page's own keys -- with labels, units and output
  // descriptors -- instead of degrading to bare SI param names.
  const d = await describe({ id: "dyno-correction-sae" });
  assert.equal(d.inputs_source, "renderer");
  const keys = d.inputs.map((i) => i.key ?? i.name);
  assert.ok(keys.includes("baro_inhg"), "advertises the key the page asks for");
  assert.ok(keys.includes("baro_mbar"), "and still names the correlation-native alternate");
  const inhg = d.inputs.find((i) => i.key === "baro_inhg");
  assert.match(inhg.label, /in Hg/, "carrying the unit in its label");
  assert.ok(d.outputs && d.outputs.length, "and the outputs a person sees");
});

test("the two unit families of a US-facing tile agree", async () => {
  // The page's example and the correlation-native fixture are the same
  // physical air; both must reach the same correction factor through run().
  const us = await run({
    id: "dyno-correction-sae",
    inputs: { observed_hp: 400, baro_inhg: 28.94, air_temp_f: 86, humidity_pct: 0 },
  });
  const si = await run({
    id: "dyno-correction-sae",
    inputs: { observed_hp: 400, baro_mbar: 28.94 * 33.8638866667, air_temp_c: 30, humidity_pct: 0 },
  });
  assert.ok(!us.result.error && !si.result.error);
  assert.ok(Math.abs(us.result.cf - si.result.cf) < 1e-12, "same correction factor either way");
  assert.deepEqual(us.warnings, [], "and the page's own keys draw no unknown-key warning");
});

test("a number that spells a select option is accepted and normalized to that option", async () => {
  // pan-conversion's pan_depth_in is a <select> whose options are the strings
  // "2.5" / "4" / "6". Its own worked-example fixture records the input as the
  // number 4, so a strict includes() rejected the tile's published example
  // through the documented run path -- as it did for seven tiles.
  const out = await run({
    id: "pan-conversion",
    inputs: { target_servings: 120, portion_oz: 6, pan_size: "full", pan_depth_in: 4 },
  });
  assert.equal(out.inputs.pan_depth_in, "4", "normalized to the option the compute is written against");
  assert.equal(typeof out.inputs.pan_depth_in, "string");
  assert.ok(!out.result.error, "the compute runs on the normalized value");
});

test("a select value outside the option set is still rejected by name", async () => {
  await assert.rejects(
    () => run({ id: "pan-conversion", inputs: { pan_depth_in: 9 } }),
    /invalid value for "pan_depth_in": 9\. Allowed: "2\.5", "4", "6"\./,
  );
});

test("every tile's own worked example runs clean through the MCP run path", async () => {
  // The end-to-end version of the two cases above: whatever an agent reads off
  // describe() and replays must not be rejected by run().
  const { readFile } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const path = fileURLToPath(new URL("../fixtures/worked-examples.json", import.meta.url));
  const rows = JSON.parse(await readFile(path, "utf8")).rows;
  const seen = new Set();
  const failures = [];
  for (const r of rows) {
    if (seen.has(r.tile_id)) continue;
    seen.add(r.tile_id);
    try {
      await run({ id: r.tile_id, inputs: r.inputs });
    } catch (e) {
      failures.push(`${r.tile_id}: ${e.message}`);
    }
  }
  assert.deepEqual(failures, [], "no tile may reject its own published example");
});

// The answer side of a worked example used to print the compute's raw result
// keys ("drop_V 7.45") because a renderer schema's output descriptors are
// display-line ids, not result keys. The captions the calculator itself prints
// above each output line are the honest source, and they are now extracted the
// same way the input labels are.
test("outputLabels names a result key with the caption the calculator prints", async () => {
  const { outputLabels } = await import("../../mcp/catalog.mjs");
  const vd = await outputLabels("voltage-drop");
  assert.equal(vd.drop_V, "Voltage drop");
  assert.equal(vd.percent, "Percent drop");
  // A line that shows two results is captioned for the one it leads with.
  const sd = await outputLabels("sprinkler-density");
  assert.equal(sd.total_gpm, "Total gpm");
  assert.equal(sd.density_gpm_per_ft2, undefined, "the second value on that line stays keyed");
  // An error branch never names the key it happens to print.
  for (const id of ["voltage-drop", "sprinkler-density", "acme-thread-depth"]) {
    const m = await outputLabels(id);
    assert.equal(m.error, undefined, `${id} must not label the error key`);
  }
});

// A declarative renderer describes each output line by its DISPLAY id ("v",
// "cf"), so reading `outputs[].key` as a result key named almost nothing --
// and once named the wrong number. The line's own formatter says which result
// the caption sits above.
test("outputLabels reads a declarative renderer's formatter, not its display id", async () => {
  const { outputLabels } = await import("../../mcp/catalog.mjs");
  // `{ key: "F", label: "Clamp load", value: (r) => fmt(r.F_lb, ...) }`: the
  // display id is "F", the caption belongs to `F_lb`.
  const bt = await outputLabels("bolt-torque");
  assert.equal(bt.F_lb, "Clamp load");
  assert.equal(bt.torque_ft_lb, "Torque");
  assert.equal(bt.F, undefined, "a display id is not a result key");
  const cmd = await outputLabels("concrete-mix-design");
  assert.equal(cmd.wc_ratio, "Water-to-cement");
  assert.equal(cmd.water_lb_yd3, "Water (lb/yd³)");
  // "12 x 8 = 96 panels" is captioned for the whole line, and its display id
  // ("panels") does not repeat the value the line leads with ("panels_l"), so
  // the caption names nothing rather than calling 96 the "Panel grid".
  const sc = await outputLabels("concrete-sawcut-footage");
  assert.equal(sc.panels, undefined, "an unconfirmed multi-value line names nothing");
  assert.equal(sc.panels_l, undefined);
  // But when the author's own display id repeats the leading key, that is them
  // naming it: "12 bags (11.6 before rounding)" is the bag count.
  const st = await outputLabels("stucco-coverage");
  assert.equal(st.bags, "Plaster bags");
});

// The formatter names a line's answers; a key it only TESTS picks the wording.
test("outputLabels skips a key the output line only tests", async () => {
  const { outputLabels } = await import("../../mcp/catalog.mjs");
  // `(r.heating ? "heating: " : "") + fmt(r.q_btuh, 0) + " Btu/hr"` -- the flag
  // in front chooses a word, so the caption belongs to the number behind it.
  const cc = await outputLabels("cooling-coil-total-load");
  assert.equal(cc.q_btuh, "Total coil load");
  assert.equal(cc.heating, undefined, "a flag that only picks wording is not an answer");
  // `(r.clamped ? " (clamped to 0)" : "")` trails rather than leads; same rule.
  const hp = await outputLabels("heat-pump-cold-capacity");
  assert.equal(hp.cap_design, "Delivered capacity at design");
  assert.equal(hp.aux_kw, "Auxiliary heat needed");
});

// "Verdict" is the name of a conclusion. Over the one key a line reports, that
// is exactly right; over a number carried along inside a sentence, it names
// something the reader cannot see.
test("outputLabels keeps a conclusion caption only where the line has one subject", async () => {
  const { outputLabels } = await import("../../mcp/catalog.mjs");
  // `(r) => r.all_pass ? "PASS" : "FAIL"` -- the verdict IS the answer.
  const gh = await outputLabels("guard-handrail-check");
  assert.equal(gh.all_pass, "Verdict");
  // `"FAILS: " + [... "area by " + fmt(r.area_deficit_sqin, 0) ...]` -- the
  // caption is for the sentence, not for the shortfall inside it.
  const ew = await outputLabels("egress-window-check");
  assert.equal(ew.area_deficit_sqin, undefined, "a verdict caption does not name a number it mentions");
  const ff = await outputLabels("fireplace-flue-area");
  assert.equal(ff.surplus_sqin, undefined);
  assert.equal(ff.required_area_sqin, "Required net flue area", "the quantity lines still name their key");
});

// A ratchet, not a target: the share of worked-example answer rows that print
// a name instead of a bare API key. Reading the formatters took it from 1,942
// to 2,989 of 4,844 rows. It may only go up.
test("worked-example answer rows are named, not keyed", async () => {
  const { outputLabels } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const raw = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const rows = Array.isArray(raw) ? raw : (raw.examples || raw.rows || []);
  const seen = new Set();
  let total = 0, named = 0;
  for (const row of rows) {
    if (!row || !row.tile_id || seen.has(row.tile_id)) continue;
    seen.add(row.tile_id);
    const labels = await outputLabels(row.tile_id);
    for (const k of Object.keys(row.outputs || {})) { total += 1; if (labels[k]) named += 1; }
  }
  assert.ok(named >= 2989, `named answer rows fell to ${named} of ${total}; the floor is 2,989`);
});

// A bare `1200` does not say watts. `outputUnits` carries the text a
// hand-written renderer concatenates onto its answer, so the tile page can
// print the number the way the calculator prints it. Display-only: it never
// reaches a compute call, so the rule is only that it reads as a unit.
test("outputUnits reads as a unit, never as part of the number", async () => {
  const { BESPOKE_OUTPUT_UNITS } = await import("../fixtures/bespoke-output-units.js");
  const ids = Object.keys(BESPOKE_OUTPUT_UNITS);
  assert.ok(ids.length >= 658, `unit maps fell to ${ids.length} tiles; the floor is 658`);
  for (const id of ids) {
    for (const [key, u] of Object.entries(BESPOKE_OUTPUT_UNITS[id])) {
      const where = `${id}.${key}`;
      assert.equal(typeof u.prefix, "string", where);
      assert.equal(typeof u.suffix, "string", where);
      assert.ok(u.prefix !== "" || u.suffix !== "", `${where} records no unit at all`);
      assert.ok(u.suffix.length <= 16 && (u.prefix + u.suffix).length <= 24, `${where} is a sentence, not a unit`);
      // A digit against the number reads as part of it ("1200 3-phase").
      assert.ok(!/^\s*[\d.]/.test(u.suffix), `${where} starts with a digit`);
      if ("digits" in u) assert.ok(Number.isInteger(u.digits) && u.digits >= 0 && u.digits <= 10, `${where} decimals ${u.digits}`);
    }
  }
  const { outputUnits } = await import("../../mcp/catalog.mjs");
  assert.deepEqual(outputUnits("abrasive-blast").cfm, { prefix: "", suffix: " cfm", digits: 0 });
  assert.deepEqual(outputUnits("no-such-tile"), {});
});

// The answer string the calculator itself prints, for the renderers that carry
// a format closure. Same rule as the caption pass: only a line that resolves
// to one result key is reported, so a display is never shown against a number
// it is not about.
test("outputDisplays returns the string the calculator prints", async () => {
  const { outputDisplays } = await import("../../mcp/catalog.mjs");
  const ohm = await outputDisplays("ohms-law", { V: 120, I: 10, R: null, P: null });
  // These expectations read "12.00 ohm" and "1,200.00 W" until 2026-11-26,
  // while the page printed "12.000 ohm" -- this test pinned the door's string
  // against itself and called that the string the calculator prints. The page
  // formats with fmt(x, 3) and the hand-authored schema beside it had been
  // written with fmt(x, 2). door-display-matches-page.test.js now compares the
  // two surfaces for every tile rather than one trusting the other.
  assert.equal(ohm.R, "12.000 ohm");
  assert.equal(ohm.P, "1,200.000 W");
  // A bespoke renderer has no format closure and reports nothing rather than
  // guessing.
  assert.deepEqual(await outputDisplays("abrasive-blast", {}), {});
  assert.deepEqual(await outputDisplays("no-such-tile", {}), {});
});

// A ratchet, not a target: the share of worked-example answer rows that print
// with the unit the calculator shows. It may only go up.
test("worked-example answer rows carry their unit", async () => {
  const { outputDisplays, outputUnits } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const raw = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const rows = Array.isArray(raw) ? raw : (raw.examples || raw.rows || []);
  const seen = new Set();
  let total = 0, united = 0;
  for (const row of rows) {
    if (!row || !row.tile_id || seen.has(row.tile_id)) continue;
    seen.add(row.tile_id);
    const units = outputUnits(row.tile_id);
    const displays = await outputDisplays(row.tile_id, row.inputs || {});
    for (const k of Object.keys(row.outputs || {})) { total += 1; if (units[k] || displays[k]) united += 1; }
  }
  assert.ok(united >= 2195, `answer rows with a unit fell to ${united} of ${total}; the floor is 2,195`);
});

// --- the agent door must advertise keys a caller can actually send ---
//
// Three tiles shipped advertising an input name no JSON object could carry, so
// the value never reached the compute and the tile answered from its default.
// The signature parser was reading the destructure as raw text: a maintainer
// comment between two parameters became part of the next name, and a renamed
// key was reported under its local alias.

test("a maintainer comment inside a destructure is not an input name", async () => {
  // npsh-a's signature carries `// positive if source above pump` between two
  // parameters. That comment used to swallow `friction_loss_ft`, so an agent
  // following describe() omitted friction loss and NPSHa came back 2 ft
  // HIGHER -- reading safer than the truth on a cavitation margin.
  const d = await describe({ id: "npsh-a" });
  const names = d.inputs.map((i) => i.name ?? i.key);
  assert.ok(names.includes("friction_loss_ft"), "friction loss is advertised");
  assert.ok(names.every((n) => /^[A-Za-z_$][\w$]*$/.test(n)), `malformed name in ${JSON.stringify(names)}`);
  const withLoss = await run({ id: "npsh-a", inputs: { water_temp_F: 60, source_elevation_relative_ft: 5, friction_loss_ft: 2 } });
  const without = await run({ id: "npsh-a", inputs: { water_temp_F: 60, source_elevation_relative_ft: 5 } });
  assert.equal(withLoss.result.H_friction_ft, 2, "the advertised key reaches the compute");
  assert.ok(without.result.NPSHa_ft - withLoss.result.NPSHa_ft > 1.9, "omitting it overstates NPSHa by the friction head");
});

test("a renamed destructure advertises the key, not the local alias", async () => {
  // computeExteriorOpeningProtection destructures `{ protected: prot }`. The
  // door used to advertise "protected: prot", which an agent cannot send --
  // so every call read as unprotected and the allowable opening area was
  // computed against the wrong IBC 705.8 band.
  const d = await describe({ id: "exterior-opening-protection" });
  const names = d.inputs.map((i) => i.name ?? i.key);
  assert.ok(names.includes("protected"));
  assert.ok(!names.some((n) => n.includes(":")));
  const inputs = { fsd_ft: 7, wall_area: 400, actual_opening: 60 };
  const on = await run({ id: "exterior-opening-protection", inputs: { ...inputs, protected: true } });
  const off = await run({ id: "exterior-opening-protection", inputs: { ...inputs, protected: false } });
  assert.equal(on.result.allowable_pct, 25);
  assert.equal(off.result.allowable_pct, 10);
});

test("a compute whose signature cannot be read still advertises its inputs", async () => {
  // computeRentVsBuy takes a bare object, so there is no destructure to parse
  // and the door advertised nothing at all for a tile that needs 13 values.
  // The publisher-verified worked example supplies the key set instead.
  const d = await describe({ id: "rent-vs-buy" });
  const names = d.inputs.map((i) => i.name ?? i.key);
  assert.ok(names.length >= 13, `advertised only ${names.length} inputs`);
  for (const key of Object.keys(d.example.inputs)) {
    assert.ok(names.includes(key), `${key} is advertised`);
  }
});

test("every tile advertises every key its own worked example sets", async () => {
  // The example is authored separately from the signature, so it is an
  // independent statement of what the tile takes. A key it sets that the door
  // does not name is a value an agent would omit. Mirrors check-both-doors.
  const { TOOLS } = await import("../../tools-data.js");
  const missing = [];
  for (const t of TOOLS) {
    const d = await describe({ id: t.id });
    if (!d.example || !d.example.inputs) continue;
    const names = new Set((d.inputs || []).map((i) => i.name ?? i.key));
    for (const k of Object.keys(d.example.inputs)) if (!names.has(k)) missing.push(`${t.id}.${k}`);
  }
  assert.deepEqual(missing, []);
});

// --- answer_query reaches the tiles that have no field shard ---
//
// Only a tile with a renderer schema gets a data/fields shard, so 379 tiles
// fall to the describe() projection in fieldRowsFor. That projection required
// both `key` and `label`, and an introspected input has neither -- it has a
// `name` and nothing else -- so it returned an empty row list and a question
// about any of those tiles could only ever answer NO_VALUES.

test("a calculator with no renderer schema still yields fillable rows", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // The box-culvert tiles carry no renderer schema, so they were absent from
  // the field index entirely. Their numeric fields are indexed now.
  const r = await answerQuery({ query: "box culvert headwater 36 in span 48 in rise 60 cfs" });
  assert.match(r.id, /^box-culvert-/, "the question reached a box-culvert tile");
  assert.notEqual(r.status, "NO_VALUES", "the projection produced rows to fill");
  assert.equal(Number(r.inputs.flow_cfs), 60);
});

test("a coded or list-valued input is never guessed at from a number in the question", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // `config` wants "wingwall_30_75". A numeric extractor handed a projected row
  // with no options scrapes the first number it sees and fills the field with
  // "30" -- a confidently wrong answer. Twenty-one fields did exactly that.
  const r = await answerQuery({ query: "box culvert headwater 36 in span 48 in rise 60 cfs 30 degree wingwall" });
  assert.ok(!("config" in (r.inputs || {})), "config was not filled from a stray number");
});

// --- an input key the compute cannot receive ---
//
// `run` spreads the caller's object into the compute, so a key the destructure
// does not name is dropped without a word and the tile answers from its
// defaults: a confident number built on a value the caller believes it supplied.

test("run warns on an input key the calculator cannot receive", async () => {
  const r = await run({ id: "ohms-law", inputs: { V: 120, I: 10, Rr: 5 } });
  const w = r.warnings.find((x) => x.key === "Rr");
  assert.ok(w, "the misspelled key is named");
  assert.equal(w.rule, "unknown");
  assert.ok("result" in r, "advisory only -- the compute still answers");
});

test("the key the tile's own PAGE shows is honored, not warned about", async () => {
  // time-alignment was one of four tiles whose renderer converted units at the
  // boundary: the page asked for ambient_F, the compute took ambient_C, and an
  // agent replaying the page's example got a different answer. The compute now
  // takes either, so the page's key computes the page's answer.
  const f = await run({
    id: "time-alignment",
    inputs: { d_main_ft: 80, d_delay_ft: 30, ambient_F: 71.6, haas_offset_ms: 15 },
  });
  const c = await run({
    id: "time-alignment",
    inputs: { d_main_ft: 80, d_delay_ft: 30, ambient_C: 22, haas_offset_ms: 15 },
  });
  assert.deepEqual(f.warnings, [], "the page's key is a real input");
  assert.ok(Math.abs(f.result.recommended_delay_ms - c.result.recommended_delay_ms) < 1e-9,
    "71.6 F is 22 C and answers the same");
});

test("a compute that collects a shape-dependent key set is never warned about", async () => {
  // computeGeometry({ shape, ...args }) reads a different set of keys per
  // shape and every one is legitimate, so its parameter list cannot be checked
  // against a key list and is not.
  const r = await run({ id: "geometry", inputs: { shape: "circle", radius: 5 } });
  assert.deepEqual(r.warnings.filter((w) => w.rule === "unknown"), []);
  assert.ok(!r.result.error, "and it still computes");
});

test("every tile's own worked example runs warning-free through the door", async () => {
  const { readFile } = await import("node:fs/promises");
  const raw = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const seen = new Set();
  const bad = [];
  for (const row of raw.rows) {
    if (seen.has(row.tile_id)) continue;
    seen.add(row.tile_id);
    // Explicit inputs, so the worked-example shortcut cannot skip the check.
    const out = await run({ id: row.tile_id, inputs: { ...row.inputs } });
    for (const w of out.warnings || []) if (w.rule === "unknown") bad.push(`${row.tile_id}.${w.key}`);
  }
  assert.deepEqual(bad, []);
});

test("an answer unit is applied to the number the renderer actually prints", async () => {
  // The affixes are extracted from a renderer's display expression, which may
  // scale the value first. `breakeven` prints
  // `fmt(r.contribution_margin_ratio * 100, 2) + "%"`, so recording "%" against
  // the raw 0.6 made the tile page read "0.6%" for a sixty-percent margin.
  const { formatWithUnit, outputUnits } = await import("../../mcp/catalog.mjs");
  const u = outputUnits("breakeven").contribution_margin_ratio;
  assert.equal(u.scale, 100, "the x100 the renderer applies is recorded, not discarded");
  assert.equal(formatWithUnit(u, 0.6, "0.6", "Contribution margin ratio"), "60%");

  // A scale that cannot be attributed to one line is not recorded at all:
  // riprap-d50 prints D50 on one line and the layer thickness (d50_in * 1.5) on
  // another, and reading the 1.5 off the wrong line reported 11.7 in as 17.6.
  const d50 = outputUnits("riprap-d50").d50_in;
  assert.ok(!d50 || typeof d50.scale !== "number", "an ambiguous scale is dropped, not guessed");
});

test("a unit that cannot be reproduced from the raw value is dropped", async () => {
  // `recirc-loop-sizing` prints `"1 / " + fmt(1 / r.recommended_hp, 0) + " HP"`.
  // A reciprocal cannot be rebuilt from the raw number, so " HP" is not kept --
  // it would have printed 0.333 HP where the tool says 1 / 3 HP.
  const { outputUnits } = await import("../../mcp/catalog.mjs");
  assert.ok(!outputUnits("recirc-loop-sizing").recommended_hp);
});

test("a renderer that imports the output factory under its own name is still read", async () => {
  // Twelve modules do `import { makeOutputLine as _moG, fmt as _fmtG }`, and
  // the extractor anchored on the literal name -- so it read NO output lines at
  // all for those renderers and 73 tiles named none of their answers. The
  // captions were in the source the whole time. (The input side hit the same
  // shape once: there it was a prefix a `\w*` still matched, `_v26makeNumber`.
  // A rename to `_v26makeOut` it cannot.)
  const d = await describe({ id: "rainwater-yield" }); // calc-cross.js, uses _moG
  assert.equal(d.outputs_source, "captions");
  assert.ok(d.outputs.some((o) => o.label === "Annual yield"), "reads the renamed factory's caption");
  const { outputUnits } = await import("../../mcp/catalog.mjs");
  assert.equal(outputUnits("rainwater-yield").annual_gal.suffix, " gal", "and the unit beside it");
});

test("a renderer that calls its result something other than r is still read", async () => {
  // The caption reads were anchored on a literal `r.`, but `overtime` holds its
  // result in `x` and twenty-one other tiles use `res` -- so four captions
  // ("Regular pay", "Overtime pay", "Double-time pay", "Gross pay") sat one
  // character away from being read, and the tile named none of its answers.
  const d = await describe({ id: "overtime" });
  assert.equal(d.outputs_source, "captions");
  const labels = d.outputs.map((o) => o.label);
  for (const want of ["Regular pay", "Overtime pay", "Gross pay"]) {
    assert.ok(labels.includes(want), `names "${want}"`);
  }
});

test("a renderer that renames the INPUT factories still exposes a field schema", async () => {
  // The same rename blind spot as the answer side, on the side that feeds
  // run()'s input contract and the website's one-box. `rope-ma` builds its
  // dropdown with `_msF(...)` -- makeSelect under another name -- so the strict
  // parser, which matched the literal `makeSelect(`, saw no fields at all.
  const d = await describe({ id: "rope-ma" });
  assert.equal(d.inputs_source, "renderer");
  const rig = d.inputs.find((i) => i.key === "rig");
  assert.equal(rig.kind, "select", "the dropdown is typed, not a bare param");
  assert.ok(rig.options.length > 1, "and its options resolve");
  // A typed select is also an enforced one.
  await assert.rejects(() => run({ id: "rope-ma", inputs: { rig: "not-a-rig" } }), /Allowed/);
});

test("a boolean answer is printed in the calculator's own words", async () => {
  // A worked-example fixture records a boolean as 0 or 1, and the tile page
  // printed that literally: `ltv` asked "PMI required?" and answered "0" where
  // the calculator says "No". The renderer states both words in one place.
  const { outputBooleans } = await import("../../mcp/catalog.mjs");
  assert.deepEqual(outputBooleans("ltv").pmi_required, { t: "Yes (LTV > 80%)", f: "No" });
  assert.deepEqual(outputBooleans("truss-capacity").pass, { t: "PASS", f: "FAIL" });

  // Only a COMPLETE ternary is taken. `sprinkler-density` writes
  // `r.meets_minimum === null ? "n/a" : (r.meets_minimum ? "yes" : "no (" + ...)`
  // -- the false branch is a fragment, and printing it alone would leave the
  // answer truncated mid-sentence, so the tile is refused rather than guessed.
  assert.ok(!outputBooleans("sprinkler-density").meets_minimum);
});

test("run returns the exact word for a boolean answer, and nothing invented for a number", async () => {
  // A boolean is the one case where the door can hand back a display string
  // without rebuilding anything: the renderer states both words as literals, so
  // the string for this state is verbatim what the page prints.
  const r = await run({ id: "ltv" });
  const pmi = r.outputs.find((o) => o.key === "pmi_required");
  assert.equal(pmi.display, "No");
  assert.equal(r.result.pmi_required, false, "and it agrees with the raw result");

  // Numbers stay bare. Their affixes sit around a display expression that may
  // scale the value, so prefix + raw + suffix is not the page's string.
  const ltv = r.outputs.find((o) => o.key === "ltv_percent");
  assert.equal(ltv.display, null);
  assert.equal(typeof r.result.ltv_percent, "number");
});

test("a curated alias corroborates the calculator it is curated for", async () => {
  // answer_query refuses to answer from a weak match: the question must carry
  // values or name the calculator. But the alias corpus exists precisely
  // because people do not use the name -- someone deliberately mapped "romex
  // ampacity" to the tile it answers -- and that mapping was not being counted.
  // Over a 300-term sample of the corpus, 70 questions came back NO_MATCH and
  // in 65 of them the ranker's top hit was already the alias's own target.
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // The query has to be one ONLY the alias path can corroborate. "romex
  // ampacity" was the first choice and was a bad one: the tile it reaches is
  // named "...Ampacity...", so the name check already corroborated it and the
  // test passed with the alias path deleted. This phrasing shares no word with
  // its calculator's name and carries no values, so the curated mapping is the
  // only thing that can vouch for it.
  const r = await answerQuery({ query: "how far will a stream reach" });
  assert.notEqual(r.status, "NO_MATCH", "a curated phrasing resolves to its calculator");
  assert.equal(r.id, "projectile-range");

  // The guard still holds where nothing corroborates: no values, no name, and
  // no curated mapping to the tile that ranked first.
  const none = await answerQuery({ query: "zzzz qqqq" });
  assert.equal(none.status, "NO_MATCH");
});

test("a rejected id or uri names the fix, and reports what was actually read", async () => {
  const { readResource } = await import("../../mcp/catalog.mjs");
  // An unknown id is the agent's most likely mistake, so say how to find a real
  // one rather than only that this one is wrong.
  await assert.rejects(() => describe({ id: "volts-drop" }), /unknown calculator id: "volts-drop"\. Call search_calculators/);
  await assert.rejects(() => run({ id: "volts-drop" }), /Call search_calculators/);
  // The uri error used to interpolate the raw argument, so a caller that passed
  // an object got "unknown resource uri: [object Object]" -- naming neither the
  // mistake nor the fix.
  await assert.rejects(() => readResource("roughlogic://nope"), /Valid forms are/);
});

test("a partly-mapped numeric tile still earns its labels", async () => {
  // The extractor used to refuse a pure-numeric tile unless EVERY compute
  // param mapped to a field, reasoning that "introspection alone is just as
  // good". That held when a schema's only payoff was its enum values. It does
  // not now: a schema also carries the field's LABEL and its min/max, and a
  // compute signature has no captions to give.
  const d = await describe({ id: "abatement-containment" });
  assert.equal(d.inputs_source, "renderer");
  const len = d.inputs.find((f) => f.key === "room_len_ft");
  assert.equal(len.label, "Containment length (ft)");
  assert.equal(len.attrs.min, "0", "and the bound that lets run() warn on a bad value");

  // The params the parser could not map are still named -- describe completes a
  // partial schema from introspection, so nothing is under-reported. This is
  // what makes keeping a partial schema safe rather than lossy.
  const example = d.example && d.example.inputs;
  const advertised = new Set(d.inputs.map((f) => f.key ?? f.name));
  for (const key of Object.keys(example || {})) {
    assert.ok(advertised.has(key), `example key ${key} is still advertised`);
  }
});

// One name for the key, on every descriptor, for every tile.
//
// `describe` builds its input list by two routes -- a renderer's declared
// schema, which names a field `key`, and recovery from the compute signature,
// which named it `name` and nothing else. The published outputSchema tells an
// agent to read `key`. So on the 40 tiles that take the second route (105
// inputs) an outside caller following the contract read `undefined` and had no
// name to send: pv-performance-ratio's eleven loss factors, loan-limits'
// county, bridge-formula's axle arrays.
//
// It stayed invisible because every reader inside this repo had already worked
// around it -- build-field-index's rowFor and check-both-doors both say
// `field.key ?? field.name`. A contract its own consumers defend themselves
// against is not a contract, and no gate had ever asked the question from
// outside. This asks it for the whole catalog.
test("every advertised input carries a usable `key`, whichever route described it", async () => {
  const { describe } = await import("../../mcp/catalog.mjs");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");

  const keyless = [];
  let tiles = 0, fields = 0, viaCompute = 0;
  for (const id of Object.keys(RENDERER_MAP)) {
    let d;
    try { d = await describe({ id }); } catch { continue; }
    if (!d.runnable || !Array.isArray(d.inputs) || !d.inputs.length) continue;
    tiles++;
    if (d.inputs_source === "compute") viaCompute++;
    for (const f of d.inputs) {
      fields++;
      if (typeof f.key !== "string" || !f.key) keyless.push(`${id}.${f.name ?? "?"}`);
    }
  }

  assert.ok(tiles > 2200, `swept the catalog, not a corner of it (${tiles} tiles)`);
  assert.ok(viaCompute > 0, "and included the signature-introspection route it is about");
  assert.deepEqual(
    keyless.slice(0, 12),
    [],
    `${keyless.length} of ${fields} advertised inputs have no \`key\` to send`,
  );

  // `name` stays, because things are built on it. The two must not disagree.
  const d = await describe({ id: "egress-capacity" });
  assert.equal(d.inputs_source, "compute", "this tile is described from its signature");
  assert.equal(d.inputs.length, 6);
  for (const f of d.inputs) assert.equal(f.key, f.name, "key and its legacy alias agree");
  assert.ok(d.inputs.some((f) => f.key === "occupant_load"), "and the keys are the real parameters");
});

// The calculator's own words, on the inputs that had none.
//
// 102 advertised inputs carried no human text at all: `concrete.length_ft` came
// back as a bare key while the page beside it said "Length (ft)". The ones that
// actually cost an agent the call were the list-shaped inputs, which said
// nothing about their format -- nothing in `motors` tells a caller it wants
// "one per line as FLC,branch-device (A)". The website's tile shells and
// build-field-index already read those captions; describe() was the surface
// withholding them.
test("an input with no schema label still gets the caption its page prints", async () => {
  const { describe } = await import("../../mcp/catalog.mjs");

  const concrete = await describe({ id: "concrete" });
  const len = concrete.inputs.find((f) => f.key === "length_ft");
  // Was null here until 2026-11-26 -- "the extractor could not resolve this
  // one's control" -- because extract-bespoke-schemas.mjs reads the render
  // function's source and so reads one branch of concrete's shape select.
  // extract-conditional-kinds.mjs resolves it by driving the page. The LABEL is
  // what this test is about, and it is unchanged; the kind is asserted so the
  // two surfaces cannot drift apart again.
  assert.equal(len.kind, "number", "the conditional-kinds extractor resolves this one's control now");
  assert.equal(len.label, "Length (ft)", "but the page names it, so the door does too");

  // The payoff case: a list input whose format an agent cannot guess.
  const motors = (await describe({ id: "motor-feeder-multiple" })).inputs.find((f) => f.key === "motors");
  assert.equal(motors.label, "Motors, one per line as FLC,branch-device (A)");
  const cuts = (await describe({ id: "bar-nesting" })).inputs.find((f) => f.key === "cut_list");
  assert.equal(cuts.label, "Cut list, one line per size as length,quantity");

  // A caption is only ever looked UP by a key the compute signature already
  // proves real. It must never introduce a key -- that is what inputLabels'
  // own note warns about, since a field `run` cannot honor would be an
  // advertised input that does not exist. Checked across the catalog.
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { BESPOKE_LABELS } = await import("../fixtures/bespoke-labels.js");
  const invented = [];
  let captioned = 0, textless = 0, fields = 0;
  for (const id of Object.keys(RENDERER_MAP)) {
    let d;
    try { d = await describe({ id }); } catch { continue; }
    if (!Array.isArray(d.inputs)) continue;
    const exKeys = new Set(Object.keys((d.example && d.example.inputs) || {}));
    const labelKeys = new Set(Object.keys(BESPOKE_LABELS[id] || {}));
    for (const f of d.inputs) {
      fields++;
      const hasText = typeof f.label === "string" && !!f.label.trim();
      if (!hasText) textless++;
      // `kind == null` was the proxy for "the schema could not describe this
      // input" until 2026-11-26, when extract-conditional-kinds.mjs published a
      // kind for 134 of them by driving the page. The proxy then counted 38
      // where it had counted over 100 -- the subject moved, not the invariant.
      // The invariant is that the page's own caption map reaches the door, so
      // it is measured directly now.
      else if (labelKeys.has(f.key)) captioned++;
      // A key that exists ONLY in the label map, and is neither a compute
      // parameter nor a key the worked example sends, would be invented text.
      if (!exKeys.has(f.key) && labelKeys.has(f.key) && f.kind == null && !COMPUTE_MAP[id]) {
        invented.push(`${id}.${f.key}`);
      }
    }
  }
  assert.deepEqual(invented, [], "no advertised key comes from the label maps alone");
  assert.ok(captioned >= 100, `page captions reach the door (${captioned} kind-less inputs carry one)`);
  assert.ok(
    textless <= 196,
    `inputs with no human text may only shrink: ${textless} of ${fields} (was 296 before the captions, 196 after)`,
  );
});

// The unknown-key warning, and the exemption mcp/README.md claims for it.
//
// The README promises `run_calculator` warns when it is handed a key the
// calculator cannot receive -- "an unrecognised key is dropped silently and the
// tile answers from its defaults: a confident number built on a value the
// caller believes it supplied" -- and then states an exemption: "Calculators
// that legitimately take a shape-dependent key set are exempt, since their
// accepted keys are not a fixed list."
//
// Nothing tested either half. A promise with an exemption is the shape that
// rots: the exemption is decided by `acceptsOnlyNamedKeys`, which reads the
// compute's SOURCE for a rest element, so any compute refactored to
// `({ a, ...rest })` would quietly stop warning and no one would know. This
// pins the promise, the exemption, and the structural reason for it.
test("an unknown input key is reported, except where the key set really is shape-dependent", async () => {
  const { describe, run } = await import("../../mcp/catalog.mjs");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const { COMPUTE_MAP, importCalc } = await import("../fixtures/compute-map.js");

  const BOGUS = "zzz_definitely_not_a_key";
  const falsePositives = [];
  const silent = [];
  let tested = 0, reported = 0;

  for (const id of Object.keys(RENDERER_MAP)) {
    let d;
    try { d = await describe({ id }); } catch { continue; }
    const example = (d.example && d.example.inputs) || null;
    if (!d.runnable || !example || !Object.keys(example).length) continue;
    tested += 1;

    // The worse direction: a key the tile DOES take, reported as ignored. That
    // would tell an agent a good value never arrived, and the honest response
    // to such a warning is to stop trusting the answer.
    const own = await run({ id, inputs: { ...example } });
    for (const w of own.warnings || []) {
      if (w.rule === "unknown") falsePositives.push(`${id}: "${w.key}" is an example key, reported unknown`);
    }

    const probed = await run({ id, inputs: { ...example, [BOGUS]: 1 } });
    if ((probed.warnings || []).some((w) => w.rule === "unknown" && w.key === BOGUS)) reported += 1;
    else silent.push(id);
  }

  assert.ok(tested > 2200, `the catalog is swept (${tested} tiles)`);
  assert.deepEqual(falsePositives.slice(0, 10), [], `${falsePositives.length} tile(s) called one of their own example keys unknown`);

  // The exemption, named rather than counted -- and each name has to earn it
  // from its signature, which is what `acceptsOnlyNamedKeys` actually tests.
  assert.deepEqual(
    silent.sort(),
    // square-footage left this list on 2026-12-08: computeArea names every
    // shape dimension now, so describe() and the door can see them.
    ["geometry"],
    `${silent.length} tile(s) accept an unknown key in silence. A new one here means a compute gained a rest ` +
    `element: either its key set really is shape-dependent (add it, and say why) or the warning it just lost ` +
    `is one a caller needed.`,
  );
  for (const id of silent) {
    const reg = COMPUTE_MAP[id];
    const src = (await importCalc(reg.module))[reg.fn].toString();
    const params = src.slice(src.indexOf("("), src.indexOf("{", src.indexOf("(")) + 60);
    assert.match(params, /\.\.\./, `${id} is exempt because its parameters collect a rest element, not by assertion`);
  }
  assert.equal(reported, tested - silent.length, "every other tile reports the bogus key");
});

// The fourth door warning: an input left out that has no default.
//
// `run_calculator` returns four advisory warnings -- unbounded, missing,
// out-of-range, unknown-key. The range ones are covered by the bounds work and
// the unknown-key one by the test above; `missing` had nothing. It guards the
// same failure as the others: a confident answer computed from a blank the
// caller believes it supplied.
//
// 716 omissions of a required key across the catalog, and the promise holds --
// every one is named in a warning. Two things look like holes and are not,
// which is why they are asserted here rather than left to be rediscovered:
//
//   THE ONE-INPUT TILE   Deleting the only key leaves `{}`, and `run`
//                        documents that as "no inputs: the worked example is
//                        run". So it answers, with no warning, correctly. 16
//                        tiles read as silent for this reason alone and a
//                        sweep that misses it reports 16 phantom defects.
//   THE INJECTED SHARD   historical-pricing's `shard` has no default and the
//                        example names it, but the door supplies the bundled
//                        data itself, so nothing is missing when a caller
//                        leaves it out.
test("omitting a required input is named in a warning", async () => {
  const { describe, run } = await import("../../mcp/catalog.mjs");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const { COMPUTE_MAP, importCalc } = await import("../fixtures/compute-map.js");

  // Door-supplied, not caller-supplied: the compute takes a data bundle the
  // door closes over.
  const INJECTED = ["historical-pricing::shard"];

  const unwarned = [];
  let probed = 0, warned = 0, singleInput = 0;
  for (const id of Object.keys(RENDERER_MAP)) {
    let d;
    try { d = await describe({ id }); } catch { continue; }
    const example = (d.example && d.example.inputs) || null;
    if (!d.runnable || !example) continue;
    const keys = Object.keys(example);
    if (keys.length < 2) { if (keys.length === 1) singleInput += 1; continue; }

    const reg = COMPUTE_MAP[id];
    if (!reg) continue;
    const fn = (await importCalc(reg.module))[reg.fn];
    // Required = the schema/compute descriptor carries no default. `describe`
    // reports `default: null` for a parameter that has none.
    for (const f of d.inputs || []) {
      if (!f.key || !(f.key in example)) continue;
      if (f.default !== null && f.default !== undefined) continue;
      if (INJECTED.includes(`${id}::${f.key}`)) continue;
      // Only a parameter the compute really destructures without a default.
      const src = fn.toString();
      const head = src.slice(src.indexOf("("), src.indexOf("{", src.indexOf("(")) + 400);
      if (!new RegExp(`\\b${f.key.replace(/[^\w]/g, "")}\\s*(,|=|\\}|:)`).test(head)) continue;
      if (new RegExp(`\\b${f.key.replace(/[^\w]/g, "")}\\s*=`).test(head)) continue;   // has a default

      probed += 1;
      const without = { ...example };
      delete without[f.key];
      const out = await run({ id, inputs: without });
      if ((out.warnings || []).some((w) => w.rule === "missing" && w.key === f.key)) warned += 1;
      else unwarned.push(`${id}::${f.key}${out.result && out.result.error ? " (refused)" : " (ANSWERED anyway)"}`);
    }
  }

  assert.ok(probed > 500, `the catalog's required inputs are swept (${probed} omissions)`);
  assert.deepEqual(
    unwarned.slice(0, 12),
    [],
    `${unwarned.length} required input(s) can be omitted with no warning. An "(ANSWERED anyway)" case is the ` +
    `one this warning exists to prevent: a confident number built on a blank.`,
  );
  assert.equal(warned, probed);

  // The documented fallback, pinned so the 16 tiles it accounts for are never
  // read as defects again.
  assert.ok(singleInput > 10, `single-input tiles exist and are skipped above (${singleInput})`);
  const only = await run({ id: "readability", inputs: {} });
  assert.ok(only.usedExample, "no inputs at all means the worked example runs");
  assert.deepEqual(only.warnings, [], "and a verified example is in-range by construction, so it warns about nothing");
});

// The default the door ADVERTISES must be the one it applies.
//
// `describe().inputs[].default` tells an agent what a tile uses when a field is
// left out. Run a worked example twice -- once omitting the field, once with it
// set to the advertised default -- and the answers have to match, or the
// advertised number is not the one in force.
//
// 461 fields carry a numeric default their example does not supply. Five
// disagree, and the split matters:
//
//   THREE ARE DUAL-UNIT ALTERNATES and correct. computeDynoCorrectionSae takes
//   `baro_mbar` OR `baro_inhg`, `air_temp_c` OR `air_temp_f`; the US box
//   defaults to null precisely so omitting it falls to its SI partner. Same
//   for flocculation-g-value's water_temp_f and time-alignment's ambient_F.
//   The advertised number is the PAGE's prefill for that box, and omitting it
//   is meant to change which input is read.
//
//   TWO ARE A REAL DIVERGENCE, listed by name. The page prefills a meaningful
//   figure and the compute signature defaults to 0, so a person sees one
//   answer and an agent that omits the field gets another. Which surface
//   should move is a judgement about the engineering, not a typo: for
//   srw-geogrid-spacing a buried base course of 0 in leaves MORE exposed wall
//   and so MORE grid layers, and quietly defaulting it to 6 in would relax a
//   retaining-wall design. That is left as it stands, recorded rather than
//   guessed at, and pinned here so a SIXTH case has to be looked at.
test("an advertised default is the one the tile actually applies", async () => {
  const { describe, run } = await import("../../mcp/catalog.mjs");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const stable = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" && Number.isFinite(v) ? Number(v.toPrecision(10)) : v));

  const KNOWN = [
    // Dual-unit alternates: omitting the US box falls to its SI partner.
    "dyno-correction-sae::baro_inhg",
    "flocculation-g-value::water_temp_f",
    "time-alignment::ambient_F",
    // Page prefill vs a compute default of 0; see the note above.
    "srw-geogrid-spacing::base_course_buried_in",
    "kitchen-makeup-air-deficit::door_closer_force_lbf",
  ];

  const disagree = [];
  let probed = 0;
  for (const id of Object.keys(RENDERER_MAP)) {
    let d;
    try { d = await describe({ id }); } catch { continue; }
    if (!d.runnable || !d.example) continue;
    const example = d.example.inputs || {};
    if (Object.keys(example).length < 2) continue;      // omitting the only key runs the example
    for (const f of d.inputs || []) {
      if (!f.key || typeof f.default !== "number" || !Number.isFinite(f.default)) continue;
      if (f.key in example) continue;
      probed += 1;
      let a, b;
      try {
        a = await run({ id, inputs: { ...example } });
        b = await run({ id, inputs: { ...example, [f.key]: f.default } });
      } catch { continue; }
      if (!a.result || !b.result || a.result.error || b.result.error) continue;
      if (stable(a.result) === stable(b.result)) continue;
      const key = `${id}::${f.key}`;
      if (!KNOWN.includes(key)) disagree.push(`${key} advertises ${f.default}, but omitting it changes the answer`);
    }
  }

  assert.ok(probed > 400, `the defaults are swept (${probed} fields)`);
  assert.deepEqual(disagree.slice(0, 8), [], `${disagree.length} advertised default(s) are not the one in force`);
});

// A free-text input cannot be filled from a question, and the refusal has to
// be useful rather than a dead end.
//
// `answer_query` reads NUMBERS out of a question. 15 calculators take free
// text instead -- a chemical formula, a primer or codon sequence, a paragraph
// to score, a close date, a list of numbers typed as one blob -- so a question
// naming one of them carries nothing this surface will bind. "molecular weight
// of C6H12O6" picks the right calculator and still cannot fill it.
//
// Widening that is deliberately NOT done. catalog.mjs records what happened
// the last time this path was loosened on a proxy: 22 tiles that did not
// qualify ran their OWN DEFAULTS and came back as `status: "OK"`, so "Rent vs
// Buy" answered a question carrying no numbers with a $400,000 purchase price
// nobody had supplied. The governing rule beside it -- a wrong answer is worse
// than no answer -- is why the refusal stands.
//
// What this pins is that the refusal is RECOVERABLE: it names the calculator,
// so an agent needs exactly one more call, and that call works.
test("a free-text calculator refuses a question by name, and the named id then runs", async () => {
  const { answerQuery, run, describe } = await import("../../mcp/catalog.mjs");

  const asked = await answerQuery({ query: "molecular weight of C6H12O6" });
  assert.equal(asked.status, "NO_VALUES", "it will not read a word out of a question as a value");
  assert.equal(asked.id, "molecular-weight", "but it names the calculator it identified");
  assert.match(asked.message, /describe_calculator/, "and points at the call that lists the inputs");

  // The one further call an agent makes from that answer.
  const d = await describe({ id: asked.id });
  const key = d.inputs.find((f) => f.key === "formula");
  assert.ok(key, "the input it needs is advertised");
  const out = await run({ id: asked.id, inputs: { formula: "C6H12O6" } });
  assert.ok(!out.result.error, `and the value runs: ${out.result.error || ""}`);
  assert.ok(Number(out.result.molecular_weight) > 180 && Number(out.result.molecular_weight) < 181,
    `glucose is about 180.16 g/mol, got ${out.result.molecular_weight}`);
});
