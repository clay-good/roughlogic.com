// spec-v1344: the MCP catalog layer's answer_query.
//
// The website went from 49 prefilled tiles to 1,331 with the field index;
// agents were still on the old three-round-trip path. These pin the one-call
// behaviour and, more importantly, the refusals.

import { test } from "node:test";
import assert from "node:assert/strict";
// --- spec-v1344: answer_query ------------------------------------------------
//
// One call instead of three. The property that matters is the same one that
// governs the browser path: it must not answer wrongly, and it must not point
// confidently at a calculator nobody asked about.

test("spec-v1344: a full question is answered in one call, marked via registry", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const out = await answerQuery({ query: "voltage drop 120v 150 ft 12 awg copper 20a single phase" });
  assert.equal(out.status, "OK");
  assert.equal(out.id, "voltage-drop");
  assert.equal(out.via, "registry");
  // The same number the website computes for the same sentence.
  assert.ok(Math.abs(out.result.drop_V - 11.853) < 0.01, `drop_V ${out.result.drop_V}`);
  assert.equal(out.inputs.awg, "12");
});

test("spec-v1344: values are coerced the way the browser coerces them", async () => {
  // queryFill returns strings because it also feeds the DOM and the URL hash.
  // ohms-law counts how many of V/I/R/P it was handed and a stringified "120"
  // failed that check, so a question that plainly supplied two values came
  // back "Provide any two of V, I, R, P."
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const out = await answerQuery({ query: "ohms law 120 volts 10 amps" });
  assert.equal(out.status, "OK");
  assert.ok(!out.result.error, `unexpected error: ${out.result.error}`);
  // And it DERIVES the rest: an unfilled numeric field is passed as an
  // explicit null, which is how this catalog spells "absent".
  assert.ok(Math.abs(out.result.R - 12) < 1e-9, `R ${out.result.R}`);
  assert.ok(Math.abs(out.result.P - 1200) < 1e-9, `P ${out.result.P}`);
});

test("spec-v1344: a partial question returns what it worked out, not a refusal", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // Asphalt tonnage used to be the example here, missing its density; since
  // 2026-11-23 an unfilled box with a declared default takes it, as the page
  // does (145 pcf), so a question missing a box with NO default stands in.
  const out = await answerQuery({ query: "voltage drop 120v 150 ft 20a" });
  assert.equal(out.status, "MISSING_INPUTS");
  assert.equal(out.id, "voltage-drop");
  // What it recovered, so the caller does not re-type it...
  assert.equal(out.inputs.length_ft, "150");
  assert.equal(out.inputs.current_A, "20");
  // ...and what it still needs, by human label.
  assert.ok(out.missing.some((m) => m.key === "awg"), JSON.stringify(out.missing));
});

test("spec-v1344: naming a calculator without values is NO_VALUES, not a guess", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const out = await answerQuery({ query: "voltage drop" });
  assert.equal(out.status, "NO_VALUES");
  assert.equal(out.id, "voltage-drop");
});

test("spec-v1344: nonsense is NO_MATCH, never a confident pointer", async () => {
  // The ranker returns its best guess however weak. A tile is only named when
  // the query yielded values for it or contains a DISTINCTIVE word from its
  // name -- four characters or more, and not the connective vocabulary half
  // the catalog shares.
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  for (const q of ["what is the meaning of life", "hello there", "asdfghjkl"]) {
    const out = await answerQuery({ query: q });
    assert.equal(out.status, "NO_MATCH", `${q} -> ${out.status} ${out.id || ""}`);
    assert.equal(out.id, undefined, `${q} named ${out.id}`);
  }
});

test("spec-v1344: the same question twice gives the same answer", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const q = "voltage drop 240v 200 ft 10 awg aluminum 30a";
  const a = await answerQuery({ query: q });
  const b = await answerQuery({ query: q });
  assert.deepEqual(a.result, b.result);
});

test("spec-v1344: one incidental word is not a reader naming a calculator", async () => {
  // The nonsense guard used to depend on which of many equally-scoring tiles
  // happened to sort first: "what is the meaning of life" shares exactly one
  // word with HEPA Filter Life, and a single shared word was enough to call
  // the question corroborated. Whether that tile reached rank 0 was down to
  // alphabetical order, so the guard held by luck rather than by rule.
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // Each of these shares exactly ONE distinctive word with a multi-word tile
  // name and nothing else. ("the filter of my life" is deliberately NOT here:
  // it shares two of HEPA Filter Life's three, which is a reader naming it.)
  for (const q of ["what is the meaning of life", "a life well lived", "what a lovely filter"]) {
    const out = await answerQuery({ query: q });
    assert.equal(out.status, "NO_MATCH", `${q} -> ${out.status} ${out.id || ""}`);
  }
  // And the rule still lets a real naming through: "drop" is noise, so
  // Voltage Drop is named by "voltage" alone.
  const vd = await answerQuery({ query: "voltage drop" });
  assert.equal(vd.id, "voltage-drop");
});

test("a curated alias promotes its tile over an uncorroborated top hit", async () => {
  // Corroboration is asked of ONE tile, so which one decides the answer.
  // Asking only rank 0 meant a phrase a human had mapped came back NO_MATCH
  // with the right calculator sitting at rank 1. Both cases in the corpus are
  // code sections, where every token is digit-led and therefore a VALUE to the
  // ranker, carrying no coverage, so the candidates tie on everything else.
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  for (const [q, want] of [["240.21", "feeder-tap-rule"], ["62.2", "ashrae-622-ventilation"]]) {
    const out = await answerQuery({ query: q });
    assert.notEqual(out.status, "NO_MATCH", `${q} should reach a calculator`);
    assert.equal(out.id, want);
  }
});

