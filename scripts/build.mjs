#!/usr/bin/env node
// Static site build for Cloudflare Pages.
//
// Copies the runtime files (HTML, CSS, JS, sw.js, _headers, manifest, icons,
// robots.txt, sitemap.xml, data/, LICENSE) into ./dist.
// No bundler. No transpiler. No minifier. The shipped files are the source.

import { readdir, mkdir, copyFile, lstat, readFile, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, dirname, relative } from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = resolve(new URL(".", import.meta.url).pathname, "..");
const DIST = resolve(ROOT, "dist");

// Top-level files copied verbatim.
const FILES = [
  "index.html",
  "styles.css",
  "app.js",
  "tool-modules.js",
  // The browser's catalog (opening sentences only) and its shard rule; generated
  // from tools-data.js by scripts/build-catalog-lead.mjs. tools-data.js itself
  // is no longer shipped: nothing in the browser imports it since 2026-10-10, and
  // every build script, gate and the agent door read the repo copy.
  "tools-lead.js",
  "desc-bucket.js",
  "sw.js",
  "manual-j-worker.js",
  "pure-math.js",
  "routing.js",
  "text-lead.js",
  // The tile <title>/<meta description> rules, shared by build-shells.mjs and
  // app.js so the shell and the SPA cannot describe one URL differently.
  "shell-meta.js",
  // The result-key humanizer, shared by the shell builder and the agent door.
  "key-labels.js",
  "steps-panel.js",
  "code-adoption.js",
  "hash-state.js",
  "data-stamp.js",
  "clipboard.js",
  "ui-fields.js",
  "length-entry.js",
  "icc-chapters.js",
  "edition-sensitivity.js",
  "ui-validity.js",
  // spec-v1339: the field index's shared vocabulary. field-bucket.js exists
  // so the build step that WRITES data/fields/*.json and the browser code
  // that READS them derive the same filename from one rule; shipping it is
  // what makes that guarantee real rather than a comment.
  "field-units.js",
  "field-bucket.js",
  "query-fill.js",
  "pick-card.js",
  "tile-prefill.js",
  "report-feedback.js",
  "integrity.js",
  "calc-electrical.js",
  "calc-electricalfield.js",
  "calc-electricalanalysis.js",
  "calc-motor.js",
  "calc-solar.js",
  "calc-solarfield.js",
  "calc-powerquality.js",
  "calc-feeder.js",
  "calc-lowvoltage.js",
  "calc-instrumentation.js",
  "calc-metalair.js",
  "calc-gas.js",
  "calc-pipefit.js",
  "calc-steampressure.js",
  "calc-plumbing.js",
  "calc-plumbingtakeoff.js",
  "calc-plumbingcode.js",
  "calc-septic.js",
  "calc-service.js",
  "calc-drainage.js",
  "calc-hvac.js",
  "calc-hvacairside.js",
  "calc-refrigerant.js",
  "calc-hvacsystems.js",
  "calc-hvacacoustics.js",
  "calc-velocity.js",
  "calc-restoration.js",
  "calc-demo.js",
  "calc-construction.js",
  "calc-specialtytrades.js",
  "calc-accessibility.js",
  "calc-finish.js",
  "calc-elecdesign.js",
  "calc-hvacservice.js",
  "calc-disinfect.js",
  "calc-rail.js",
  "calc-elevator.js",
  "calc-doorhardware.js",
  "calc-outage.js",
  "calc-relief.js",
  "calc-debris.js",
  "calc-floodfight.js",
  "calc-usar.js",
  "calc-reliefpower.js",
  "calc-reliefwater.js",
  "calc-mining.js",
  "calc-trenchless.js",
  "calc-sawmill.js",
  "calc-wind.js",
  "calc-diving.js",
  "calc-steamplant.js",
  "calc-lineworker.js",
  "calc-millwright.js",
  "calc-civil.js",
  "calc-steel.js",
  "calc-steelpanelzone.js",
  "calc-concrete.js",
  "calc-concreteplacement.js",
  "calc-geotech.js",
  "calc-soilsettlement.js",
  "calc-masonry.js",
  "calc-lateral.js",
  "calc-earthwork.js",
  "calc-soilproperties.js",
  "calc-fire.js",
  "calc-firewater.js",
  "calc-rescue.js",
  "calc-firesprinkler.js",
  "calc-cross.js",
  "calc-fab.js",
  "calc-layout.js",
  "calc-shop.js",
  "calc-references.js",
  "calc-electricalreferences.js",
  "calc-trucking.js",
  "calc-truckingfield.js",
  "calc-mechanic.js",
  "calc-marineaviation.js",
  "calc-machining.js",
  "calc-agriculture.js",
  "calc-farmproduction.js",
  "calc-airquality.js",
  "calc-buildingperf.js",
  "calc-process.js",
  "calc-inspection.js",
  "calc-hygiene.js",
  "calc-pool.js",
  "calc-containment.js",
  "calc-finishing.js",
  "calc-winterops.js",
  "calc-controls.js",
  "calc-telecom.js",
  "calc-datacenter.js",
  "calc-warehouse.js",
  "calc-marine.js",
  "calc-waste.js",
  "calc-greenhouse.js",
  "calc-corrosion.js",
  "calc-brewing.js",
  "calc-oilgas.js",
  "calc-refrigeration.js",
  "calc-arborist.js",
  "calc-arboriculture.js",
  "calc-water.js",
  "calc-treatment.js",
  "calc-openchannel.js",
  "calc-stage.js",
  "calc-stageproduction.js",
  "calc-kitchen.js",
  "calc-field.js",
  "calc-survey.js",
  "calc-historical.js",
  "calc-accounting.js",
  "calc-contractorfinance.js",
  "calc-operations-finance.js",
  "calc-safety.js",
  "calc-lab.js",
  "calc-labmolecular.js",
  // v12 Group X: Real Estate.
  "calc-realestate.js",
  // v12 Group Y: Educators / K-12.
  "calc-edu.js",
  "calc-educationassessment.js",
  // v65 Group Z (Rigging and Heavy Lift)
  "calc-rigging.js",
  "calc-riggingfield.js",
  // v5 platform helpers (CSV export, print-table CSS hook, glossary tooltip)
  // imported by the three v5 calc modules above.
  "v5-platform.js",
  // The reference-block renderer and the citation shard rule. citations.js
  // itself (the registry) is not shipped: the browser fetches one
  // data/citations/<bucket>.json shard, generated by build-citation-shards.mjs.
  "citation-block.js",
  "citation-bucket.js",
  // IAPWS-IF97 saturated steam properties, shared by calc-steamplant.js and
  // calc-pipefit.js.
  "steam-tables.js",
  "constant-notes.js",
  // v8 Phase D shared helpers
  "context-band.js",
  "standard-sizes.js",
  // v10 Phase B.1 shared helper (limitation banner for simplified-screening tiles)
  "limitation-banner.js",
  // v10 Phase B.2 per-tile meta object registry (build-time + future
  // limitation-banner runtime lookup)
  "tile-meta.js",
  // v10 Phase D runtime helper (alias resolvers; the companion-strip
  // resolver was retired with calc-meta / bundle.js in commit 5734d28)
  "search-discovery.js",
  "theme.js",
  "_headers",
  "robots.txt",
  "sitemap.xml",
  "site.webmanifest",
  "favicon.svg",
  // PNG app icons rendered from the favicon gear by scripts/build-icons.mjs:
  // iOS ignores an SVG apple-touch-icon, and install prompts want raster icons.
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "LICENSE",
];

