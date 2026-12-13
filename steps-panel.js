// "Show the steps" (spec-v1964, spec-v106 roadmap pillar 3): the inputs as the
// compute received them and every intermediate number it returned, so a result
// can be defended to an inspector without redoing it. Loaded on first open of
// the panel ui-fields.js makeStepsPanel builds. stepRows is pure so the whole
// declarative catalog is tested without a DOM (test/unit/steps-panel-guard).
// textContent / createElement only - never innerHTML.

import { fmt } from "./ui-fields.js";

// Enough digits to check by hand, no float noise: 0.0104, 3.142, 12.5, 26,180.4.
export function stepNum(v) {
  if (Number.isInteger(v)) return fmt(v, 0);
  const a = Math.abs(v);
  // Below 0.001 four decimals keep too little: a p-value of 0.0000149, a steel
  // CTE of 6.5e-6 /F and a 1e-5 dilution all printed "0" (40 rows, 2026-12-12).
  // Three significant figures there; float noise (a closure sum of -2.7e-14)
  // is still 0.
  if (a < 0.001) return a < 1e-12 ? "0" : v.toFixed(Math.min(20, 2 - Math.floor(Math.log10(a)))).replace(/\.?0+$/, "");
  const s = fmt(v, a >= 1000 ? 1 : a >= 10 ? 2 : a >= 1 ? 3 : 4);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

// Rows for the panel. Left out on purpose: booleans and text (the verdict and
// note are already printed), non-finite numbers, input echoes, and any key
// `humanize` (key-labels.js humanizeKey) cannot caption -- a guessed label is
// worse than none.
// A LIST input's value is an array -- a fixture schedule, a cut list, a run of
// readings -- and `String(v)` turns an array of rows into
// "[object Object],[object Object]". The agent door printed exactly that for
// area-by-coordinates' boundary corners and category-weighted-grade's
// categories until 2026-11-26: a steps panel whose whole job is to let a
// result be defended, printing nothing a reader could check.
//
// Rendered the way each tile's own caption describes the shape it wants --
// "one per line as N,E", "Categories (pct/weight, e.g. 92/20)" -- so a row's
// values are joined by commas and the rows by semicolons.
// A cell is NOT formatted with stepNum: that groups thousands, and the cells of
// a row are joined by commas, so an odometer reading came back as
// "2025-03-01,42,Client visit,12,300,12,342" -- five cells printed as seven,
// with no way to tell which commas separated what. Same precision as stepNum,
// no grouping.
function cellNum(x) {
  if (Number.isInteger(x)) return String(x);
  const a = Math.abs(x);
  return String(Number(x.toFixed(a >= 1000 ? 1 : a >= 10 ? 2 : a >= 1 ? 3 : 4)));
}
function cellText(x) {
  if (x === null || x === undefined || x === "") return "";
  if (typeof x === "number") return Number.isFinite(x) ? cellNum(x) : "";
  if (typeof x === "boolean") return x ? "yes" : "no";
  if (typeof x === "object") return "";
  return String(x);
}
function structuredText(v) {
  const one = (x) => (x && typeof x === "object" && !Array.isArray(x)
    ? Object.values(x).map(cellText).filter((t) => t !== "").join(",")
    : cellText(x));
  const parts = (Array.isArray(v) ? v : [v]).map(one).filter((t) => t !== "");
  // Nothing readable in it is better reported as no row than as an empty one.
  return parts.length ? parts.join("; ") : null;
}

export function stepRows(fields, params, r, humanize) {
  const rows = [];
  if (!r || typeof r !== "object" || r.error) return rows;
  const inputKeys = new Set();
  for (const f of fields || []) {
    inputKeys.add(f.key);
    let v = params ? params[f.key] : undefined;
    // A BLANK box the calculator still computes with. The declarative factories
    // read an empty, non-required number box as `undefined`, which is exactly
    // what a destructuring default is for -- so the compute applies its own
    // signature default, and this panel used to skip the row, leaving the
    // number on no surface at all. A reader looking at an empty "Corner height
    // (ft)" and a finished answer had no way to learn that 8 ft was used
    // (2026-11-23; scripts/measure-phantom-defaults.mjs counts them, and
    // scripts/check-blank-defaults.mjs holds each `whenBlank` to the value its
    // compute actually declares). The box stays empty and the answer is
    // unchanged -- only the disclosure is new, which is what this panel is for.
    let applied = false;
    if ((v === undefined || v === null || v === "") && typeof f.whenBlank === "number" && Number.isFinite(f.whenBlank)) {
      v = f.whenBlank;
      applied = true;
    }
    if (v === undefined || v === null || v === "") continue;
    // A select's value is a code ("chlorine_gas", "B"); the reader chose the
    // option's text ("Chlorine gas (Cl2)", "Type B"), so print that.
    const opt = Array.isArray(f.options) ? f.options.find((o) => o && String(o.value) === String(v)) : null;
    // A checkbox reads "yes"/"no" on the page -- domFields renders
    // `el.checked ? "yes" : "no"` -- while the door held the boolean itself and
    // printed "true". Same control, same answer, two different words for it,
    // and "yes"/"no" is what a reader sees and what `run` already accepts on
    // the way in. (cellText below has always said yes/no for a boolean INSIDE a
    // list row, so the scalar path disagreed with its own neighbour too.)
    const shown = opt && opt.label != null ? String(opt.label)
      : typeof v === "number" ? (Number.isFinite(v) ? stepNum(v) : null)
      : typeof v === "boolean" ? (v ? "yes" : "no")
      : (v && typeof v === "object") ? structuredText(v)
      : String(v);
    if (shown !== null) rows.push({ section: "in", label: String(f.label), value: applied ? shown + " (default, box left blank)" : shown });
  }
  for (const [k, v] of Object.entries(r)) {
    if (inputKeys.has(k) || typeof v !== "number" || !Number.isFinite(v)) continue;
    const label = humanize(k);
    if (label) rows.push({ section: "out", label, value: stepNum(v) });
  }
  return rows;
}

function section(body, title, rows) {
  if (!rows.length) return;
  const h = document.createElement("p");
  const b = document.createElement("strong");
  b.textContent = title;
  h.appendChild(b);
  const dl = document.createElement("dl");
  for (const row of rows) {
    const dt = document.createElement("dt");
    dt.textContent = row.label;
    const dd = document.createElement("dd");
    dd.textContent = row.value;
    dl.append(dt, dd);
  }
  body.append(h, dl);
}

// A hand-written renderer passes its compute's argument names instead of a
// field list; the inputs are then read from the page -- each control's own
// <label for> caption and the value it shows, so the row says what the reader
// typed or chose.
export function domFields(region) {
  const fields = [], params = {};
  if (!region) return { fields, params };
  for (const el of region.querySelectorAll("input, select, textarea")) {
    if (!el.id || el.type === "button" || el.type === "hidden" || el.closest("[hidden]")) continue;
    const lab = region.querySelector('label[for="' + el.id + '"]');
    const label = lab ? lab.textContent.trim() : "";
    if (!label) continue;
    let v = el.type === "checkbox" ? (el.checked ? "yes" : "no")
      : el.tagName === "SELECT" ? (el.options[el.selectedIndex] || {}).text || el.value
      : el.value.trim();
    if (v === "") continue;
    if ((el.type === "number" || (el.dataset && el.dataset.lengthUnit)) && Number.isFinite(Number(v))) v = Number(v);
    fields.push({ key: "\u0000" + el.id, label });
    params["\u0000" + el.id] = v;
  }
  return { fields, params };
}

export function drawSteps(body, { fields, params, r }, humanize, region) {
  if (!fields || typeof fields[0] !== "object") {
    // Leave the compute's own argument names out of the worked values, as the
    // declarative path does with its field keys.
    const echo = new Set(fields || []);
    const dom = domFields(region);
    r = Object.fromEntries(Object.entries(r).filter(([k]) => !echo.has(k)));
    fields = dom.fields;
    params = dom.params;
  }
  const rows = stepRows(fields, params, r, humanize);
  body.textContent = "";
  section(body, "Inputs used", rows.filter((x) => x.section === "in"));
  section(body, "Worked values", rows.filter((x) => x.section === "out"));
}
