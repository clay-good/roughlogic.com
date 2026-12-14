// COPYING AN ANSWER, ON A REAL TILE.
//
// clipboard.test.js checks collectOutputs and "Copy all" against rows it builds
// by hand. What a reader copies is the rows a RENDERER builds (makeOutputLine:
// <p><strong>Label: </strong><span>value</span><button>Copy</button></p>), and
// the two failure branches of copyText -- a rejected write and a browser with
// no async clipboard -- had no test at all. This drives concrete's example
// through the fake DOM and copies its answer every way the page offers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { installDocument, installTimers, flushTimers } from "../fixtures/fake-dom.js";

installTimers();
const doc = installDocument();
globalThis.MutationObserver ??= class { observe() {} disconnect() {} };

let writes = [];
let clipboard = { writeText: async (t) => { writes.push(t); } };
Object.defineProperty(globalThis, "navigator", { get: () => ({ clipboard }), configurable: true });

const cb = await import("../../clipboard.js");
const { renderConcrete } = await import("../../calc-construction.js");

// Lets the clipboard promise settle and the announcer's timer fire.
async function settle() { await null; await null; flushTimers(); }
const announced = () => doc.getElementById("live-announcer")?.textContent;

// Mounts concrete as the view does. Only the view is replaced: the announcer
// clipboard.js appends to <body> once must stay where a screen reader hears it.
let view = null;
async function mountConcrete() {
  if (view) view.remove();
  view = doc.createElement("section");
  const input = doc.createElement("div"), output = doc.createElement("div"), cite = doc.createElement("p");
  input.className = "input-region"; output.className = "output-region";
  view.append(input, output, cite);
  doc.body.appendChild(view);
  renderConcrete(input, output, cite);
  await null; // attachExampleButton primes its placeholders in a microtask
  flushTimers();
  return { input, output };
}

async function concreteAnswer() {
  const { input, output } = await mountConcrete();
  input.querySelectorAll("button").find((b) => b.classList.contains("example-btn")).click();
  flushTimers();
  return output;
}

test("Copy all copies the tile's labeled answer, with no button text in it", async () => {
  writes = [];
  const output = await concreteAnswer();
  const btn = cb.addCopyAllButton(output, { title: "Concrete" });
  assert.equal(btn.hidden, false, "five answer rows show the button");
  btn.click();
  await settle();
  assert.equal(writes.length, 1);
  assert.equal(writes[0], [
    "Concrete",
    "Cubic feet: 33.33",
    "Cubic yards: 1.235",
    "Cubic yards with waste: 1.358",
    "60 lb bags: 82 bags",
    "80 lb bags: 62 bags",
  ].join("\n"));
  assert.doesNotMatch(writes[0], /Copy|Show the steps/);
  assert.equal(announced(), "Copied");
});

test("a row's own Copy button copies just that value and flashes, then restores its label", async () => {
  writes = [];
  const output = await concreteAnswer();
  const rowBtn = output.querySelector("#co-out-cy").parentNode.querySelector("button");
  assert.equal(rowBtn.textContent, "Copy");
  rowBtn.click();
  await null; await null; // the write resolves; the restore timer is still queued
  assert.deepEqual(writes, ["1.235"]);
  assert.equal(rowBtn.textContent, "Copied!");
  assert.ok(rowBtn.classList.contains("is-copied"));
  flushTimers();
  assert.equal(rowBtn.textContent, "Copy", "the button gets its label back");
  assert.ok(!rowBtn.classList.contains("is-copied"));
});

test("a rejected clipboard write says so and does not claim success", async () => {
  const saved = clipboard;
  clipboard = { writeText: async () => { throw new Error("NotAllowedError"); } };
  try {
    const output = await concreteAnswer();
    const rowBtn = output.querySelector("#co-out-cf").parentNode.querySelector("button");
    rowBtn.click();
    await settle();
    assert.equal(announced(), "Copy failed");
    assert.equal(rowBtn.textContent, "Copy", "no 'Copied!' flash after a failure");
  } finally { clipboard = saved; }
});

test("a browser without the async clipboard is told so", async () => {
  const saved = clipboard;
  clipboard = undefined;
  try {
    cb.copyText("1.235");
    await settle();
    assert.equal(announced(), "Copy not supported in this browser");
  } finally { clipboard = saved; }
});

test("nothing to copy: an empty value writes nothing, and Copy all on an unanswered tile says so", async () => {
  writes = [];
  cb.copyText("");
  await settle();
  assert.deepEqual(writes, []);
  // A blank tile: every row is empty, so the button stays hidden; pressed
  // anyway (it is in the DOM), it announces instead of copying a title alone.
  const { output } = await mountConcrete();
  const btn = cb.addCopyAllButton(output, { title: "Concrete" });
  assert.equal(btn.hidden, true);
  btn.click();
  await settle();
  assert.deepEqual(writes, []);
  assert.equal(announced(), "Nothing to copy");
});