test("both doors agree on a code-section query", async () => {
  // rankTools returns NOTHING for a query of only digit-led tokens -- they are
  // values, they carry no coverage, so every candidate is filtered out. Every
  // code section therefore lands in search()'s fallback, and ordered by
  // substring alone the agent got transformer-conductor-protection for 240.21
  // and blower-door-ach50 for 62.2, while a reader typing the same into the
  // site got the tiles a human had mapped them to. search-discovery.js is
  // shared "so agent and browser recall cannot drift"; this is where it did.
  const { search } = await import("../../mcp/catalog.mjs");
  const { resolveQuery } = await import("../../search-discovery.js");
  const { TOOLS } = await import("../../tools-data.js");
  const { readFile } = await import("node:fs/promises");
  const { resolve, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const { aliases } = JSON.parse(await readFile(resolve(root, "data", "search", "aliases.json"), "utf8"));
  const ids = TOOLS.map((t) => t.id);
  const numeric = aliases.filter((r) => r && typeof r.term === "string" && /^\s*\d[\d.\-/]*\s*$/.test(r.term));
  assert.ok(numeric.length >= 20, `expected the corpus to carry code sections, found ${numeric.length}`);
  for (const row of numeric) {
    const out = await search({ query: row.term, limit: 3 });
    const first = (out.results || [])[0];
    const browser = resolveQuery(row.term, aliases, ids);
    assert.equal(first && first.id, row.target, `agent door: "${row.term}"`);
    assert.equal(browser && browser.match, row.target, `browser: "${row.term}"`);
  }
});

test("trade shorthand reaches the same tile on both doors", async () => {
  // "12/2" appears in no tile's id, name or description, so the substring
  // fallback returned NOTHING for the commonest romex spec there is, while the
  // site answered Wire Ampacity off the alias "12/2 wire max amps". The agent
  // fallback now asks the aliases the same two ways the browser does: exactly,
  // then by prefix.
  const { search } = await import("../../mcp/catalog.mjs");
  const { matchAliasPrefix } = await import("../../search-discovery.js");
  const { readFile } = await import("node:fs/promises");
  const { resolve, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const { aliases } = JSON.parse(await readFile(resolve(root, "data", "search", "aliases.json"), "utf8"));

  for (const q of ["12/2", "200a"]) {
    const out = await search({ query: q, limit: 3 });
    const first = (out.results || [])[0];
    const browser = matchAliasPrefix(q, aliases, 3)[0];
    assert.ok(browser, `"${q}" should still have an alias-prefix match to compare against`);
    assert.equal(first && first.id, browser.target, `"${q}" must agree with the browser`);
  }
  // Where the browser has nothing either, an empty list is the honest answer
  // and must not become a guess.
  for (const q of ["240v", "14-2"]) {
    assert.equal(matchAliasPrefix(q, aliases, 3).length, 0);
    const out = await search({ query: q, limit: 3 });
    assert.equal((out.results || []).length, 0, `"${q}" should stay empty, not guess`);
  }
});

// 20 tiles take no inputs at all -- OSHA Top-10, the knot and hand-signal
// references, the GFCI/AFCI table. Their content is the answer, so a question
// that names one carried nothing to extract and used to come back NO_VALUES
// with "call describe_calculator for its inputs", pointing at an empty list.
//
// It was 21 until 2026-09-09, and the 21st was not a reference tile at all:
// `magnetic-declination` looked input-free only because its compute-map entry
// is a zero-argument wiring stub, so the door advertised none of the four
// values its own page asks for and answered "declination at 25.76, -80.19"
// with the string "WMM-2025". The door now reads the bundled coefficients and
// runs the real model, so the tile advertises its inputs and leaves this set --
// which is now exactly the 20 pages build-shells treats as reference pages.
test("a tile with no inputs answers from its content, not NO_VALUES", async () => {
  const { answerQuery, describe } = await import("../../mcp/catalog.mjs");
  const out = await answerQuery({ query: "OSHA Top-10 Citations" });
  assert.equal(out.status, "OK");
  assert.equal(out.id, "osha-top10");
  assert.equal(out.via, "reference");
  assert.ok(Array.isArray(out.result.items) && out.result.items.length, JSON.stringify(out.result).slice(0, 200));
  // The premise: this tile really does advertise nothing to fill.
  assert.equal((await describe({ id: "osha-top10" })).inputs.length, 0);
});

test("every input-free tile answers when its own name is the question", async () => {
  const { answerQuery, describe } = await import("../../mcp/catalog.mjs");
  const { TOOLS } = await import("../../tools-data.js");
  const free = [];
  for (const t of TOOLS) {
    if (!(await describe({ id: t.id })).inputs.length) free.push(t);
  }
  assert.equal(free.length, 20, `input-free population moved: ${free.map((t) => t.id)}`);

  // Three living docs state this number in prose, and it is the kind of number
  // that moves under a change nobody connects to a doc. It did: AGENTS.md --
  // the file agents are pointed at -- still said 21 after fe03d908 moved it to
  // 20, and nothing looked. Anchored here, where the live count is already in
  // hand, rather than in a gate that would have to recompute it.
  const { readFile: readDoc } = await import("node:fs/promises");
  const stale = [];
  for (const rel of ["../../AGENTS.md", "../../mcp/README.md", "../../docs/architecture.md"]) {
    const text = await readDoc(new URL(rel, import.meta.url), "utf8");
    for (const m of text.matchAll(/(\d+) tiles that take no inputs/g)) {
      if (Number(m[1]) !== free.length) stale.push(`${rel}: "${m[0]}" but the live count is ${free.length}`);
    }
  }
  assert.deepEqual(stale, []);
  const unanswered = [];
  for (const t of free) {
    // water-classes loses its own name to class-of-loss-screen, a tile that
    // does take inputs; NO_VALUES is the right answer for that query, so ask
    // for it by id, which is what an agent that read the catalog would send.
    const q = t.id === "water-classes" ? t.id : t.name;
    const out = await answerQuery({ query: q });
    if (out.status !== "OK" || out.id !== t.id) unanswered.push(`${t.id}: ${out.status} -> ${out.id}`);
  }
  assert.deepEqual(unanswered, []);
});

// mcp/README.md states that the door's input-free set is "exactly the 20 pages
// the site prerenders as reference cards, and it is arrived at independently on
// each side". Two counts that agree are not two sets that agree, and the pair
// was 21 against 20 until 2026-09-09 -- so compare the members, not the totals.
// The door reads the compute's parameters; the builder reads the worked
// example's inputs. Neither knows about the other.
test("the door's input-free tiles are exactly the site's reference pages", async () => {
  const { describe } = await import("../../mcp/catalog.mjs");
  const { TOOLS } = await import("../../tools-data.js");
  const { loadWorkedExamples } = await import("../../scripts/build-shells.mjs");
  const examples = await loadWorkedExamples();
  const doorFree = [];
  for (const t of TOOLS) {
    if (!(await describe({ id: t.id })).inputs.length) doorFree.push(t.id);
  }
  const shellRefs = TOOLS
    .filter((t) => !examples.get(t.id) || !Object.keys(examples.get(t.id).inputs || {}).length)
    .map((t) => t.id);
  assert.deepEqual([...doorFree].sort(), [...shellRefs].sort());
});

// The substance of that fix: the two doors must not merely both answer, they
// must answer the SAME. The page's example is computed at build time from the
// bundled WMM coefficients (scripts/build-shells.mjs); the door computes from
// the same shard through mcp/catalog.mjs. Nothing here is hard-coded -- when
// the model is refreshed on the 2030 rollover, both sides move together, and a
// change that moves only one of them fails.
test("the MCP door and the tile page agree on the declination", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const { loadWorkedExamples } = await import("../../scripts/build-shells.mjs");
  const page = (await loadWorkedExamples()).get("magnetic-declination");
  assert.ok(page && Object.keys(page.inputs || {}).length, "the page's example lost its inputs");

  // The door fills the same example from the same published object, so it can
  // be handed straight over: if the two ever diverge this line is what says so.
  const { describe } = await import("../../mcp/catalog.mjs");
  const doorExample = (await describe({ id: "magnetic-declination" })).example.inputs;
  assert.deepEqual(doorExample, page.inputs);

  const door = await run({ id: "magnetic-declination", inputs: { ...doorExample } });
  assert.deepEqual(door.warnings, [], "the page's own inputs must run warning-free");
  // The page rounds for display; compare at the page's own precision.
  const at = (key, digits) => Number(door.result[key].toFixed(digits));
  assert.equal(at("declination_deg", 2), page.outputs.declination_deg.value);
  assert.equal(at("inclination_deg", 2), page.outputs.inclination_deg.value);
  assert.equal(Math.round(door.result.total_intensity_nT), page.outputs.total_intensity_nT.value);
  assert.equal(at("annual_change_deg_yr", 3), page.outputs.annual_change_deg_yr.value);
});

// The other direction, which nothing checked: a tile that DOES take inputs must
// never fall into the reference path. The branch used to test `!rows.length` --
// the tile's field-INDEX rows -- and that is a different set from "has no
// inputs": a tile with no renderer shard, or one whose inputs are list-valued,
// projects no rows while having plenty of inputs. Measured 2026-09-02 the proxy
// fired for 42 tiles when 20 qualify, and the 22 extra had their OWN DEFAULTS
// run and returned as status "OK". "Rent vs Buy NPV Comparison" answered a
// question carrying no numbers with a $400,000 purchase price, $80,000 down and
// 6.5% -- none of it supplied, none of it distinguishable by the agent from an
// answer. NO_VALUES is the true reply, and a wrong answer is worse than none.
// The catalog-wide form of the test below, which pins a hand-listed 21 tiles
// and only flags the REFERENCE path. That list cannot grow on its own, and the
// reference path is not the only way to answer a question that carried nothing:
// a tile can answer `status: OK, via: "registry"` on a value the extractor
// scraped out of the query text when the query text was only the tile's name.
//
// `awg-wire-geometry` did exactly that. Its name ends "(Diameter, Circular
// Mils, mm^2)", the extractor read the exponent as a quantity, and the tile
// answered with the geometry of AWG 2 -- to a question that named no gauge, and
// the question an agent sends when it has just read the catalog.
//
// The invariant: a tile that takes inputs must not answer OK when the question
// is nothing but its own name. 2,062 tiles, roughly a minute.
// The alias corpus is the catalog's own statement of how people ask for these
// calculators, and `answer_query`'s rule for it has always been "a human wrote
// that phrase against that tile; nothing here outranks it". The rule was
// implemented as a search over the ranked TOP 3, so it could only rescue a
// target the ranker had already put there. Six of the ~22,500 terms had their
// target ranked lower or absent -- "how much can i build on my lot" does not
// put floor-area-ratio in the top TEN -- and the door answered NO_MATCH: no
// calculator matched, about a phrase the catalog itself maps to one.
//
// An exact term is now resolved from the corpus. The full sweep is
// scripts/measure-alias-door.mjs, about six minutes; these are the six, plus a
// deterministic slice so the property is not only pinned where it broke.
//
// FULL SWEEP RE-RUN 2026-11-25, because the corpus has grown since those six
// were found and this test pins a SAMPLE of it: 23,637 unambiguous curated
// terms, 23,637 reached their tile, 0 did not, in 253s. The six still hold and
// the larger corpus has added no new one. A pinned sample says nothing about
// the terms added after it was written, so re-run the sweep after a batch of
// aliases rather than trusting these six to speak for them.
test("a curated alias reaches its own tile, even when the ranker buries it", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const REGRESSIONS = [
    ["sheave", "block-redirect-load"],
    ["what size wire", "min-conductor-for-vd"],
    ["what size weld", "steel-fillet-weld-size"],
    ["shaft size for torque", "shaft-diameter-for-torsion"],
    ["size a weir for flow", "weir-head-from-flow"],
    ["how much can i build on my lot", "floor-area-ratio"],
  ];
  const wrong = [];
  for (const [term, want] of REGRESSIONS) {
    const out = await answerQuery({ query: term });
    if (out.id !== want) wrong.push(`${term} -> ${out.id ?? out.status} (want ${want})`);
  }
  assert.deepEqual(wrong, []);
});

