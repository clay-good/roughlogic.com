// "Show the steps" (spec-v1964, spec-v106 roadmap pillar 3): under the answer,
// the inputs as the compute received them and every intermediate number it
// returned, so a result can be defended without redoing it. A steps panel
// that prints "undefined" or "NaN" undoes the point, so this runs the panel's
// pure row builder over every tile that exposes a field schema, on each of its
// worked examples, and fails on anything a reader should never see.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { stepRows, stepNum, domFields, drawSteps } from "../../steps-panel.js";
import { humanizeKey } from "../../key-labels.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BAD = /\bundefined\b|\bNaN\b|Infinity|^null$/;

test("the steps panel never prints undefined, NaN, Infinity or a bare null", async () => {
  const { rows } = JSON.parse(readFileSync(resolve(ROOT, "test/fixtures/worked-examples.json"), "utf8"));
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const mods = new Map();
  const load = async (rel) => { const p = resolve(ROOT, rel.replace("../../", "")); if (!mods.has(p)) mods.set(p, await import(p)); return mods.get(p); };
  const bad = [];
  let tiles = 0, checked = 0;
  const seen = new Set();
  for (const row of rows) {
    const id = row.tile_id;
    const cm = COMPUTE_MAP[id], rm = RENDERER_MAP[id];
    if (!cm || !rm) continue;
    const render = (await load(rm.module))[rm.exportName]?.[id];
    const fields = render?.schema?.inputs;
    if (!Array.isArray(fields) || !fields.length) continue;
    const fn = (await load(cm.module))[cm.fn];
    if (typeof fn !== "function") continue;
    if (!seen.has(id)) { seen.add(id); tiles++; }
    const params = row.inputs || {};
    let r; try { r = fn(params); } catch { continue; }
    if (!r || r.error) continue;
    checked++;
    const out = stepRows(fields, params, r, humanizeKey);
    for (const x of out) {
      if (BAD.test(x.label) || BAD.test(x.value) || x.label === "" || x.value === "") bad.push(`${id}: ${x.section} "${x.label}" = "${x.value}"`);
      // `pitch_in_per_ft` once read "Pitch in per (ft)" on 216 worked values.
      if (/ per \(/.test(x.label)) bad.push(`${id}: caption "${x.label}" splits its own quotient`);
    }
    // Every input row must name a real field, in field order, with the value passed.
    const inRows = out.filter((x) => x.section === "in");
    const labels = new Set(fields.map((f) => String(f.label)));
    for (const x of inRows) if (!labels.has(x.label)) bad.push(`${id}: input row "${x.label}" is not one of the tile's fields`);
    // A select prints the option the reader chose, never its internal code.
    for (const f of fields) {
      const opt = Array.isArray(f.options) && f.options.find((o) => String(o.value) === String(params[f.key]));
      if (!opt || opt.label == null) continue;
      const shown = inRows.find((x) => x.label === String(f.label));
      if (shown && shown.value !== String(opt.label)) bad.push(`${id}: select "${f.label}" printed "${shown.value}", not its option "${opt.label}"`);
    }
  }
  assert.ok(tiles > 900, `the guard reached only ${tiles} tiles; did the renderer map or schemas move?`);
  assert.ok(checked > tiles, "each tile's worked examples should run through the panel");
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} bad steps-panel row(s)`);
});

test("an error result shows no steps, and only finite numbers become worked values", () => {
  const fields = [{ key: "a_ft", label: "Length (ft)" }];
  assert.deepEqual(stepRows(fields, { a_ft: 3 }, { error: "nope" }, humanizeKey), []);
  const out = stepRows(fields, { a_ft: 3 }, { a_ft: 3, area_ft2: 9, ok: true, verdict: "fine", bad_ft: NaN, inf_ft: Infinity, x: 4 }, humanizeKey);
  assert.deepEqual(out.map((x) => [x.section, x.label, x.value]), [
    ["in", "Length (ft)", "3"],
    ["out", humanizeKey("area_ft2"), "9"],
  ], "input echo, booleans, text, NaN, Infinity and an uncaptionable key are all left out");
  const sel = [{ key: "soil", label: "Soil class", options: [{ value: "B", label: "Type B" }, { value: "C", label: "Type C" }] }, { key: "n", label: "Count", options: [{ value: 2, label: "Two" }] }];
  assert.deepEqual(stepRows(sel, { soil: "C", n: "2" }, { depth_ft: 5 }, humanizeKey).filter((x) => x.section === "in").map((x) => x.value), ["Type C", "Two"],
    "a select prints the chosen option's text, matching a numeric value given as a string");
  assert.equal(stepRows(sel, { soil: "Z" }, { depth_ft: 5 }, humanizeKey)[0].value, "Z", "a value no option matches is printed as given");
  assert.equal(stepNum(0.010416), "0.0104");
  assert.equal(stepNum(26180.44), "26,180.4");
  assert.equal(stepNum(12.5), "12.5");
  assert.equal(stepNum(7), "7");
});

test("every _simpleRenderer copy creates the steps panel and feeds it each result", () => {
  const missing = [];
  for (const f of readdirSync(ROOT).filter((n) => /^calc-.*\.js$/.test(n))) {
    const src = readFileSync(resolve(ROOT, f), "utf8");
    const i = src.indexOf("function _simpleRenderer");
    if (i < 0) continue;
    const body = src.slice(i, src.indexOf("\n}\n", i));
    const created = (body.match(/_steps = makeStepsPanel\(outputRegion\)/g) || []).length;
    const fed = (body.match(/_steps\.update\(spec\.fields, params, \w+\)/g) || []).length;
    if (created !== 1 || fed !== 1) missing.push(`${f}: created ${created}, fed ${fed}`);
  }
  assert.deepEqual(missing, [], "a _simpleRenderer copy without the steps panel leaves its tiles unexplained");
});

// The hand-written renderers (spec-v1964 extension): each gets one line after
// its main compute call, `stepsFor(outputRegion, inputRegion, keys, r)`. A
// renderer with one main call -- `const X = computeY(...)` followed by a check
// of `X.error`, or its only compute call outside any loop -- that does not
// feed the panel leaves its tile unexplained. Renderers with no such call (input-free references, multi-mode
// pages) are not counted.
test("every hand-written renderer with one main compute call feeds the steps panel", () => {
  const FN = /function (\w*)\(inputRegion,\s*outputRegion[^)]*\)\s*\{/g;
  const CALL = /const (\w+) = (compute\w+)\(/g;
  const close = (s, i, o, c) => { let d = 0; for (let k = i; k < s.length; k++) { if (s[k] === o) d++; else if (s[k] === c && --d === 0) return k; } return -1; };
  const missing = [];
  let fed = 0;
  for (const f of readdirSync(ROOT).filter((n) => /^calc-.*\.js$/.test(n))) {
    const src = readFileSync(resolve(ROOT, f), "utf8");
    for (const m of src.matchAll(FN)) {
      const b = m.index + m[0].length - 1;
      const body = src.slice(b, close(src, b, "{", "}"));
      if (body.includes("_steps")) continue; // a _simpleRenderer copy, checked above
      // The main call is the one whose result is checked for .error; failing
      // that, a renderer's only compute call (outside any loop) is its main one.
      const all = [...body.matchAll(CALL)];
      const mains = all.filter((c) => {
        const pe = close(body, c.index + c[0].length - 1, "(", ")");
        return pe > 0 && new RegExp("\\b" + c[1] + "\\.error\\b").test(body.slice(pe, pe + 400));
      });
      const inLoop = (c) => /\b(for|while)\s*\([^)]*\)\s*\{[^}]*$/.test(body.slice(0, c.index));
      const hookable = mains.length === 1 || (mains.length === 0 && all.length === 1 && !inLoop(all[0]));
      if (!hookable) continue;
      const n = (body.match(/stepsFor\(outputRegion, inputRegion, /g) || []).length;
      if (n === 1) fed++; else missing.push(`${f} ${m[1] || "(anonymous)"}: stepsFor x${n}`);
    }
  }
  assert.ok(fed > 1000, `only ${fed} hand-written renderers feed the panel; did the hook move?`);
  assert.deepEqual(missing, [], "a hand-written renderer with one main compute call does not feed the steps panel");
});

// A hand-written renderer has no field list, so the inputs come off the page:
// each control's own <label for> caption and the value it shows.
function stubRegion(controls) {
  const labels = new Map(controls.map((c) => [c.id, c.label]));
  return {
    querySelectorAll: () => controls.map((c) => ({ id: c.id, type: c.type || "number", tagName: c.tag || "INPUT", value: c.value ?? "", checked: !!c.checked,
      options: c.options || [], selectedIndex: c.selectedIndex ?? 0, closest: () => (c.hidden ? {} : null) })),
    querySelector: (sel) => { const id = /for="([^"]+)"/.exec(sel)?.[1]; return labels.get(id) ? { textContent: labels.get(id) } : null; },
  };
}

test("hand-written renderers: inputs are read from the page, and argument names stay out of the worked values", () => {
  const region = stubRegion([
    { id: "bcw-c", label: "Number of branch circuits", value: "20" },
    { id: "bcw-mat", label: "Material", tag: "SELECT", type: "select-one", options: [{ text: "Copper", value: "cu" }], selectedIndex: 0 },
    { id: "bcw-gfci", label: "GFCI", type: "checkbox", checked: true },
    { id: "bcw-blank", label: "Optional limit", value: "" },
    { id: "bcw-hid", label: "Hidden one", value: "5", hidden: true },
    { id: "bcw-nolabel", label: "", value: "3" },
  ]);
  const { fields, params } = domFields(region);
  assert.deepEqual(fields.map((f) => [f.label, params[f.key]]), [
    ["Number of branch circuits", 20],
    ["Material", "Copper"],
    ["GFCI", "yes"],
  ], "a blank, a hidden and an unlabelled control are left out; a select shows its option text");
  assert.ok(fields.every((f) => f.key.startsWith("\u0000")), "page keys can never collide with a result key");
  // drawSteps on the hand-written path: `circuits` was a compute argument, so it
  // is an input echo and does not repeat under Worked values.
  const made = [];
  const el = () => ({ textContent: "", append(...c) { made.push(...c); }, appendChild(c) { made.push(c); } });
  globalThis.document ??= { createElement: el };
  const body = { textContent: "", append(...c) { made.push(...c); } };
  drawSteps(body, { fields: ["circuits"], params: null, r: { circuits: 20, total_ft: 3600, rolls: 4 } }, (k) => ({ total_ft: "Total (ft)", rolls: "Rolls", circuits: "Circuits" })[k], region);
  const text = JSON.stringify(made.map((m) => m.textContent));
  assert.ok(text.includes("Total (ft)") && text.includes("3,600"), text);
  assert.ok(!text.includes("Circuits"), "an argument name is an input echo, not a worked value");
});

// The other declarative factories (_r, _rEnv, _rPool, _v23SimpleRenderer in 16
// modules, about 145 tiles) call `spec.compute(params)` like _simpleRenderer
// does and feed the panel through stepsFor with their field list. A factory
// that stops doing so drops every tile it builds.
test("every declarative factory that calls spec.compute feeds the steps panel", () => {
  const close = (s, i) => { let d = 0; for (let k = i; k < s.length; k++) { if (s[k] === "{") d++; else if (s[k] === "}" && --d === 0) return k; } return -1; };
  const missing = [];
  let fed = 0;
  for (const f of readdirSync(ROOT).filter((n) => /^calc-.*\.js$/.test(n))) {
    const src = readFileSync(resolve(ROOT, f), "utf8");
    for (const m of src.matchAll(/function (\w+)\(spec[^)]*\)\s*\{/g)) {
      const b = m.index + m[0].length - 1;
      const body = src.slice(b, close(src, b));
      if (!body.includes("spec.compute(")) continue;
      if (/_steps\.update\(spec\.fields, params, \w+\)|stepsFor\(outputRegion, inputRegion, spec\.fields, \w+, params\)/.test(body)) fed++;
      else missing.push(`${f} ${m[1]}`);
    }
  }
  assert.ok(fed >= 90, `only ${fed} factories feed the panel`);
  assert.deepEqual(missing, [], "a declarative factory calls spec.compute but does not feed the steps panel");
});

test("stepRows: a blank box the calculator still computes with says so", () => {
  // The declarative factories read an empty, non-required number box as
  // `undefined`, so the compute applies its own signature default and this
  // panel used to skip the row -- leaving the number on no surface at all.
  const fields = [{ key: "area_ft2", label: "Area (ft²)" }, { key: "corner_height_ft", label: "Corner height (ft)", whenBlank: 8 }];
  const rows = stepRows(fields, { area_ft2: 100 }, { total_lf: 800 }, (k) => k);
  const h = rows.find((r) => r.label === "Corner height (ft)");
  assert.ok(h, JSON.stringify(rows));
  assert.equal(h.value, "8 (default, box left blank)");
  // A value the reader DID type is printed plainly, with no note.
  const typed = stepRows(fields, { area_ft2: 100, corner_height_ft: 9 }, { total_lf: 900 }, (k) => k);
  assert.equal(typed.find((r) => r.label === "Corner height (ft)").value, "9");
  // A field with no whenBlank is still skipped when blank, as before.
  assert.equal(stepRows([{ key: "x", label: "X" }], {}, { y: 1 }, (k) => k).filter((r) => r.section === "in").length, 0);
});

test("every whenBlank a renderer declares is published on its schema and nowhere else", async () => {
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const { describe } = await import("../../mcp/catalog.mjs");
  let tiles = 0, fields = 0;
  for (const [id, reg] of Object.entries(RENDERER_MAP)) {
    if (!reg || !reg.module || !reg.exportName) continue;
    let mod;
    try { mod = await import("../fixtures/" + reg.module.replace(/^\.\.\/\.\.\//, "../../")); } catch { continue; }
    const fn = (mod[reg.exportName] || {})[id];
    const blanks = fn && fn.schema && fn.schema.blankDefaults;
    if (!blanks || !Object.keys(blanks).length) continue;
    tiles += 1;
    const d = await describe({ id });
    for (const [key, v] of Object.entries(blanks)) {
      fields += 1;
      assert.equal(typeof v, "number", id + "." + key);
      assert.ok(Number.isFinite(v) && v !== 0, id + "." + key + " = " + v);
      // The MCP input contract is untouched: the door must keep refusing a
      // default the page's own box does not show.
      const inp = (d.inputs || []).find((i) => (i.key ?? i.name) === key);
      assert.ok(inp, id + "." + key + " is not an advertised input");
      assert.equal(inp.default, null, id + "." + key + " leaked whenBlank into describe()'s default");
    }
  }
  assert.ok(tiles > 350, "tiles carrying a blank default: " + tiles);
  assert.ok(fields > 750, "fields carrying a blank default: " + fields);
});

test("a whenBlank is only ever claimed where the page really sends undefined", async () => {
  // The claim is about the PAGE, so it is checked against the page: the
  // fake-DOM sweep records every argument an untouched tile sends as
  // `undefined`, which is the only shape a destructuring default can fill. A
  // whenBlank on a field the renderer fills (a prefilled box) or passes as
  // null (a `required` one) would print a number the calculator never used --
  // two such claims existed when this landed (2026-11-24).
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const { resolve, dirname } = await import("node:path");
  const here = dirname(fileURLToPath(import.meta.url));
  const sweepPath = resolve(here, "..", "fixtures", "render-blank-arg-sweep.js");
  const sweep = JSON.parse(execFileSync(process.execPath, [sweepPath],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }));
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  const bad = [];
  for (const [id, reg] of Object.entries(RENDERER_MAP)) {
    if (!reg || !reg.module || !reg.exportName) continue;
    let mod;
    try { mod = await import("../fixtures/" + reg.module.replace(/^\.\.\/\.\.\//, "../../")); } catch { continue; }
    const fn = (mod[reg.exportName] || {})[id];
    const blanks = (fn && fn.schema && fn.schema.blankDefaults) || {};
    if (!Object.keys(blanks).length) continue;
    const sends = new Set(sweep.undefinedArgs[id] || []);
    for (const key of Object.keys(blanks)) if (!sends.has(key)) bad.push(id + "." + key);
  }
  assert.deepEqual(bad, [], "whenBlank claimed where the page does not send undefined: " + bad.join(", "));
});

// The test above stubs the region, with a `querySelector` that parses `for="…"`
// out of the selector itself. That is a fair unit test of `domFields` and it is
// also why a real gap went unseen: under test/fixtures/fake-dom.js, the harness
// every render sweep drives, `label[for="…"]` matched NOTHING. Labels are built
// with `lab.htmlFor = id` (ui-fields.js), a browser reflects that property to
// the `for` attribute, and the fake DOM did not -- so `getAttribute("for")` was
// null, `domFields` returned no fields at all, and any sweep exercising the
// steps panel's page path saw an empty panel and could only report a clean
// zero. (The same class as the `value` attribute this harness failed to reflect
// until 2026-11-24, which had skewed every render sweep before it.)
//
// So this one drives the REAL harness and a REAL renderer, which is the only
// arrangement that would have caught it.
test("the steps panel reads a hand-written renderer through the real fake DOM", async () => {
  const { installDocument, installTimers, flushTimers } = await import("../fixtures/fake-dom.js");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");
  installTimers();
  const doc = installDocument();
  const reg = RENDERER_MAP["ohms-law"];
  const mod = await import(new URL(reg.module, new URL("./", import.meta.url)).href);
  const render = mod[reg.exportName]["ohms-law"];
  assert.equal(typeof render, "function");

  const view = doc.createElement("section");
  const inputs = doc.createElement("div"), outputs = doc.createElement("div"), cite = doc.createElement("p");
  view.append(inputs, outputs, cite);
  doc.body.appendChild(view);
  await render(inputs, outputs, cite);
  flushTimers();

  const boxes = inputs.querySelectorAll("input").filter((el) => el.type === "number");
  assert.ok(boxes.length >= 2, "the renderer built its number boxes");
  // The reflection itself: a browser answers this, and so must the harness.
  assert.ok(inputs.querySelector(`label[for="${boxes[0].id}"]`), "a label is reachable by its control's id");

  boxes[0].value = "12";
  boxes[1].value = "2";
  const { fields, params } = domFields(inputs);
  assert.ok(fields.length >= 2, `domFields found no fields: ${JSON.stringify(fields)}`);
  assert.ok(fields.every((f) => f.label && f.label.trim()), "every field carries the caption the reader sees");
  assert.deepEqual(fields.map((f) => params[f.key]).slice(0, 2), [12, 2], "and the values the boxes hold");
});

// The door's steps, swept over the catalog.
//
// `run_calculator` builds its steps from the page's own `stepRows`, so the row
// LOGIC cannot drift between the two surfaces. The FIELD LIST could, and did:
// `stepsFor` used the raw renderer schema while `describe` completes a partial
// one from the compute's parameters and the caption each tile prints beside the
// field. 33 rows on 27 tiles were missing, and they were the rows that matter --
// the cut list, the motor schedule, the traverse courses, concrete's own
// length, width and thickness. An agent asked to defend an answer could not see
// the values it had supplied.
//
// Fixing that exposed the other half: a list value is an array, and `String(v)`
// turns rows of objects into "[object Object],[object Object]". The door was
// already printing exactly that for area-by-coordinates and
// category-weighted-grade before any of these rows were added.
test("every door steps row is readable, and names every input the door can label", async () => {
  const { describe, run } = await import("../../mcp/catalog.mjs");
  const { RENDERER_MAP } = await import("../fixtures/renderer-map.js");

  const unreadable = [];
  const omitted = [];
  let tiles = 0, rows = 0;
  for (const id of Object.keys(RENDERER_MAP)) {
    let d;
    try { d = await describe({ id }); } catch { continue; }
    if (!d.runnable || !d.example) continue;
    const example = d.example.inputs || {};
    let out;
    try { out = await run({ id, inputs: { ...example } }); } catch { continue; }
    if (!out.steps) continue;
    tiles += 1;

    for (const step of out.steps) {
      rows += 1;
      const v = String(step.value);
      // A row a reader cannot check is worse than no row: the panel exists to
      // let a result be defended.
      if (/\[object Object\]|NaN|undefined/.test(v) || v.trim() === "") {
        unreadable.push(`${id} "${step.label}" = ${JSON.stringify(step.value)}`);
      }
      if (!String(step.label || "").trim()) unreadable.push(`${id}: a row with no label`);
    }

    // Completeness: a field the door can both label and sees a value for has
    // to appear. Anything else means the steps are quieter than describe().
    const shown = new Set(out.steps.filter((s) => s.section === "in").map((s) => String(s.label).trim()));
    for (const f of d.inputs || []) {
      if (!f.key || typeof f.label !== "string" || !f.label.trim()) continue;
      const v = example[f.key];
      if (v === undefined || v === null || v === "") continue;
      if (typeof v === "object" && !Array.isArray(v) === false && Array.isArray(v) && !v.length) continue;
      if (!shown.has(f.label.trim())) omitted.push(`${id}::${f.key} ("${f.label}")`);
    }
  }

  assert.ok(tiles > 2200 && rows > 10000, `the catalog's steps are swept (${tiles} tiles, ${rows} rows)`);
  assert.deepEqual(unreadable.slice(0, 10), [], `${unreadable.length} steps row(s) a reader cannot check`);
  assert.deepEqual(omitted.slice(0, 10), [], `${omitted.length} input(s) the door can label but leaves out of its steps`);
});

