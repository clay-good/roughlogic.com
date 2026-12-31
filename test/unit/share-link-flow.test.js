// A SHARED LINK, END TO END, THROUGH THE REAL URL.
//
// The view wires every tile the same way (app.js): render, applyHashState with
// the route's params, wireHashState to write the reader's inputs back into the
// hash. A shared link is that hash pasted somewhere else, parsed by
// parseHashRoute and applied to a fresh render.
//
// The pieces have tests: hash-state.test.js drives the two functions against a
// stub, routing.test.js parses hand-written hashes, and example-result-parity's
// sweep reopens every tile from a params object it collects itself. None runs
// the actual chain -- the hash wireHashState WRITES, URL-encoded, read back by
// parseHashRoute -- so an encoding that does not survive the trip (a length
// typed as 8'6", a value holding & or #, a newline) or a private control that
// slips into the URL would pass all three. The private-control half is the
// AGENTS.md rule ("private controls must never be serialized into URL state"),
// whose only end-to-end check is a Playwright test in the nightly lane.
//
// Order matters, and mountTile keeps app.js's: render, apply, wire, all in one
// task, and only then the microtask in which attachExampleButton primes its
// placeholders. The parity sweep awaits between render and apply, so priming
// ran on an empty form there and never on a linked one -- which is how a
// shared link to concrete, square-footage, metal-weight or tip-out reopened
// showing the EXAMPLE's numbers until 2026-12-14 (the priming filler rebuilt
// the linked boxes with its own values). The link tests below use values that
// differ from each tile's example for that reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { installDocument, installTimers, flushTimers } from "../fixtures/fake-dom.js";

installTimers();
const doc = installDocument();
globalThis.CSS ??= { escape: (s) => s };
// The browser's location/history pair: replaceState is what moves the hash.
globalThis.location = { hash: "" };
globalThis.history = { replaceState: (_s, _t, hash) => { globalThis.location.hash = hash; } };

const { applyHashState, wireHashState, HASH_SCHEMA_VERSION } = await import("../../hash-state.js");
const { parseHashRoute } = await import("../../routing.js");
const { TOOL_MODULES } = await import("../../tool-modules.js");
const TOOL_IDS = Object.keys(TOOL_MODULES);

function control(tag, id, props = {}) {
  const el = doc.createElement(tag);
  el.id = id;
  for (const [k, v] of Object.entries(props)) {
    if (k === "attrs") for (const [a, av] of Object.entries(v)) el.setAttribute(a, av);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else el[k] = v;
  }
  return el;
}

function selectOf(id, values) {
  const sel = control("select", id);
  for (const v of values) { const o = doc.createElement("option"); o.value = v; o.textContent = v; sel.appendChild(o); }
  return sel;
}

// Types into the region the way a reader does, then lets the debounce run.
function type(el, value) {
  if (el.type === "checkbox") el.checked = value; else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  flushTimers();
}