test("a deterministic slice of the alias corpus reaches its tiles", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const raw = JSON.parse(await readFile(new URL("../../data/search/aliases.json", import.meta.url), "utf8"));
  // Keyed as the door keys them. A term two tiles share states no preference,
  // so the ranker arbitrates it and it is not asserted here.
  const byTerm = new Map();
  for (const row of raw.aliases || []) {
    if (!row || typeof row.term !== "string" || typeof row.target !== "string") continue;
    const term = row.term.toLowerCase().trim();
    if (!term) continue;
    const set = byTerm.get(term);
    if (set) set.add(row.target); else byTerm.set(term, new Set([row.target]));
  }
  const unique = [...byTerm.entries()].filter(([, v]) => v.size === 1);
  const wrong = [];
  for (let i = 0; i < unique.length; i += 250) {
    const [term, set] = unique[i];
    const want = [...set][0];
    const out = await answerQuery({ query: term });
    if (out.id !== want) wrong.push(`${term} -> ${out.id ?? out.status} (want ${want})`);
  }
  assert.deepEqual(wrong, []);
});

// `run_calculator` keeps a range warning ADVISORY and answers anyway, which is
// right there: the caller chose the value. This door did the same, and nobody
// chose anything -- it pulled the number out of a sentence. A value outside a
// bound the tile itself declares is the field reporting that the guess was
// wrong, and answering on it produces a confident number nobody can tell is
// built on it.
//
// The curated phrase "generator voltage dip 30 percent limit" is the case:
// `dip_factor` runs 0 to 1, the extractor handed it the 30 out of "30 percent",
// and the tile answered OK on a 3000% dip. Swept over all 2,040 curated terms
// carrying a digit -- 100 answered OK -- it was the only one, so this refuses
// almost nothing.
test("the door does not answer on a value the tile's own bounds reject", async () => {
  const { answerQuery, run, describe } = await import("../../mcp/catalog.mjs");

  const dip = await answerQuery({ query: "generator voltage dip 30 percent limit" });
  assert.equal(dip.status, "MISSING_INPUTS");
  assert.equal(dip.id, "generator-motor-starting");
  assert.ok(dip.missing.some((m) => m.key === "dip_factor"), JSON.stringify(dip.missing));

  // A negative length is only reachable from prose since the extractor learned
  // to read a minus sign; it must not answer either.
  const vd = await answerQuery({ query: "voltage drop 120v -150 ft 12 awg copper 20a" });
  assert.equal(vd.status, "MISSING_INPUTS");
  assert.ok(/below the field minimum/.test(vd.message), vd.message);

  // The same question in bounds still answers, and states the right verdict.
  const good = await answerQuery({ query: "voltage drop 120v 150 ft 12 awg copper 20a" });
  assert.equal(good.status, "OK");
  assert.equal(good.result.flag, "exceeds limit (>5%)");

  // And a caller who means it is still served: `run_calculator` answers and
  // keeps the warning ADVISORY, exactly as its contract says. Demonstrated on
  // a tile whose compute does not itself refuse -- a negative discount rate is
  // out of the box's range but arithmetically meaningful, and the door hands
  // back the number with the bound reported beside it. (rent-vs-buy's negative
  // insurance premium served here until 2026-11-15, when its compute began to
  // refuse it.)
  const forced = await run({
    id: "upgrade-roi",
    inputs: { ...(await describe({ id: "upgrade-roi" })).example.inputs, discount_rate_percent: -2 },
  });
  assert.ok(forced.result && !forced.result.error, JSON.stringify(forced.result).slice(0, 120));
  assert.equal(forced.warnings.filter((w) => w.rule === "min").length, 1);

  // voltage-drop is NOT such a tile any more. A negative length is not a value
  // a caller can mean: the flag ladder compares a signed percent, so -9.88%
  // read as "within advisory (<=3%)". The compute refuses it outright now, and
  // that refusal is stronger than this door's advisory warning by design --
  // advisory is for a reading that is unusual, not for one that is impossible.
  const refused = await run({
    id: "voltage-drop",
    inputs: { phase: "single", material: "copper", awg: "10", length_ft: -150, current_A: 20, source_voltage_V: 240 },
  });
  assert.match(refused.result.error, /cannot be negative/);
});