// Optional files: copied if present (legacy ICO/PNG fallbacks).
const OPTIONAL = [
  "favicon.ico",
];

async function copyDir(src, dst) {
  if (!existsSync(src)) return;
  const entries = await readdir(src);
  if (!existsSync(dst)) await mkdir(dst, { recursive: true });
  for (const name of entries) {
    if (name.startsWith(".")) continue;
    const s = resolve(src, name);
    const d = resolve(dst, name);
    const st = await lstat(s);
    if (st.isSymbolicLink()) throw new Error("build: refusing symbolic link in public source: " + relative(ROOT, s));
    if (st.isDirectory()) await copyDir(s, d);
    else if (st.isFile()) await copyFile(s, d);
    else throw new Error("build: refusing special file in public source: " + relative(ROOT, s));
  }
}

// Guard against the recurring "new .js file at repo root, forgot to
// add it to FILES, dist/ ships incomplete" bug. v5-platform.js was
// shipped to dist/ via the service-worker pre-cache but not by the
// build copy until 2026-05-12 (a fresh Cloudflare deploy would 404
// any v5 calc-accounting / calc-legal / calc-lab tile on first open
// because v5-platform.js was absent from dist/). This check walks
// the repo root, ignoring known-non-runtime files, and fails the
// build if a *.js file exists that the FILES list omits.
async function checkRuntimeFilesEnumerated() {
  const filesSet = new Set(FILES);
  const skip = new Set([
    "package.json", "package-lock.json",
    "wrangler.jsonc", "lighthouserc.json",
    // spec-v1926: build-time data for scripts/build-shells.mjs; never shipped.
    "collections.js",
    // The full catalog: the source of truth for every build script, gate and
    // the agent door, and the input to scripts/build-catalog-lead.mjs. The
    // browser loads the generated tools-lead.js instead, so it is not shipped.
    "tools-data.js",
    // The citation registry: the source of truth for build-shells, the
    // citation gates and the tests, and the input to
    // scripts/build-citation-shards.mjs. The browser loads citation-block.js
    // and one data/citations shard instead, so it is not shipped.
    "citations.js",
  ]);
  const missing = [];
  for (const name of await readdir(ROOT)) {
    if (skip.has(name) || name.startsWith(".")) continue;
    if (!name.endsWith(".js")) continue;
    const st = await lstat(resolve(ROOT, name));
    if (st.isSymbolicLink()) throw new Error("build: refusing symbolic link at repository root: " + name);
    if (!st.isFile()) continue;
    if (!filesSet.has(name)) missing.push(name);
  }
  if (missing.length > 0) {
    console.error("build: top-level .js files not enumerated in FILES: " + missing.join(", "));
    console.error("build: add them to FILES in scripts/build.mjs or to the skip list above.");
    process.exit(1);
  }
}