// How a step row PRINTS a value, pinned against the page's own wording.
//
// Three differences between the door's rows and the page's turned out to be the
// door's to fix, all found by comparing the two surfaces tile by tile:
test("a step row prints a value the way the page does", async () => {
  const { describe, run } = await import("../../mcp/catalog.mjs");
  const rowsFor = async (id) => {
    const d = await describe({ id });
    const out = await run({ id, inputs: { ...d.example.inputs } });
    return new Map(out.steps.filter((s) => s.section === "in").map((s) => [s.label, s.value]));
  };

  // 1. A checkbox reads "yes"/"no" on the page (domFields renders
  //    `el.checked ? "yes" : "no"`); the door printed the boolean itself as
  //    "true". Same control, same answer, two words for it.
  const breaker = await rowsFor("breaker-sizing");
  assert.equal(breaker.get("Continuous load (3 hours or more)"), "yes");

  // 2. A row's cells are joined by commas, so a cell must not CONTAIN one.
  //    stepNum groups thousands, which turned five cells into seven:
  //    "2025-03-01,42,Client visit,12,300,12,342".
  const mileage = await rowsFor("mileage-rollup");
  assert.equal(
    mileage.get("Trips (date,miles,purpose[,start odometer,end odometer]; one per line)"),
    "2025-03-01,42,Client visit,12300,12342; 2025-03-04,18,Supply run,12342,12361",
  );

  // 3. A list of rows reads the way that tile's own caption asks for it.
  const area = await rowsFor("area-by-coordinates");
  assert.equal(area.get("Boundary corners, one per line as N,E (>= 3)"), "0,0; 0,100; 100,100; 100,0");
});