// An id is not a phrasing, it is an ADDRESS: the one string the catalog
// guarantees is unique, and the one an agent holds after `search_calculators`.
// `describe_calculator` and `run_calculator` honour it exactly; `answer_query`
// resolved it by ranking like any other prose, and measured 2026-09-09, 21
// tiles named a DIFFERENT tile when handed their own id. `backflow-sizing` --
// a sizing screen -- came back `status: OK` carrying the `backflow` REFERENCE
// table, because "sizing" is a noise word and what was left matched the
// reference tile's name exactly.
//
// Two halves, and the first fix broke the second: after the tile resolved, the
// corroboration guard rejected it, because a hyphenated id carries no value,
// does not tokenise into the tile's name, and is nobody's curated phrase.
test("every tile answers to its own id, and none answers to another's", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const { TOOLS } = await import("../../tools-data.js");
  const wrong = [];
  for (const t of TOOLS) {
    const out = await answerQuery({ query: t.id });
    if (out.id !== t.id) wrong.push(`${t.id} -> ${out.id ?? out.status}`);
  }
  assert.deepEqual(wrong, []);
});

test("no tile answers a question that is only its own name", async () => {
  const { answerQuery, describe } = await import("../../mcp/catalog.mjs");
  const { TOOLS } = await import("../../tools-data.js");
  const answered = [];
  for (const t of TOOLS) {
    if (!(await describe({ id: t.id })).inputs.length) continue; // reference tiles may
    const out = await answerQuery({ query: t.name });
    if (out.status === "OK" && out.via !== "reference") {
      answered.push(`${t.id}: OK via ${out.via} with ${JSON.stringify(out.inputs)}`);
    }
  }
  assert.deepEqual(answered, []);
});

test("a tile that takes inputs never answers from its own defaults", async () => {
  const { answerQuery, describe } = await import("../../mcp/catalog.mjs");
  const { TOOLS } = await import("../../tools-data.js");
  const nameById = new Map(TOOLS.map((t) => [t.id, t.name]));
  // Every tile that took the reference path wrongly before the fix. Each has
  // inputs and each projects no field-index rows, which is exactly the gap
  // between the two conditions.
  const WITH_INPUTS_BUT_NO_ROWS = [
    "generator-sizing", "panel-rebalance", "static-pressure-hvac", "equivalent-length",
    "rebar-schedule", "geometry", "noise-dose", "bridge-formula", "hazmat-placard-threshold",
    "irrigation-uniformity", "dmx-planner", "lightning-countdown", "rental-worksheet",
    "loan-limits", "hud-fmr", "rent-vs-buy", "area-by-coordinates",
    "sailboat-performance-ratios", "occupant-load", "pv-performance-ratio", "bends-between-pulls",
  ];
  const guessed = [];
  for (const id of WITH_INPUTS_BUT_NO_ROWS) {
    assert.ok((await describe({ id })).inputs.length > 0, `${id} was expected to take inputs`);
    const out = await answerQuery({ query: nameById.get(id) });
    if (out.via === "reference") guessed.push(`${id}: answered from defaults ${JSON.stringify(out.inputs).slice(0, 80)}`);
  }
  assert.deepEqual(guessed, []);
});