// spec-v1188: emit /llms.txt, /.well-known/mcp.json, and /AGENTS.md into dist,
// with counts derived from the live catalog so they cannot drift.
async function emitAgentDiscovery() {
  const { renderLlmsTxt, renderMcpManifest } = await import("./agent-discovery.mjs");
  const toolsData = await readFile(resolve(ROOT, "tools-data.js"), "utf8");
  const tiles = (toolsData.match(/^\s*\{ id: "/gm) || []).length;
  // This number is what llms.txt and .well-known/mcp.json tell every agent the
  // catalog holds, so a tile the match misses is a calculator the agent never
  // learns exists. Check it against the module itself.
  const { assertFullCatalogParse } = await import("./catalog-size.mjs");
  await assertFullCatalogParse(tiles, "build (agent discovery)");
  const files = await readdir(ROOT);
  const modules = files.filter((f) => /^calc-.*\.js$/.test(f)).length;
  const version = JSON.parse(await readFile(resolve(ROOT, "package.json"), "utf8")).version;

  // spec-v1926 follow-up: name the curated collections, counting only landed tiles.
  const { COLLECTIONS } = await import("../collections.js");
  const live = new Set([...toolsData.matchAll(/^\s*\{ id: "([^"]+)"/gm)].map((m) => m[1]));
  const collections = COLLECTIONS.map((c) => ({ slug: c.slug, title: c.title, count: c.sections.flatMap((x) => x.ids).filter((id) => live.has(id)).length }));
  await writeFile(resolve(DIST, "llms.txt"), renderLlmsTxt({ tiles, modules, collections }), "utf8");
  await mkdir(resolve(DIST, ".well-known"), { recursive: true });
  await writeFile(resolve(DIST, ".well-known", "mcp.json"), renderMcpManifest({ version, tiles }), "utf8");
  if (existsSync(resolve(ROOT, "AGENTS.md"))) {
    await copyFile(resolve(ROOT, "AGENTS.md"), resolve(DIST, "AGENTS.md"));
  }
}

async function main() {
  await checkRuntimeFilesEnumerated();
  if (existsSync(DIST)) await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  for (const f of FILES) {
    const s = resolve(ROOT, f);
    if (!existsSync(s)) {
      console.error("missing required file: " + f);
      process.exit(1);
    }
    const st = await lstat(s);
    if (!st.isFile() || st.isSymbolicLink()) throw new Error("build: required public source must be a regular file: " + f);
    const d = resolve(DIST, f);
    await mkdir(dirname(d), { recursive: true });
    await copyFile(s, d);
  }

  for (const f of OPTIONAL) {
    const s = resolve(ROOT, f);
    if (!existsSync(s)) continue;
    const st = await lstat(s);
    if (!st.isFile() || st.isSymbolicLink()) throw new Error("build: optional public source must be a regular file: " + f);
    await copyFile(s, resolve(DIST, f));
  }

  // Copy data/ wholesale.
  await copyDir(resolve(ROOT, "data"), resolve(DIST, "data"));

  // spec-v1188/v1194: static agent-discovery files, generated from the live
  // catalog so their counts never drift. AGENTS.md is copied so a browsing
  // agent reaches it at /AGENTS.md next to /llms.txt.
  await emitAgentDiscovery();

  // Stamp build hash into a small build-info file (used by the service worker
  // diff and by the data-version footer line).
  const stamp = new Date().toISOString();
  await writeFile(resolve(DIST, "build-info.json"), JSON.stringify({ built: stamp }, null, 2) + "\n", "utf8");

  // Patch the service worker's BUILD_HASH so each build gets a unique
  // shell-cache name. Without this, browsers would never invalidate the
  // old cache. Per spec.md section 6: "Cache name includes the build
  // hash; old caches are deleted on activation."
  const swPath = resolve(DIST, "sw.js");
  const swText = await readFile(swPath, "utf8");
  // Build hash: YYYYMMDDTHHMMSS (15 chars, second-precision; ISO timestamp
  // minus the milliseconds, the trailing Z, and the dash/colon separators).
  const buildHash = stamp.replace(/\.\d+Z$/, "").replace(/[-:]/g, "");
  const patched = swText.replace(/const\s+BUILD_HASH\s*=\s*"[^"]*";/, `const BUILD_HASH = "${buildHash}";`);
  if (patched === swText) {
    throw new Error("build: sw.js BUILD_HASH constant not found; cannot patch.");
  }
  await writeFile(swPath, patched, "utf8");

  // spec-v13 Phase A + D + F: emit per-tile and per-group shells + an
  // expanded sitemap.xml. Runs after the verbatim copy + build-info stamp
  // so it can read dist/build-info.json for the lastmod date.
  const shellsResult = spawnSync(process.execPath, [resolve(ROOT, "scripts/build-shells.mjs")], {
    stdio: "inherit",
  });
  if (shellsResult.status !== 0) {
    console.error("build: build-shells.mjs failed (exit " + shellsResult.status + ").");
    process.exit(1);
  }

  // Final size summary.
  let total = 0;
  let count = 0;
  async function walk(dir) {
    for (const name of await readdir(dir)) {
      const p = resolve(dir, name);
      const st = await lstat(p);
      if (st.isSymbolicLink()) throw new Error("build: symbolic link reached dist: " + relative(DIST, p));
      if (st.isDirectory()) await walk(p);
      else { total += st.size; count += 1; }
    }
  }
  await walk(DIST);
  console.log("build: " + count + " files, " + (total / 1024).toFixed(1) + " KB total at " + relative(ROOT, DIST));
}

await main();