// Mounts a tile as app.js's view does and returns its regions.
async function mountTile(id, params = {}) {
  const meta = TOOL_MODULES[id];
  const mod = await import(new URL("../../" + meta.path.replace(/^\.\//, ""), import.meta.url).href);
  const render = mod[meta.exportName][id];
  doc.body.replaceChildren();
  const input = doc.createElement("div"), output = doc.createElement("div"), cite = doc.createElement("p");
  // The classes the view gives them: priming finds the answer region by its class.
  input.className = "input-region"; output.className = "output-region";
  doc.body.append(input, output, cite);
  location.hash = "";
  render(input, output, cite, params);
  applyHashState(input, params);
  wireHashState(input, id);
  await null; // the microtask attachExampleButton defers its priming to
  flushTimers();
  return { input, output };
}

const answer = (output) => output.textContent.replace(/\s+/g, " ").trim();
// A crew row left blank is not in the link (an empty box is never written), so
// the reopened split cannot list it; every filled row must match.
const filledSplit = (output) => answer(output).replace(/\(unnamed\): 0\.00 hrs -> \$0\.00/g, "");

// The link a reader copies, read back the way a fresh visit reads it.
function reopen(id) {
  const { route } = parseHashRoute(location.hash, TOOL_IDS);
  assert.equal(route.view, "tool", "the shared hash routes to a tool: " + location.hash);
  assert.equal(route.id, id);
  return route.params;
}

test("awkward values survive the trip through the written hash and back", () => {
  const values = {
    "len": "8'6\"",
    "frac": "3-1/2",
    "grouped": "5,280",
    "sym": "a&b=c#d?e+f %",
    "unicode": "72 °F, Ø 1/2",
    "lines": "row one\nrow two",
  };
  const region = doc.createElement("div");
  doc.body.replaceChildren(region);
  const els = {};
  for (const id of Object.keys(values)) region.appendChild(els[id] = control(id === "lines" ? "textarea" : "input", id, { type: id === "lines" ? "" : "text" }));
  region.appendChild(els.flag = control("input", "flag", { type: "checkbox" }));
  region.appendChild(els.mode = selectOf("mode", ["slab", "column"]));
  location.hash = "";
  wireHashState(region, "concrete");
  for (const [id, v] of Object.entries(values)) type(els[id], v);
  type(els.flag, true);
  type(els.mode, "slab");

  assert.ok(location.hash.startsWith("#concrete?v=" + HASH_SCHEMA_VERSION + "&"), "the schema version leads: " + location.hash);
  const params = reopen("concrete");
  assert.deepEqual(params, { v: String(HASH_SCHEMA_VERSION), ...values, flag: "1", mode: "slab" });

  // Applied to a fresh copy of the form, every control is back as typed.
  const fresh = doc.createElement("div");
  const back = {};
  for (const id of Object.keys(values)) fresh.appendChild(back[id] = control(id === "lines" ? "textarea" : "input", id, { type: id === "lines" ? "" : "text" }));
  fresh.appendChild(back.flag = control("input", "flag", { type: "checkbox" }));
  fresh.appendChild(back.mode = selectOf("mode", ["column", "slab"]));
  applyHashState(fresh, params);
  for (const [id, v] of Object.entries(values)) assert.equal(back[id].value, v, id);
  assert.equal(back.flag.checked, true);
  assert.equal(back.mode.value, "slab");
  assert.equal(fresh.querySelector("#v"), null, "the version key is not applied as a field");
});

test("an unticked box is carried as 0 and reopens unticked", () => {
  const region = doc.createElement("div");
  doc.body.replaceChildren(region);
  const cb = control("input", "opt", { type: "checkbox", checked: true });
  region.appendChild(cb);
  location.hash = "";
  wireHashState(region, "concrete");
  type(cb, false);
  const params = reopen("concrete");
  assert.equal(params.opt, "0");
  const fresh = doc.createElement("div");
  const cb2 = control("input", "opt", { type: "checkbox", checked: true });
  fresh.appendChild(cb2);
  applyHashState(fresh, params);
  assert.equal(cb2.checked, false);
});

test("private controls never reach the written hash, and a crafted link cannot fill them", () => {
  const region = doc.createElement("div");
  doc.body.replaceChildren(region);
  const pub = control("input", "hours", { type: "number" });
  const priv = [
    control("input", "who", { type: "text", dataset: { reportSensitive: "true" } }),
    control("input", "pw", { type: "password" }),
    control("input", "mail", { type: "email" }),
    control("input", "phone", { type: "tel" }),
    control("input", "fullname", { type: "text", attrs: { autocomplete: "section-crew name" } }),
    control("input", "street", { type: "text", attrs: { autocomplete: "shipping street-address" } }),
  ];
  region.append(pub, ...priv);
  location.hash = "";
  wireHashState(region, "tip-out");
  for (const el of priv) type(el, "Jane Q Doe");
  type(pub, "8");
  const params = reopen("tip-out");
  assert.deepEqual(params, { v: String(HASH_SCHEMA_VERSION), hours: "8" }, "only the public field is in " + location.hash);
  assert.ok(!decodeURIComponent(location.hash).includes("Jane"), "a private value leaked into the URL");

  // A link written by someone else that names a private field is not applied.
  const fresh = doc.createElement("div");
  const back = priv.map((el) => control("input", el.id, { type: el.type, dataset: { ...el.dataset }, attrs: { ...el.attributes } }));
  fresh.append(...back);
  applyHashState(fresh, Object.fromEntries(priv.map((el) => [el.id, "planted"])));
  for (const el of back) assert.equal(el.value, "", el.id + " was filled from the URL");
});

test("buttons, ignored ids and an id of 'v' stay out of the hash", () => {
  const region = doc.createElement("div");
  doc.body.replaceChildren(region);
  const a = control("input", "a", { type: "number" });
  const skip = control("input", "scratch", { type: "number" });
  const v = control("input", "v", { type: "number" });
  const btn = control("input", "go", { type: "button", value: "Go" });
  region.append(a, skip, v, btn);
  location.hash = "";
  wireHashState(region, "concrete", { ignore: new Set(["scratch"]) });
  type(skip, "9");
  type(v, "7");
  type(a, "3");
  assert.deepEqual(reopen("concrete"), { v: String(HASH_SCHEMA_VERSION), a: "3" });
});

test("a form with nothing typed keeps the bare #toolId (no empty query, no version)", () => {
  const region = doc.createElement("div");
  doc.body.replaceChildren(region);
  const a = control("input", "a", { type: "number" });
  region.appendChild(a);
  location.hash = "";
  wireHashState(region, "concrete");
  type(a, "");
  assert.equal(location.hash, "#concrete");
  assert.deepEqual(reopen("concrete"), {});
});

test("concrete: the example's link reopens to the same answer", async () => {
  const first = await mountTile("concrete");
  const btn = first.input.querySelectorAll("button").find((b) => b.classList.contains("example-btn"));
  assert.ok(btn, "concrete has an example button");
  btn.click();
  // The example fills through the renderer; the next reader keystroke is what
  // the view's listener hears, so nudge the region once.
  first.input.dispatchEvent(new Event("input", { bubbles: true }));
  flushTimers();
  const want = answer(first.output);
  assert.match(want, /Cubic yards/);
  const params = reopen("concrete");
  const second = await mountTile("concrete", params);
  assert.equal(answer(second.output), want);
});

test("concrete: a slab link reopens to the LINK's answer, not the example's", async () => {
  const first = await mountTile("concrete");
  const $ = (id) => first.input.querySelector("#" + id);
  // Feet-and-inches entry is read on input, so the link carries the decimal.
  type($("co-length_ft"), "10'6\"");
  type($("co-width_ft"), "8'");
  type($("co-thickness_in"), "3-1/2");
  const want = answer(first.output);
  assert.match(want, /Cubic feet: ?24\.5/, "10.5 ft x 8 ft x 3.5 in = 24.5 ft^3: " + want);
  const params = reopen("concrete");
  assert.equal(Number(params["co-length_ft"]), 10.5);
  assert.equal(Number(params["co-thickness_in"]), 3.5);
  const second = await mountTile("concrete", params);
  assert.equal(second.input.querySelector("#co-length_ft").value, params["co-length_ft"], "the linked length is in its box");
  assert.equal(answer(second.output), want, "the example (10 x 10 x 4 in) replaced the shared slab");
});

test("concrete: a link to another shape reopens on that shape with its values", async () => {
  const first = await mountTile("concrete");
  const shape = first.input.querySelector("#co-s");
  type(shape, "column");
  type(first.input.querySelector("#co-diameter_in"), "12");
  type(first.input.querySelector("#co-height_ft"), "9");
  const want = answer(first.output);
  assert.match(want, /Cubic feet: ?7\.07/, "pi x 0.5^2 x 9 = 7.07 ft^3: " + want);
  const second = await mountTile("concrete", reopen("concrete"));
  assert.equal(second.input.querySelector("#co-s").value, "column");
  assert.equal(second.input.querySelector("#co-diameter_in").value, "12");
  assert.equal(answer(second.output), want);
});

test("square-footage: a circle link reopens as the circle", async () => {
  const first = await mountTile("square-footage");
  type(first.input.querySelector("#ar-s"), "circle");
  type(first.input.querySelector("#ar-radius_ft"), "5");
  const want = answer(first.output);
  assert.match(want, /Area: ?78\.54 ft\^2/);
  const second = await mountTile("square-footage", reopen("square-footage"));
  assert.equal(answer(second.output), want);
});

test("tip-out: crew names stay off the link; the hours and the split survive it", async () => {
  const first = await mountTile("tip-out");
  const $ = (id) => first.input.querySelector("#" + id);
  type($("to-total"), "600");
  type($("to-n-0"), "Jane Q Doe");
  type($("to-h-0"), "8");
  type($("to-n-1"), "John Roe");
  type($("to-h-1"), "4");
  assert.match(answer(first.output), /Jane Q Doe: 8\.00 hrs -> \$400\.00/);
  const hash = decodeURIComponent(location.hash);
  assert.ok(!/Jane|John|to-n-/.test(hash), "a crew member's name was written into the shareable URL: " + hash);
  const params = reopen("tip-out");
  assert.deepEqual(params, { v: String(HASH_SCHEMA_VERSION), "to-total": "600", "to-h-0": "8", "to-h-1": "4" });
  const second = await mountTile("tip-out", params);
  const got = answer(second.output);
  assert.match(got, /Total: \$600\.00 across 12\.00 hours\./);
  assert.match(got, /8\.00 hrs -> \$400\.00/);
  assert.match(got, /4\.00 hrs -> \$200\.00/);
  assert.ok(!/Jane|John/.test(got), "the reopened page cannot know the names");
});

test("tip-out: a link with more crew than the two default rows keeps every row", async () => {
  const first = await mountTile("tip-out");
  const addBtn = first.input.querySelectorAll("button").find((b) => b.textContent === "Add crew member");
  addBtn.click();
  const $ = (id) => first.input.querySelector("#" + id);
  type($("to-total"), "500");
  type($("to-h-0"), "6");
  type($("to-h-1"), "2");
  type($("to-h-2"), "2");
  const want = filledSplit(first.output);
  assert.match(want, /across 10\.00 hours.*\$300\.00.*\$100\.00.*\$100\.00/);
  const second = await mountTile("tip-out", reopen("tip-out"));
  assert.equal(filledSplit(second.output), want, "the third crew member was dropped from the shared split");
});

test("tip-out: a row added after a Remove gets its own id, so the link keeps both", async () => {
  const first = await mountTile("tip-out");
  const buttons = () => first.input.querySelectorAll("button");
  buttons().find((b) => b.textContent === "Remove").click(); // removes row 0
  buttons().find((b) => b.textContent === "Add crew member").click();
  const ids = first.input.querySelectorAll("input").map((el) => el.id).filter((id) => /^to-h-/.test(id));
  assert.equal(new Set(ids).size, ids.length, "duplicate hours ids: " + ids.join(", "));
  type(first.input.querySelector("#to-total"), "300");
  const [a, b] = first.input.querySelectorAll("input").filter((el) => /^to-h-/.test(el.id));
  type(a, "5");
  type(b, "10");
  const want = filledSplit(first.output);
  assert.match(want, /across 15\.00 hours/);
  const second = await mountTile("tip-out", reopen("tip-out"));
  assert.equal(filledSplit(second.output), want);
});

// Every tile, the way the bug above was found: press the example, change every
// number it filled (so the link cannot coincide with the example), clear the
// private boxes a link may not carry, then reopen the written hash in a fresh
// mount and compare the whole answer.
test("every tile: a link whose values differ from the example reopens to the same answer", async () => {
  const { isPrivateControl } = await import("../../hash-state.js");
  // Worker-backed tiles answer after a few promise turns, not on a timer.
  const settle = async () => { for (let i = 0; i < 4; i++) { await null; flushTimers(); } };
  const fire = (el) => { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
  const broken = [];
  let compared = 0;
  for (const id of TOOL_IDS) {
    let first;
    try { first = await mountTile(id); } catch { continue; } // render-text-guard reports crashes
    const btn = first.input.querySelectorAll("button").find((b) => b.classList.contains("example-btn"));
    if (!btn) continue;
    btn.click();
    await settle();
    for (const el of first.input.querySelectorAll("input, textarea")) {
      if (isPrivateControl(el)) { if (el.value) { el.value = ""; fire(el); } continue; }
      if (el.type === "checkbox" || el.type === "button" || !/^\d+(\.\d+)?$/.test(el.value) || !(Number(el.value) > 0)) continue;
      el.value = String(Math.round(Number(el.value) * 1100) / 1000);
      fire(el);
    }
    // The example fills through the renderer without a bubbling event, so the
    // hash writer has not run when only selects or text changed; a reader's
    // next keystroke is what writes it.
    first.input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    const want = answer(first.output);
    const hash = location.hash;
    const { route } = parseHashRoute(hash, TOOL_IDS);
    if (route.id !== id) { broken.push(id + ": the written hash does not route back: " + hash); continue; }
    const second = await mountTile(id, route.params);
    await settle();
    compared++;
    const got = answer(second.output);
    if (got !== want) {
      let i = 0; while (want[i] === got[i]) i++;
      broken.push(id + " " + hash.slice(0, 120) + "\n  link: " + want.slice(Math.max(0, i - 20), i + 50) + "\n  page: " + got.slice(Math.max(0, i - 20), i + 50));
    }
  }
  assert.ok(compared > 2200, `only ${compared} tiles compared`);
  assert.deepEqual(broken, [], "a shared link reopened the tile to a different answer");
});