// A curated alias may promote a tile past rank 1 -- that is how "240.21" reaches
// the feeder-tap-rule a human mapped it to. It may NOT do so when the query is
// another tile's own published name and that tile is sitting at rank 1: asking
// for "Water Loss Class and Category" returned the class-of-loss SCREEN,
// because "water loss class" is a curated alias for that one. Measured
// 2026-09-02, 79 tiles answered as a different calculator when asked for by
// their exact name while ranking first for it. An agent that reads the catalog
// and asks for a tile by the name the catalog gave it should get that tile.
test("a tile's own exact name outranks a partial curated alias", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const { TOOLS } = await import("../../tools-data.js");

  // The case that found it, both halves: the shorter phrase still goes where
  // the human sent it, and the full name goes to the tile that owns it.
  assert.equal((await answerQuery({ query: "water loss class" })).id, "class-of-loss-screen");
  assert.equal((await answerQuery({ query: "Water Loss Class and Category" })).id, "water-classes");

  // And nothing anywhere in the catalog answers to a different tile when asked
  // for by its own name -- all of them, not only the ones that rank first.
  // Two ranked SECOND behind a near neighbour ("Markup and Margin", since renamed, behind the
  // Markup vs. Margin Converter, "Two-Leg Bridle Leg Tension" behind the Sling
  // Angle Load Multiplier), and being someone's exact name is a stronger signal
  // than one rank of separation. 81 tiles failed this before 2026-09-02.
  //
  // One documented exception, and it is the rule working rather than an escape
  // hatch: "Fan Affinity Laws" is `affinity-laws`'s whole name AND an EXACT
  // curated term for `fan-affinity-laws` ("Fan Affinity Laws (Speed / Diameter
  // Change)"). A phrase a human wrote against a tile outranks a phrase that
  // merely happens to be another tile's name, so curation wins. Anything else
  // appearing here is a defect.
  const CURATED_OVER_NAME = new Map([["affinity-laws", "fan-affinity-laws"]]);
  const stolen = [];
  for (const t of TOOLS) {
    const out = await answerQuery({ query: t.name });
    if (!out.id || out.id === t.id) continue;
    if (CURATED_OVER_NAME.get(t.id) === out.id) continue;
    stolen.push(`${t.id} ("${t.name}") answered as ${out.id}`);
  }
  assert.deepEqual(stolen, []);

  // The seven curated terms that are also some other tile's whole name. The
  // first version of the exact-name rule sent every one of them to the name
  // instead of where the human sent it -- found by looking, not by reasoning.
  for (const [term, target] of [
    ["pump out", "septic-pumpout-interval"],
    ["fan affinity laws", "fan-affinity-laws"],
    ["how to figure total external static pressure", "static-pressure-hvac"],
    ["wire feed speed for a deposition rate", "wire-feed-speed-for-deposition"],
    ["two leg bridle tension per leg", "sling-angle"],
    ["tip size", "nozzle-flow-pressure"],
    ["markup vs margin", "markup-vs-margin"],
  ]) {
    assert.equal((await answerQuery({ query: term })).id, target, `curated term ${JSON.stringify(term)}`);
  }
});

test("the reference path does not loosen either corroboration guard", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // A tile that does take inputs still refuses to guess at them.
  assert.equal((await answerQuery({ query: "voltage drop" })).status, "NO_VALUES");
  // And nonsense still matches nothing, rather than falling into a reference.
  assert.equal((await answerQuery({ query: "asdfqwer zzz" })).status, "NO_MATCH");
});

// --- run_calculator: numbers sent as strings ---------------------------------
//
// JSON callers often send "12" for 12. The page always hands a compute
// numbers, so the door must too: before coerceNumericStrings, 289 tiles
// concatenated or text-compared a stringified worked example into a different
// answer, and 222 more refused it. A checkbox sent as "false" is a truthy
// string; 17 tiles read it as true. Every tile's first worked example, sent
// with each number and boolean as a string (inside lists too; 5 list tiles
// summed readings as text), must answer exactly as it does with typed values.

test("run_calculator: numeric and boolean strings answer the same as typed values, catalog-wide", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { rows } = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const first = new Map();
  for (const r of rows) if (!first.has(r.tile_id) && COMPUTE_MAP[r.tile_id]) first.set(r.tile_id, r.inputs);
  const stable = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
  // Every number and boolean as a string, inside lists and list rows too. A
  // top-level object is a data shard the page fetches (hud-fmr, loan-limits),
  // not something a caller types, so it is passed through.
  const scalar = (v) => (typeof v === "number" || typeof v === "boolean" ? String(v) : v);
  const row = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scalar(x)])) : scalar(v));
  const textify = (inputs) => Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, Array.isArray(v) ? v.map(row) : v && typeof v === "object" ? v : scalar(v)]));
  const differ = [];
  for (const [id, inputs] of first) {
    const asText = textify(inputs);
    let a, b;
    try { a = (await run({ id, inputs })).result; b = (await run({ id, inputs: asText })).result; } catch { continue; }
    if (stable(a) !== stable(b)) differ.push(id);
  }
  assert.deepEqual(differ, [], "stringified numbers changed the answer:\n  " + differ.join("\n  "));
});