// The page's own "Show the steps" path, end to end -- which this harness could
// not reach until 2026-11-26.
//
// Every test above exercises `stepRows` or `drawSteps` directly. The real page
// goes through ui-fields.js `makeStepsPanel`, whose draw begins
// `if (!box.open || !last) return;` -- and `<details>.open` was undefined in
// the fake DOM, so it read as falsy and the panel NEVER drew, however many
// tiles a sweep rendered. (ea7cc46c closed the half where `label[for]` matched
// nothing; this is the half that stopped the panel drawing at all.) So pillar
// 3's own entry point was the one part of it with no coverage.
test("the page's steps panel draws when a reader opens it", async () => {
  const { installDocument, installTimers, flushTimers } = await import("../fixtures/fake-dom.js");
  installTimers();
  const doc = installDocument();
  const { makeStepsPanel } = await import("../../ui-fields.js");

  const parent = doc.createElement("div");
  const region = doc.createElement("div");
  doc.body.append(parent, region);

  const panel = makeStepsPanel(parent, region);
  const box = parent.querySelector("details");
  assert.ok(box, "the panel is a <details> the reader can open");
  assert.equal(box.open, false, "and it starts closed, as the page builds it");
  assert.equal(box.hidden, true, "and hidden until there is something to show");

  const fields = [{ key: "length_ft", label: "Length (ft)" }, { key: "width_ft", label: "Width (ft)" }];
  panel.update(fields, { length_ft: 10, width_ft: 12 }, { length_ft: 10, width_ft: 12, area_ft2: 120 });
  assert.equal(box.hidden, false, "a result un-hides it");

  const body = box.querySelector(".steps-body");
  assert.equal(body.textContent, "", "still blank while it is closed -- the draw is deferred to the toggle");

  // What a reader does. `draw` is async (it imports steps-panel.js and
  // key-labels.js on first open), so let those settle.
  box.open = true;
  box.dispatchEvent(new globalThis.Event("toggle", { bubbles: true }));
  for (let i = 0; i < 20; i++) { flushTimers(); await Promise.resolve(); }

  const text = body.textContent;
  assert.match(text, /Inputs used/, "the panel drew its input section");
  assert.match(text, /Length \(ft\)/, "with the field's own label");
  assert.match(text, /Worked values/, "and the worked values");
  assert.match(text, /120/, "including the number the compute returned");
});

// A value under 0.001 printed "0" at four decimals: a p-value of 0.0000149, a
// steel expansion coefficient of 6.5e-6 /F, a 1e-5 plate dilution (40 rows
// across the catalog, 2026-12-12). It keeps three significant figures; float
// noise from a sum that closes is still 0.
test("stepNum keeps a small value instead of printing 0", async () => {
  const { stepNum } = await import("../../steps-panel.js");
  assert.equal(stepNum(0.00001), "0.00001");
  assert.equal(stepNum(0.000014930551), "0.0000149");
  assert.equal(stepNum(6.5e-6), "0.0000065");
  assert.equal(stepNum(-0.0000063), "-0.0000063");
  assert.equal(stepNum(-2.6669e-14), "0");
  assert.equal(stepNum(0.0012), "0.0012");
  assert.equal(stepNum(12.5), "12.5");
});