// "false" was the only boolean word the door read. "no", "off" and "0" are just
// as truthy as strings: breaker-sizing answered continuous: "no" with the 125%
// continuous ampacity. Every boolean in every first worked example, sent as
// each common spelling, must answer as the typed boolean does.
test("run_calculator: yes/no/on/off/1/0 for a boolean answer as true/false do, catalog-wide", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { rows } = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const first = new Map();
  for (const r of rows) if (!first.has(r.tile_id) && COMPUTE_MAP[r.tile_id]) first.set(r.tile_id, r.inputs);
  const stable = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
  const differ = [];
  let probed = 0;
  for (const [id, inputs] of first) {
    for (const [key, v] of Object.entries(inputs)) {
      if (typeof v !== "boolean") continue;
      probed++;
      for (const [typed, words] of [[true, ["yes", "on", "1", "TRUE"]], [false, ["no", "off", "0", "False"]]]) {
        let a;
        try { a = stable((await run({ id, inputs: { ...inputs, [key]: typed } })).result); } catch { continue; }
        for (const w of words) {
          let b;
          try { b = stable((await run({ id, inputs: { ...inputs, [key]: w } })).result); } catch { continue; }
          if (a !== b) differ.push(`${id}::${key} "${w}"`);
        }
      }
    }
  }
  assert.ok(probed > 20, "expected boolean inputs to probe");
  assert.deepEqual(differ, [], "a boolean word was not read as its boolean:\n  " + differ.join("\n  "));
});

// A caller can leave any input out. A parameter with no default is then
// undefined: five computes threw (voltage-drop with no material) and about 80
// returned NaN, which JSON prints as null -- voltage-drop still said "within
// advisory" beside a null drop. With each input of each first worked example
// omitted in turn, the door must not throw and must never hand back NaN (an
// infinite value, which is sometimes a designed answer, must carry a warning),
// and an omitted input that has no default must be named.
test("run_calculator: an omitted input never throws or returns a non-finite number, catalog-wide", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { rows } = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const first = new Map();
  for (const r of rows) if (!first.has(r.tile_id) && COMPUTE_MAP[r.tile_id]) first.set(r.tile_id, r.inputs);
  const bad = [];
  let named = 0;
  for (const [id, inputs] of first) {
    for (const key of Object.keys(inputs)) {
      const rest = { ...inputs };
      delete rest[key];
      if (!Object.keys(rest).length) continue; // an empty call runs the worked example
      let r;
      try { r = await run({ id, inputs: rest }); } catch (e) { bad.push(`${id}::${key} threw ${String(e.message).slice(0, 40)}`); continue; }
      const res = r.result || {};
      for (const [k, v] of Object.entries(res)) {
        if (typeof v !== "number" || Number.isFinite(v)) continue;
        // NaN is refused outright; an infinite value must at least be flagged.
        if (Number.isNaN(v) || !(r.warnings || []).some((w) => w.rule === "unbounded" && w.key === k)) { bad.push(`${id}::${key} returned ${k}=${v}`); break; }
      }
      if ((r.warnings || []).some((w) => w.rule === "missing" && w.key === key)) named++;
    }
  }
  assert.deepEqual(bad, [], "an omitted input threw or returned a non-finite number:\n  " + bad.slice(0, 40).join("\n  "));
  assert.ok(named > 100, "expected omitted no-default inputs to be named in a warning, got " + named);
});

// The page strikes a value that misses a field's step; the door said nothing,
// so 7.5 bolts ran and the compute used the fraction or rounded it silently.
test("run_calculator: a fractional value in a whole-number field is flagged", async () => {
  const { run, describe } = await import("../../mcp/catalog.mjs");
  const ex = (await describe({ id: "flange-coupling-torque" })).example.inputs;
  const whole = await run({ id: "flange-coupling-torque", inputs: ex });
  assert.ok(!whole.warnings.some((w) => w.rule === "step"));
  const half = await run({ id: "flange-coupling-torque", inputs: { ...ex, bolt_count: ex.bolt_count + 0.5 } });
  assert.ok(half.warnings.some((w) => w.rule === "step" && w.key === "bolt_count"));
});

// No first worked example may trip the step rule on its own values.
test("run_calculator: no worked example misses its own field step", async () => {
  const { describe } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { rows } = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const first = new Map();
  for (const r of rows) if (!first.has(r.tile_id) && COMPUTE_MAP[r.tile_id]) first.set(r.tile_id, r.inputs);
  const bad = [];
  for (const [id, inputs] of first) {
    const d = await describe({ id });
    for (const f of (d && d.inputs) || []) {
      const a = f.attrs;
      if (f.kind !== "number" || !a || a.step == null || a.step === "" || a.step === "any") continue;
      const v = inputs[f.key];
      if (typeof v !== "number") continue;
      const base = a.min != null && a.min !== "" ? Number(a.min) : 0;
      const q = (v - base) / Number(a.step);
      if (Math.abs(q - Math.round(q)) > 1e-9) bad.push(`${id}::${f.key} = ${v} (step ${a.step}, min ${a.min ?? 0})`);
    }
  }
  assert.deepEqual(bad, []);
});

test("run_calculator: a designed infinite answer is kept and flagged, not refused", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const r = await run({ id: "exterior-opening-protection", inputs: { fsd_ft: 35, wall_area: 1000, protected: false, actual_opening: 900 } });
  assert.equal(r.result.no_limit, true);
  assert.equal(r.result.allowable_pct, Infinity);
  assert.ok(r.warnings.some((w) => w.rule === "unbounded" && w.key === "allowable_pct"));
});

test("run_calculator: voltage-drop with an input left out is an error that names it", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const full = { source_voltage_V: 120, length_ft: 150, awg: "12", current_A: 20, material: "copper", phase: "single" };
  const noLength = { ...full }; delete noLength.length_ft;
  const a = await run({ id: "voltage-drop", inputs: noLength });
  assert.match(a.result.error, /finite value/);
  assert.match(a.result.error, /length_ft/);
  assert.ok(a.warnings.some((w) => w.rule === "missing" && w.key === "length_ft"));
  const noMaterial = { ...full }; delete noMaterial.material;
  const b = await run({ id: "voltage-drop", inputs: noMaterial });
  // A left-out material is the Copper the page's select opens on (2026-12-13;
  // it refused before). Any other value still refuses.
  // A complete call is unchanged and carries no missing warning.
  const c = await run({ id: "voltage-drop", inputs: full });
  assert.equal(b.result.drop_V, c.result.drop_V);
  await assert.rejects(run({ id: "voltage-drop", inputs: { ...full, material: "gold" } }), /Allowed: "copper", "aluminum"/);
  assert.ok(Number.isFinite(c.result.drop_V));
  assert.ok(!c.warnings.some((w) => w.rule === "missing"));
});

// A typed select is checked against its options. A string input the schema
// does NOT type as a select (a compute-sourced tile, or a param the extractor
// could not map) reaches the compute as sent, and four computes fell back to a
// default without saying so: egress-capacity read path "stairs" as level (the
// smaller width factor), per-diem-interest read day_count "360" as a 365-day
// year, box-fill dropped the clamp and device allowances for an unknown AWG,
// and parallel-conductor-derate passed an unknown size through its 1/0 check.
// Every short untyped string in a first worked example must reject a value it
// does not know, or be listed here with the reason.
const OPEN_STRING_INPUTS = new Map([
  ["loan-limits::state", "an unknown place returns the national baseline, labelled as such"],
  ["loan-limits::county_name", "an unknown place returns the national baseline, labelled as such"],
  ["hud-fmr::state", "an unknown state returns kind: unknown"],
  ["hud-fmr::area_name", "the area is matched by FIPS; the name is a label"],
  ["primer-tm::sequence", "free text; non-ACGT characters are counted in dropped_chars"],
]);
test("run_calculator: an untyped string input rejects a value it does not know", async () => {
  const { run, describe } = await import("../../mcp/catalog.mjs");
  const { readFile } = await import("node:fs/promises");
  const { COMPUTE_MAP } = await import("../fixtures/compute-map.js");
  const { rows } = JSON.parse(await readFile(new URL("../fixtures/worked-examples.json", import.meta.url), "utf8"));
  const first = new Map();
  for (const r of rows) if (!first.has(r.tile_id) && COMPUTE_MAP[r.tile_id]) first.set(r.tile_id, r.inputs);
  const silent = [];
  let probed = 0;
  for (const [id, inputs] of first) {
    const d = await describe({ id });
    const fields = new Map(((d && d.inputs) || []).map((f) => [f.key ?? f.name, f]));
    for (const [key, v] of Object.entries(inputs)) {
      if (typeof v !== "string") continue;
      const f = fields.get(key);
      if (f && f.kind === "select" && Array.isArray(f.options) && f.options.length) continue;
      // Free text, lists and dates are not a closed set of choices.
      if (/[\n,;]|\d{4}-\d\d/.test(v) || v.length > 24) continue;
      probed++;
      let r;
      try { r = await run({ id, inputs: { ...inputs, [key]: "__bogus__" } }); } catch { continue; }
      const refused = r.error || (r.result && r.result.error) || (r.warnings || []).length > 0;
      if (!refused) silent.push(id + "::" + key);
    }
  }
  // The floor is a guard against the probe silently emptying, not a target.
  // It sat at 30 and the population has since FALLEN to exactly 30, because
  // the schema extractor learned to read selects whose options come from a
  // local const, a module-level table or a local factory wrapper: a field
  // that now advertises its options is skipped here, which is the point.
  // Lowered deliberately rather than left to fail as the extractor improves.
  assert.ok(probed >= 20, `expected untyped string inputs to probe, got ${probed}`);
  const unlisted = silent.filter((k) => !OPEN_STRING_INPUTS.has(k));
  assert.deepEqual(unlisted, [], "These string inputs answered an unknown value with no error; validate them in the compute or list them in OPEN_STRING_INPUTS:\n  " + unlisted.join("\n  "));
  const stale = [...OPEN_STRING_INPUTS.keys()].filter((k) => !silent.includes(k));
  assert.deepEqual(stale, [], "Listed as open but now refuses an unknown value; remove from OPEN_STRING_INPUTS:\n  " + stale.join("\n  "));
});

test("run_calculator: a select value that looks numeric stays a string", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const out = await run({ id: "voltage-drop", inputs: { voltage: "120", length_ft: "150", awg: "12", current_A: "20", material: "copper", phase: "single" } });
  assert.equal(out.inputs.awg, "12");
  assert.equal(out.inputs.length_ft, 150);
  assert.ok(Math.abs(out.result.drop_V - 11.853) < 0.01, `drop_V ${out.result.drop_V}`);
});

// 2026-11-23: an "Or ..." field is the other way in; the door tries the run.
test("answer_query: paint for a room answers from the room's size", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const out = await answerQuery({ query: "how much paint for a 12 by 14 room with 8 ft ceilings" });
  assert.equal(out.status, "OK");
  assert.equal(out.id, "paint-coverage");
  assert.equal(out.result.wall_area_ft2, 416);
  // A partial room is still a request for what is missing, not an answer.
  assert.equal((await answerQuery({ query: "paint coverage room length 12" })).status, "MISSING_INPUTS");
});

test("answer_query: pool gallons and duct size answer outright", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const pool = await answerQuery({ query: "how many gallons in my pool 16 by 32 4 ft shallow 8 ft deep" });
  assert.equal(pool.status, "OK");
  assert.ok(Math.abs(pool.result.gallons - 512 * 6 * 1728 / 231) < 1e-6);
  assert.equal((await answerQuery({ query: "gallons in a 20 by 40 pool 5 ft deep" })).id, "pool-volume");
  // A blank friction rate is the declared 0.08 design rate.
  const duct = await answerQuery({ query: "duct size for 400 cfm" });
  assert.equal(duct.status, "OK");
  assert.ok(duct.result.round_diameter_in > 9.5 && duct.result.round_diameter_in < 10.5);
});

test("answer_query: what an appliance costs to run (spec-v1997)", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const a = await answerQuery({ query: "electricity cost 1500 watts 8 hours a day 15 cents per kwh" });
  assert.equal(a.status, "OK");
  assert.equal(a.id, "appliance-energy-cost");
  assert.ok(Math.abs(a.result.cost_per_year - 657) < 1e-9);
  const b = await answerQuery({ query: "cost to run a 12 amp space heater 6 hours a day 14 cents per kwh" });
  assert.equal(b.status, "OK");
  assert.equal(b.result.watts, 1440);
  // The days a year it runs must not be dropped for the 365 default.
  const c = await answerQuery({ query: "how much does it cost to run a 200 watt fan 4 hours a day 120 days at 8.5 cents per kwh" });
  assert.equal(c.result.kwh_per_year, 96);
});

test("answer_query: drywall for a room answers from its size", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const a = await answerQuery({ query: "how many sheets of drywall for a 12 by 14 room 8 ft walls" });
  assert.equal(a.status, "OK");
  assert.equal(a.result.total_ft2, 584);
});

test("answer_query: joists for a deck and siding for a wall reach their calculators", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const j = await answerQuery({ query: "how many joists for a 16 ft deck 16 inches on center" });
  assert.equal(j.id, "joist-count");
  assert.deepEqual([Number(j.inputs.run_ft), Number(j.inputs.spacing_in)], [16, 16]);
  const s = await answerQuery({ query: "how many square feet of siding 40 ft wall 10 ft tall" });
  assert.equal(s.id, "siding-takeoff");
  assert.equal(Number(s.inputs.wall_area_sf), 400);
});

test("answer_query: fuel cost for a trip answers outright", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const a = await answerQuery({ query: "fuel cost for 300 miles at 25 mpg 3.50 per gallon" });
  assert.equal(a.status, "OK");
  assert.equal(a.id, "mileage-cost");
  assert.ok(Math.abs(a.result.fuel_cost - 42) < 1e-9);
});

test("answer_query: board feet for a stack of lumber; thinset routes", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const a = await answerQuery({ query: "board feet in 100 2x4 8 ft" });
  assert.equal(a.status, "OK");
  assert.ok(Math.abs(a.result.total_board_feet - 100 * 2 * 4 * 8 / 12) < 1e-9);
  assert.equal((await answerQuery({ query: "how many bags of thinset for 200 sq ft" })).id, "thinset-coverage");
});

test("answer_query: gas load in btu, natural gas, and service size by square feet", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  const g = await answerQuery({ query: "gas pipe size 100 ft 150000 btu natural gas" });
  assert.equal(g.id, "gas-pipe-sizing");
  assert.deepEqual([Number(g.inputs.btu_load), g.inputs.gas], [150000, "natural_gas"]);
  const s = await answerQuery({ query: "service size for 2500 sq ft house" });
  assert.equal(s.id, "service-load");
  // The door's unfilled counts are the NEC 220.52 minimums, not zero.
  assert.equal(s.result.total_demand_W, 6150);
});

test("answer_query: a default only the compute holds is not an answer", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // siding-takeoff's signature defaults the wall to 2,000 sq ft, but the page's
  // box is empty; the door must not answer from it.
  const out = await answerQuery({ query: "siding 3 in exposure" });
  assert.notEqual(out.status, "OK", JSON.stringify(out.result || {}).slice(0, 80));
});

test("answer_query: a curated phrase the question contains is resolved from the corpus", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // Each of these is a curated phrase plus the job's own numbers, and in each
  // the mapped tile ranked below the top 3, so containment over the ranked
  // results could not reach it (2026-11-23: all four came back NO_MATCH or
  // named a different calculator).
  assert.equal((await answerQuery({ query: "how many joists for a 16 ft wide floor at 16 in on center" })).id, "joist-count");
  assert.equal((await answerQuery({ query: "how many bricks for a 200 sq ft wall" })).id, "masonry-count");
  const slab = await answerQuery({ query: "concrete for a 10 by 12 slab 4 in thick" });
  assert.equal(slab.id, "concrete");
  assert.equal(slab.status, "OK");
  assert.equal(slab.result.cubic_feet, 40);
  const paint = await answerQuery({ query: "paint for 1200 sq ft of wall with 2 coats" });
  assert.equal(paint.id, "paint-coverage");
  assert.equal(paint.status, "OK");
  assert.ok(Math.abs(paint.result.total_paint_gallons - 1200 * 2 / 350) < 1e-9);
  const duct = await answerQuery({ query: "duct size for 800 cfm at 0.08 in per 100 ft" });
  assert.equal(duct.id, "duct-sizing");
  // The friction rate's label states a RATE ("in w.c. / 100 ft"), which is no
  // unit, so the 0.08 goes unread and the door says so rather than answering
  // from the default that happens to be the same number.
  assert.deepEqual(duct.unread, ["0.08 in", "100 ft"]);
});

test("answer_query: a value the question gave and nothing read is not answered around", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // Measured by phrasing every tile's worked example as a question: 106 OK
  // answers left a supplied number unread and 36 returned a number that
  // disagreed with the calculator's own worked example.
  // A date nothing can fill is an empty box too: this answered for TODAY,
  // 583 minutes of daylight instead of 901.
  const sun = await answerQuery({ query: "Solar Times latitude 40 deg, longitude -105 deg, date 2026-06-21, timezone offset -6 hr" });
  assert.equal(sun.status, "MISSING_INPUTS");
  assert.equal(sun.id, "solar-times");
  assert.deepEqual(sun.unread, ["2026"]);
  // Two cases this refused when it landed are now READ instead, which is the
  // better fix: four dryers count at the 5,000 W floor, and a compound sales
  // tax reads both of its rates.
  const dryer = await answerQuery({ query: "Household Clothes Dryer Demand Load (NEC 220.54) Number of dryers 4, Each dryer nameplate 4500 w, Service voltage 240 v" });
  assert.equal(dryer.status, "OK");
  assert.equal(dryer.result.demand_w, 20000);
  const tax = await answerQuery({ query: "Compound Sales Tax state rate 6.25, local rate 1.5, pre-tax amount 1000" });
  assert.equal(tax.status, "OK");
  assert.equal(tax.result.tax, 77.5);
  // With every box filled, a stray number is chatter and still answers.
  const vd = await answerQuery({ query: "voltage drop phase single, material copper, awg 10, length one-way 150 ft, current 20 a, source voltage 240 v" });
  assert.equal(vd.status, "OK");
  assert.equal(vd.id, "voltage-drop");
});

test("answer_query: a calculator that refuses says so, and names every empty box", async () => {
  const { answerQuery } = await import("../../mcp/catalog.mjs");
  // The room replaces the Area, so "needs Area" named the one field the
  // question deliberately left out; the wall height is what is missing.
  const out = await answerQuery({ query: "paint for a 12 by 14 room" });
  assert.equal(out.status, "MISSING_INPUTS");
  assert.equal(out.id, "paint-coverage");
  assert.match(out.error || "", /wall height/i);
  assert.ok(out.missing.some((m) => m.key === "wall_height_ft"), JSON.stringify(out.missing));
});
