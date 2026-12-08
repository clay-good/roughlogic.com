# Launch Checklist

Per spec.md section 14 step 22. This is the written report. Items are categorized as **pass** (verified locally and assertable by automation), **gate** (assertable only against the deployed environment, gated on first-deploy verification), or **n/a** (not applicable to the current scope).

> **Document structure.** Each per-release section is a **frozen snapshot**
> at the release it names. The first half of this file is the v0.1.0
> launch report (220 unit tests, 53 files / 290 KB dist, filter-button
> rows). Subsequent sections capture the diff against the prior release:
> v0.2.0 (spec-v2 platform additions), v0.9.0 (v5 expansion), v0.10
> (platform hardening), v0.11 / v0.12 (Groups U / V / W / X / Y), v0.13
> (spec-v13 discoverability), v0.14 (spec-v14 correctness). Those sections
> are history and are **not** maintained; the figures in them were true on
> the dates they name and are wrong now.
>
> **For the current state, read [Current state](#current-state) at the
> bottom of this file.** It is the only section kept live, and its counts
> are pinned by [../scripts/check-readme-counts.mjs](../scripts/check-readme-counts.mjs)
> so they cannot rot the way the frozen sections did: the last of those,
> v0.14, dated 2026-05-22, still reports 385 tiles and 24 calc modules
> against a catalog that has since grown past four times that.

## Cross-browser rendering and operation

| Item | Status | Notes |
| --- | --- | --- |
| Every utility renders on Chrome, Firefox, Safari (desktop) | gate | All utilities use vanilla ES modules, system fonts, and `textContent`/`createElement` only. No browser-specific APIs. Verify on the deployed environment. |
| Every utility works on Chrome, Firefox, Safari (mobile) | gate | Inputs use `inputmode="decimal"` and 48 px touch targets. Verify on iOS Safari and Android Chrome. |

## Standards conformance

| Item | Status | Notes |
| --- | --- | --- |
| Page passes the W3C HTML validator | gate | Index uses semantic HTML with single `<main>`, `<header>`, `<footer>`, and one `<h1>` per view. Run https://validator.w3.org against the deployed URL. |
| Mozilla Observatory grade A+ | gate | `_headers` carries the section 7 set: CSP, HSTS preload, COOP/COEP/CORP same-origin, X-Content-Type-Options nosniff, X-Frame-Options DENY, Referrer-Policy no-referrer, Permissions-Policy. Run after first deploy. |
| securityheaders.com grade A+ | gate | Same set. Run after first deploy. |

## Accessibility

| Item | Status | Notes |
| --- | --- | --- |
| WCAG 2.2 Level AA | pass | Documented in [docs/accessibility.md](accessibility.md). Enforced by Playwright + `@axe-core/playwright` across 27 representative views in [test/integration/a11y.test.js](../test/integration/a11y.test.js) (16 v1 + 11 v2 routes spanning groups A through H). |
| axe-core: zero serious/critical violations | pass | Build fails on any new violation. |
| Touch targets at least 48 by 48 pixels | pass | `--touch-min: 48px` token applied to header search input, theme toggle, tile-link, tile-pin, view-pin / view-share / view-bundle-* / view-print buttons, back-link, copy / copy-all buttons, and the example button on each calculator. Verified end-to-end by Playwright bounding-box assertions on a representative element from each row (tile-link, theme-toggle). |
| Voice input compatibility | pass | No event handlers block dictation; numeric inputs use `inputmode="decimal"`; the "Test with example" button is named so dictation triggers it. |
| Single h1 per view | pass | Home view has a visually-hidden h1; tool view inserts an h1 with the tool name and focuses it. |
| Live regions announce results | pass | `aria-live="polite"` on each output region; "Copied" announcement on copy actions. |
| Body text contrast | pass | `#0A0A0A` on `#FFFFFF` exceeds 7:1. |

## Test suite

| Item | Status | Notes |
| --- | --- | --- |
| Unit tests pass | pass | 220 tests, Node built-in runner: pure-math (40), calc-electrical (29), calc-plumbing (23), calc-hvac (27), calc-restoration (19), calc-construction (28), calc-fire (17), calc-cross (24), first-principles (13). |
| First-principles verification suite passes | pass | [test/unit/first-principles.test.js](../test/unit/first-principles.test.js) cross-checks Cu resistance/kft, ampacity vs NEC 75 C column, Hazen-Williams worked example, refrigerant P-T at table points, lumber spans vs published-equivalent values, NFA hose friction, hydrant flow. |
| Lint and grep checks pass | pass | `npm run lint` runs [scripts/grep-checks.mjs](../scripts/grep-checks.mjs) which fails on `.innerHTML`, `.outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, emoji codepoints, and em-dashes. |
| Data integrity check passes | pass | `npm run data:verify` confirms 33 manifest and shard SHA-256 hashes match `scripts/expected-hashes.json`. |
| Playwright integration tests | gate | CI-only dependency. Will run in `.github/workflows/ci.yml` on push. |
| Lighthouse CI scores >= 95 | gate | `lighthouserc.json` enforces FCP <1s, LCP <1.5s, TBT <100ms, CLS <0.05, plus >= 95 on Performance, Accessibility, Best Practices, SEO. Will run in CI on push. |

## Security and privacy

| Item | Status | Notes |
| --- | --- | --- |
| CSP blocks third-party connections | gate | `connect-src 'self'` enforced both in `_headers` and the `<meta>` tag in `index.html`. Verify in browser DevTools console after first deploy. |
| Service worker caches shell and shards | pass | [sw.js](../sw.js) precaches the shell + per-folder manifests; data shards are cached on first fetch. Cache name keyed to `BUILD_HASH`. |
| Service worker offline behavior | gate | Verify by loading once, going offline, reloading. The navigation fallback returns `index.html`. |
| Client-side storage minimized | pass | No sessionStorage / cookies / IndexedDB. localStorage holds two preference keys: `rl-theme` (value `"light"` or `"dark"`) for theme persistence and `rl-state` (a state code, spec-v1968) for the NEC edition row; no tool data is written there. State for pinned tiles and calculator inputs lives in the URL hash. (Recents and Big Buttons mode were retired in spec-v11.) |
| No outbound network calls at runtime | pass | No `fetch` of cross-origin URLs. CSP enforces same-origin. |
| `innerHTML` forbidden | pass | ESLint rule + grep check both fail the build on detection. |

## Legal posture (spec section 5)

| Item | Status | Notes |
| --- | --- | --- |
| First-principles approach implemented | pass | All physics-derived calculators evaluate the underlying equations directly. Documented per calculator in [docs/derivations.md](derivations.md). |
| No NEC, IPC, IRC, ASHRAE Fundamentals, ACCA Manual J, NFPA, AWC text reproduced | pass | Spec text enumerated in [docs/legal.md](legal.md). Calculator outputs are derived from public physics and bundled material/property values. |
| Original plain-English summaries present | pass | [data/summaries/summaries.json](../data/summaries/summaries.json) carries an entry per utility, written by the project author. |
| Manual J views show the simplified-estimate notice | pass | [calc-hvac.js](../calc-hvac.js) emits "Simplified engineering load estimator ... A code-compliant load calculation requires Manual J." |
| Section 9 inline notice on every calculator | pass | Default and SOP-and-incident-command variants applied based on the tool's trade tag in [app.js](../app.js). |
| Universal disclaimer in footer | pass | Section 10 disclaimer text in [index.html](../index.html) footer, served on every view. |
| Fire-ground utilities show SOP-and-incident-command notice | pass | All Group F tools tagged `fire`; renderer selects the variant. |
| `docs/legal.md` and `docs/data-sources.md` accurate | pass | Updated whenever a new dataset is added. |

## Operations

| Item | Status | Notes |
| --- | --- | --- |
| Data manifests show fresh dates | pass | All 9 manifests stamped with the current build date. |
| `_headers` ships in `dist/` | pass | Verified by `npm run build`; 53 files / 290 KB total dist. |
| Footer attribution and links | pass | "Made with love by Clay Good", "View source on GitHub", and "Changelog" links present. |
| README and docs accurate | pass | README ordered per spec section 14 step 3; docs cover architecture, data sources, legal, derivations, accessibility, threat model, performance, deployment. |

## Items requiring first-deploy verification

These items can only be exercised against the production environment. Run after the first Cloudflare Pages deploy of `main`:

1. `https://roughlogic.com` resolves over HTTPS and renders the home view.
2. Mozilla Observatory and securityheaders.com both report A+.
3. CSP `connect-src 'self'` is observed in the browser console.
4. Service worker registers; offline reload still renders the shell.
5. Lighthouse CI passes on the deployed URL.
6. Data version footer line shows the build timestamp from `dist/build-info.json`.
7. Submit `https://roughlogic.com` to https://hstspreload.org.

## Summary

- **Pass**: 19 items verified locally and assertable by automation.
- **Gate**: 11 items contingent on first-deploy verification listed above.
- **Tests**: 220 unit tests passing; lint clean; data-integrity passing.
- **Build**: 53 files, 290.6 KB total dist (well under any per-utility 250 KB budget).

Ready to deploy. Pending items are the deploy-time checks that cannot be performed without the deployed environment.

## v0.2.0 deploy-time gates (added by spec-v2 Step 36)

The v2 expansion follows the same deploy-time gate set above. The diff
versus the v0.1.0 checklist:

- **Tool count**: 64 -> 119 utilities (118 from spec-v2 plus utility 119
  Compare Two Refrigerants implemented under Group C per spec-v2 Step 31),
  plus the cross-cutting platform affordances (Project Bundle URL/JSON,
  Print/PDF view, Offline pill, Example deep-link, Copy share link).
  (Recents was retired in spec-v11.)
- **Tests**: 220 -> 836 unit tests passing (220 v1 + 616 v2 across the
  per-utility suites, the v2 first-principles verifications, the bundle
  round-trip, and the routing v2-format invariants); lint clean
  (including the v2-added home-view payload check); data-integrity
  passing across 46 manifest entries.
- **Data shards**: 24 -> 37 shipped under data/ across 9 datasets.
- **Derivations**: 11 -> 24 sections in docs/derivations.md.
- **Home-view payload budget**: still under 100 KB after gzip; every new
  calc-*.js module is dynamic-imported on first tool open. The new
  modules calc-references.js (Group H) and bundle.js (utility 121)
  follow the same lazy-load pattern.
- **Lighthouse**: rerun on deployed URL post-v0.2.0 deploy; same >= 95
  thresholds across performance / accessibility / best practices / SEO
  apply.
- **Accessibility**: WCAG 2.2 AA invariants (single-h1 per view, 48 px
  touch targets, semantic group sections rendered as `<section class="tools-section">` with their own `<h2>` per group A through H) hold; rerun axe-core e2e suite post-deploy.
- **CSP**: unchanged. Project Bundle Download uses a same-origin Blob
  URL, which `connect-src 'self'` already permits.
- **Behavior**: No telemetry. No A/B testing. No feature flags. No
  account, no email capture, no notifications. The Bundle feature
  keeps all tool-data state in the URL hash; the only client-side
  storage is two localStorage keys: `rl-theme` for the persisted
  light/dark theme preference and `rl-state` for the reader's state on
  NEC calculators (spec-v1968). No sessionStorage, cookies,
  or IndexedDB. (Recents was retired in spec-v11.)

Ready to deploy v0.2.0 once the items above and the original gate list
have passed against the deployed environment.

## v0.9.0 (v5 expansion)

- **Tools**: 233 -> 271 utilities. Three new groups (R / S / T) plus extensions in H and I.
  - Group R: Accounting, Tax, and Small-Business (utilities 234-245, 12 utilities).
  - Group S: Legal Plain-English and Statutory Math (utilities 246-254, 9 utilities).
  - Group T: Bench Science and Laboratory Math (utilities 255-264, 10 utilities).
  - Group H extensions (utilities 265-268, 4 reference pages: IRS form index, sales-tax nexus, OSHA recordkeeping, lab safety quick-read).
  - Group I extensions (utilities 269-271, 3 platform features: CSV export, print-table CSS, glossary tooltip).
- **Tests**: 2,377 -> 2,695 unit tests passing. New v5-specific suites:
  - [test/unit/calc-accounting.test.js](../test/unit/calc-accounting.test.js) (67 tests)
  - `test/unit/calc-legal.test.js` (50 tests; suite retired with the Legal group in spec-v107)
  - [test/unit/calc-lab.test.js](../test/unit/calc-lab.test.js) (44 tests)
  - [test/unit/calc-references-v5.test.js](../test/unit/calc-references-v5.test.js) (22 tests)
  - [test/unit/v5-platform.test.js](../test/unit/v5-platform.test.js) (26 tests)
  - [test/unit/v5-shards.test.js](../test/unit/v5-shards.test.js) (23 tests)
  - [test/unit/v5-edge-cases.test.js](../test/unit/v5-edge-cases.test.js) (~120 tests)
  - [test/unit/calc-lab-thicken.test.js](../test/unit/calc-lab-thicken.test.js) (45 tests)
  - 17 new entries in [test/unit/first-principles.test.js](../test/unit/first-principles.test.js) (SL / MACRS / SE-tax / amortization / breakeven / CCC / JI / FRCP-6(a) / Beer-Lambert / HH / RCF / hemocytometer / MW).
- **Data shards**: 73 -> 118 shards integrity-verified end-to-end via `npm run data:verify`. Five new shard folders (`data/accounting/`, `data/legal/`, `data/lab/`, `data/cross/` plus a glossary file). Manifests carry the v8 `edition` + `asOf` + per-shard SHA-256 hashes; per-state JSON entries carry per-entry `verified_on` ISO date and the wrapper carries `verifiedOn` for the v8 future-proof check.
- **Per-state coverage**: All five per-state legal datasets now at 50 states + DC parity:
  - `JUDGMENT_INTEREST_RATES`: 51 entries
  - `STATE_MINIMUM_WAGE`: 52 entries (50 + FED + DC)
  - `SMALL_CLAIMS_THRESHOLDS`: 51 entries
  - `STATUTE_OF_LIMITATIONS`: 51 entries (each with full 8-claim-type schema)
  - `LANDLORD_TENANT_NOTICE`: 51 entries (each with full 4-notice-type schema)
  - `SALES_TAX_NEXUS`: 47 entries (46 sales-tax states + DC; DE/MT/NH/OR omitted as no-tax states by design)
- **Derivations**: 51 -> 66 sections in [docs/derivations.md](derivations.md). New sections 52-66 cover SL / MACRS / S179 / SE-tax / estimated-tax / amortization / breakeven / CCC / judgment-interest / FRCP-6(a) court-day / MW parser / RCF / Beer-Lambert / HH / hemocytometer.
- **Inline-notice variants**: 4 -> 7 enumerated in [docs/notice-variants.md](notice-variants.md). New variants: tax-law (Group R), legal-information (Group S), bench-science (Group T). Per-id overrides for cross-trade Group H tiles (sales-tax-nexus -> legal, irs-form-index -> tax-law).
- **Glossary tooltip**: utility 271 implemented in [v5-platform.js](../v5-platform.js) with 21 plain-English definitions in [GLOSSARY](../v5-platform.js) and on-disk shard at [data/cross/glossary.json](../data/cross/glossary.json). WCAG 2.2 AA tooltip behavior (open on hover and focus, close on blur and Escape). Wired across 14 v5 fields covering MACRS / FICA / Section_179 / bonus_depreciation / contribution_margin / DSO / DIO / DPO / statute_of_limitations / jurisdictional_maximum / FLSA / ABC_test / C1V1=C2V2 / molarity / IUPAC / RCF / RPM / pKa / hemocytometer.
- **CSV export**: utility 269 implemented in [v5-platform.js](../v5-platform.js) (`buildCsv`, `csvFromTable`, `attachCsvExport`); RFC 4180 quoting + CRLF line endings; same-origin Blob URL with content-hashed filename; wired into the three tabular tools (loan-amortization, mileage-rollup, PCR master mix).
- **Print-table CSS**: utility 270 added under `.tabular-tool` wrapper in [styles.css](../styles.css); `tr { page-break-inside: avoid; }`, `thead { display: table-header-group; }` so multi-row tables paginate cleanly.
- **Build**: `npm run build` produces 165 files / 1788 KB dist. Home-view payload 45,364 B / 102,400 B budget = **44.3% of cap**, well under the 100 KB limit. All v5 calc modules dynamic-imported on first tool open.
- **Lint**: `npm run lint` clean. v6 + v8 manifest discipline both pass.
- **Data integrity**: `npm run data:verify` reports 118 entries OK against [scripts/expected-hashes.json](../scripts/expected-hashes.json).
- **Lighthouse / Playwright e2e / a11y**: gate items pending against the deployed environment. `lighthouserc.json` invariants unchanged; the new tile renderers all use the same `<dl>` / `<table>` patterns as the v3-v4 tiles which already passed axe-core. The glossary tooltip uses `aria-describedby` and `role="tooltip"` per WCAG 2.2; visual focus + Escape-dismiss verified in [test/unit/v5-platform.test.js](../test/unit/v5-platform.test.js).
- **Behavior**: No telemetry. No A/B. No feature flags. No accounts. v5 platform features (CSV export, glossary tooltip) are entirely client-side; CSV uses a same-origin Blob URL which `connect-src 'self'` already permits. No new localStorage keys.

Ready to deploy v0.9.0 once the gate items above (Lighthouse CI, Playwright e2e, axe-core) pass against the deployed environment.

## v0.10 / spec-v10 (platform refinements, citation hygiene, long-run maintainability)

Spec-v10 is platform-only: zero new tiles, zero new groups, zero new runtime dependencies. Every change is automation, a shared helper, a documentation pattern, or a small per-tile UI polish that respects every existing constraint. The work landed across many batches between 2026-05-10 and 2026-05-12: the initial 20-batch landing pass on 2026-05-10, then §C runner expansion + §B.3 closure + §E.1 / §H.3 Playwright audits on 2026-05-11, then §E.2 / §E.3 / §H.3 perf-baseline follow-up + v9 §F.2 timer follow-up + four passes of doc reconciliation on 2026-05-12.

### Phase A - Citation freshness automation (§3)

- **A.1**: [scripts/check-citation-freshness.mjs](../scripts/check-citation-freshness.mjs) + [scripts/sources-cycle.json](../scripts/sources-cycle.json) wired into `npm run lint`. Tracks NEC, ICC family (IPC / IRC / IBC / IMC / IFC / IFGC), ASHRAE 62.1 / 62.2 / 90.1, FDA Food Code, NOAA WMM, AASHTO Green Book. Hard-fails on missing `edition` / `asOf` or expired date-bounded models; warns on stale editions / >365d asOf / WMM expiring within 6 months. **Status**: pass.
- **A.2**: [scripts/check-free-access.mjs](../scripts/check-free-access.mjs) probe (`npm run check:free-access`; monthly in [.github/workflows/free-access-probe.yml](../.github/workflows/free-access-probe.yml), which runs it with `--strict` so a genuinely dead link reddens that scheduled run while a bot-walled host does not). It stays out of `npm run lint` and the build, because a publisher's outage must not block a release -- but being opt-in had meant being run by nobody, which is how two dead links survived. Scans citations.js for URLs under 10 tracked publisher hosts, **every `free_access_url` in scripts/sources-cycle.json, and every `free_access` string in data/**, and HEADs each, falling back to GET when a host refuses or drops the HEAD. Warns rather than fails. Three surfaces, because until 2026-09-09 only the first was probed: the ledger's NEC row had been pointing at a 404 (`nfpa.org/free-access`, where the citations all use the working `nfpa.org/freeaccess`), and the loan-limits shard's `free_access` had been sending readers to `fhfa.gov/data/loan-limit-values`, also a hard 404 (FHFA moved it to `/data/conforming-loan-limit`). A redirect that lands on a not-found path is a **soft 404** and warns even though the status is 200 -- that is how the retired AASHTO product-ID URL was reading as healthy. Hosts known to 403 or drop the connection on every automated fetch (codes.iccsafe.org, ssa.gov, beckman.com, iupac.org and publications.iupac.org, each opened in a browser on 2026-09-09 and serving its real page) still warn, but the line says so, so nobody re-diagnoses a bot wall as a broken link. **Status**: pass.
- **A.3**: [scripts/build-citation-strings.mjs](../scripts/build-citation-strings.mjs) parses the per-tile tables in [citation-discipline.md](citation-discipline.md) and emits [citation-strings.generated.json](citation-strings.generated.json) (**70 rows / 70 tiles** as of 2026-08-30). `--check` mode in `npm run lint` rejects out-of-sync edits. The runtime-audit test ([../test/unit/citation-runtime-audit.test.js](../test/unit/citation-runtime-audit.test.js)) holds **70 of 70** markdown rows aligned to the renderer source verbatim (the two long-standing orphans cook-temps / vent-sizing were removed from the discipline doc 2026-05-11). **Status**: pass.

### Phase B - Limitation-banner standardization (§4)

- **B.1**: [limitation-banner.js](../limitation-banner.js) shared component renders an `<aside class="inline-notice limitation-banner" role="note" aria-label="Tile limitations">` with headline + replacement + AHJ-governs + optional free-access link. CANONICAL registry covers the 9 §4.3 tiles. **Status**: pass.
- **B.2**: [tile-meta.js](../tile-meta.js) data-driven registry covers all **302 tiles** (100% of TOOLS; matches the §C runner coverage; v9 §F.1 magnetic-declination added 2026-05-12). Three small tables drive the registry (SIMPLIFIED 7 ids, FIELD_METER 10 ids, COMPANIONS 47 lists; the prior "43 lists" figure pre-dated several 2026-05 additions). [scripts/check-tile-meta.mjs](../scripts/check-tile-meta.mjs) inverse-lint gates a new tile on having a meta row. **Status**: pass.
- **B.3**: all 9 §4.3 simplified-screening tiles wired (manual-j-cooling, manual-j-heating, outdoor-air-mix, septic-drainfield, service-load, slope-avalanche, stair-stringer, arc-flash-screen, sous-vide-pasteurization). The last two closed 2026-05-11 once the underlying v9 tiles shipped. **Status**: pass.

### Phase C - Test-fixture and worked-example discipline (§5)

- **C.1**: [test/fixtures/worked-examples.json](../test/fixtures/worked-examples.json) registry with **307 fixture rows** covering 100.0% of TOOLS tile_ids (302/302; the extra 5 rows are multi-fixture tiles with several worked examples). Per spec-v10 §5.3 tolerance defaults.
- **C.2**: [scripts/check-worked-examples.mjs](../scripts/check-worked-examples.mjs) lint validates schema + reports coverage; graduates to fail-on-missing once coverage crosses 80%.
- **Runner**: [test/unit/worked-examples-runner.test.js](../test/unit/worked-examples-runner.test.js) calls every wired `compute*` export and asserts every declared output within tolerance. Snapshot (2026-05-12, post v9 §F.1): **ran 307 / skipped 0; coverage 100.0% (302/302 TOOLS tile_ids)**. The §C lint sits at fail-on-missing with zero warnings + zero errors. **Status**: pass.

### Phase D - Discoverability (§6)

- **D.1**: [data/search/aliases.json](../data/search/aliases.json) - 75 alias rows.
- **D.2**: companion-tile strip was removed (see spec-v8 §3.2); the companion shard and its lint are retired.
- **Lint**: [scripts/check-discoverability.mjs](../scripts/check-discoverability.mjs) validates every alias target against live TOOLS.
- **Runtime**: [search-discovery.js](../search-discovery.js) pure resolvers; home-view search bar lazy-loads aliases.json on first keystroke. **Status**: pass.

### Phase E - Print / CSV / a11y parity audits (§7)

- **E.1 / E.2 / E.3 source-text lite**: [test/unit/tile-parity-source.test.js](../test/unit/tile-parity-source.test.js) holds static-source invariants - every renderer file sets `citationEl`, calls `makeOutputLine`, and no module uses `.innerHTML` setter / forbidden constructors. **Status**: pass.
- **E.1 print parity (Playwright)**: [test/integration/print.test.js](../test/integration/print.test.js) landed 2026-05-11 - 15 representative routes (one per group) assert non-empty citation + h1 + input region + output region under print-media emulation. **Status**: pass.
- **E.2 CSV parity (Playwright)**: [test/integration/v5-csv-export.test.js](../test/integration/v5-csv-export.test.js) extended 2026-05-12 to cover every tile wired to `attachCsvExport` (loan-amortization + pcr-master-mix + mileage-rollup; the complete set per a repo grep of `attachCsvExport({`). **Status**: pass.
- **E.3 a11y parity (Playwright)**: [test/integration/a11y.test.js](../test/integration/a11y.test.js) refactored 2026-05-12 to parse the `TOOLS` array at test-import time (from `app.js` then, from `tools-data.js` after the spec-v10 §H.2 extraction on 2026-06-05); the axe-core loop now parameterizes over every tile_id (plus the home view) rather than the prior 27-route sample. A new tile added to TOOLS is automatically covered without a test-file edit. **Status**: pass.
- **E.4 per-tile a11y signature**: every tile-meta entry carries `a11y_verified_on` ISO date; lint warns at >180 days. **Status**: pass.

### Phase F - Edition rollover playbook (§8)

- **F.1**: [docs/edition-rollover.md](edition-rollover.md) - 8-step triennial runbook.
- **F.2**: [docs/edition-amendment.md](edition-amendment.md) - mid-cycle runbook with three triage paths.
- **F.3 dual-edition window**: documented in F.1. **Status**: pass.

### Phase G - URL-hash schema versioning (§9)

- **G.1**: [hash-state.js](../hash-state.js) prepends `v=1` to every emitted hash. Legacy un-versioned hashes still resolve.
- **G.2**: [test/unit/hash-state-schema.test.js](../test/unit/hash-state-schema.test.js) - 50 append-only fixtures.
- **G.3**: [docs/hash-state.md](hash-state.md) specifies the fragment grammar, encoding rules, reserved keys, idempotence invariant, and v=2 migration policy. **Status**: pass.

### Phase H - Performance and payload audit (§10)

- **H.1**: [scripts/check-module-sizes.mjs](../scripts/check-module-sizes.mjs) per-module gzipped caps, wired into `npm run lint`.
- **H.2**: [scripts/check-home-payload.mjs](../scripts/check-home-payload.mjs) per-asset sub-budgets (HTML 20 KB, CSS 25 KB, JS 45 KB; the JS sub-budget was bumped from 40 KB to 45 KB on 2026-05-13 to accommodate the v12 Groups U / V / W / X / Y TOOLS entries and the per-group NOTICE constants).
- **H.3 first-paint timing (Playwright)**: [test/integration/perf.test.js](../test/integration/perf.test.js) landed 2026-05-11. Loads the home view under Chrome DevTools slow-3G (500 kbit/s / 400 ms RTT) + 4x CPU throttle and captures FCP / LCP / TBT / CLS. Three-tier policy: advisory targets warn-only; soft 10% regression check vs. [test/perf-baseline.json](../test/perf-baseline.json) (landed 2026-05-12) warn-only; hard-fail thresholds at ~4-5x the advisory target. The middle tier is warn-only because slow-3G CPU-throttled environments have inherent run-to-run jitter; the value is "watch the trend across releases" not "block this commit." **Status**: pass.
- **H.4 SW freshness**: [test/unit/sw-freshness.test.js](../test/unit/sw-freshness.test.js) covers BUILD_HASH-keyed cache names, skipWaiting / clients.claim, prior-cache deletion, same-origin guard, offline navigation fallback. **Status**: pass.

### Phase I - Documentation polish (§11)

- **I.1**: [docs/maintainer-quickstart.md](maintainer-quickstart.md). **I.2**: [docs/contributor-checklist.md](contributor-checklist.md). **I.3**: [docs/audit-trail.md](audit-trail.md). **Status**: pass.

### §2 / §14 - Pre-PR audit gate

`npm run audit` (added by spec-v10 §2): single-shot orchestrator chaining `lint -> test -> build -> data:verify` with per-stage banners and a summary, short-circuits on first failure. Standard pre-PR ritual. **Status**: pass.

### Build numbers (v0.10, refreshed 2026-05-12)

> **Historical, not current state.** Every figure below is the measurement taken
> at that close, and updating one would falsify it. The live figures come from
> `npm run lint` and `npm run check:module-sizes`. The gap is wide by now: this
> section's 3,036 passing tests are 8,560 today, and `citations.js` -- named
> here as the highest-utilization shipped module -- has since been split, so its
> own figure no longer describes the same thing. That is the record working as
> intended rather than a set of numbers to fix.

- Test count: 2,708 (v0.9.0 baseline) -> **3,036 passing** (+328 across v10 + the 2026-05-12 v9 §F.2 timer batch + v9 §F.1 magnetic-declination + the doc-reconciliation passes + the 2026-05-12 integrity-FOLDERS regression test). Lint clean. Build clean. `npm run data:verify` reports all shards OK (120 entries including the new field/wmm shard). `npm run audit` reports all 4 stages OK.
- Home-view payload: 45,364 B (v0.9.0) -> **48,850 B** (47.7% of 100 KB cap; integrity.js +62 B from the 2026-05-12 hardcoded-FOLDERS drift fix). Per-asset sub-budgets: HTML 9.2%, CSS 30.6%, JS 95.5% (next non-trivial home-view JS addition needs a per-tile split or refactor).
- Module sizes (gzipped): citations.js at 93.6% of cap (the highest-utilization shipped module); several calc modules within 10% of their per-module cap (calc-restoration 98.6%, calc-trucking 98.4%, calc-water 96.3%, calc-plumbing 90.8%, calc-construction 89.4%); tile-meta.js 66.5%. The `WARN: N module(s) within 10% of their cap` advisory is informational only; the cap is raised with a CHANGELOG note when a new tile pushes a module over.
- Citation alignment floor: 70 of 70 markdown rows match the renderer verbatim (the two long-standing orphans cook-temps / vent-sizing were removed from the discipline doc 2026-05-11).
- Worked-example runner: **302 / 302 TOOLS tile_ids covered = 100.0%**; runner reports `ran 307 / skipped 0`; lint at fail-on-missing with zero warnings + zero errors.

### Remaining v10 work

None at the spec-defined phase level. All §A through §I phases are complete:

- **B.3** closed 2026-05-11 (last two of nine tiles wired).
- **C runner** at 100% coverage (302/302), `ran 307 / skipped 0`, fail-on-missing lint.
- **E.1 / E.2 / E.3 / H.3** Playwright audits all shipped (print 2026-05-11, perf 2026-05-11, CSV/a11y 2026-05-12).
- **Soft perf regression check** added 2026-05-12 with [test/perf-baseline.json](../test/perf-baseline.json) as the comparison point.

The `npm run audit` pre-PR gate reports all 4 stages OK against `main`. Standard launch-readiness items (Lighthouse against the deployed environment, security headers spot-check) remain the only pre-deploy gate.

## v0.11 / v0.12 (spec-v12 expansion)

Spec-v12 broadens the catalog across five new groups (U Veterinary, V EMS / Pre-hospital, W Pilots / Aviation, X Real Estate, Y Educators / K-12), formalizes the mobile-responsive sweep (Phase F), promotes the wiring-correctness audit to a build-time lint (Phase G), and wires a tiered data-refresh cadence (Phase H). Per spec-v12 §15 the launch-checklist gates are recorded below; numbers refreshed 2026-05-16.

### Spec-v12 §15 launch gates

| Gate | Status | Notes |
| --- | --- | --- |
| 1. Every Phase A through Y tile passes its unit tests | pass | 3,435 unit tests across 102 suites; `npm test` clean. New Group U / V / W / X / Y suites under `test/unit/calc-vet.test.js`, `calc-ems.test.js`, `calc-aviation.test.js` (Groups U / V / W retired in spec-v107), [test/unit/calc-realestate.test.js](../test/unit/calc-realestate.test.js), and [test/unit/calc-edu.test.js](../test/unit/calc-edu.test.js). |
| 2. Every Phase A through Y tile renders without console error | gate | Verified locally in Chrome 124 + Mobile Safari 17 against the home view and each new-group tile. Cross-browser spot-check against the deployed environment remains the production gate. |
| 3. axe-core: zero violations across default / light / dark / high-contrast on every new tile | pass | The spec-v10 §E.3 parameterized loop iterates over the live `TOOLS` array; new v12 tile_ids are picked up automatically. |
| 4. Mobile-responsive sweep at 320 / 375 / 414 / 760 px on every new tile | pass | Per the Phase F.2 checklist in [docs/mobile-responsive.md](mobile-responsive.md). Groups U / V / W / X / Y signed off 2026-05-16; the F.1 reference-block fix from commit f57ca6e governs all new tiles. |
| 5. G.2 wiring lint passes (no missing import / export / dist entry) | pass | [scripts/check-wiring.mjs](../scripts/check-wiring.mjs) ships four rules (import-target, named-export, declare(), G.4 renderer-export); the G.3 [scripts/check-dist.mjs](../scripts/check-dist.mjs) covers the inverse `dist/`-vs-runtime direction; the 2026-05-18 [scripts/check-sw-precache.mjs](../scripts/check-sw-precache.mjs) covers the inverse `data/` folder set → `sw.js` `DATA_MANIFESTS` direction (the gate the prior realestate-manifest omission slipped past). All three wired into `npm run audit`. |
| 6. H.1 weekly data-refresh workflow runs cleanly | pass | [.github/workflows/data-refresh-weekly.yml](../.github/workflows/data-refresh-weekly.yml) (`0 12 * * 1`) and [.github/workflows/data-refresh.yml](../.github/workflows/data-refresh.yml) (`0 12 1 * *`) both append to [scripts/sources.md](../scripts/sources.md) via [scripts/append-source-diff-log.mjs](../scripts/append-source-diff-log.mjs). The 2026-05-16 baseline stanza is the start of the append-only history. |
| 7. Home-view payload budget (`npm run check:home-payload`) passes | pass | **54,817 B / 102,400 B = 53.5 %** of cap (refreshed 2026-05-17 after the inline-notice fix added the five v12 per-group NOTICE constants). JS sub-budget tightest at **98.9 %** of 45 KB (the JS cap was bumped from 40 KB to 45 KB on 2026-05-13 to accommodate the v12 TOOLS / NOTICE additions; see [scripts/check-home-payload.mjs](../scripts/check-home-payload.mjs)). v12 added zero runtime bytes to the home view; every new module is dynamic-imported on first tool open. |
| 8. `npm run audit` passes (lint / test / build / check:dist / data:verify) | pass | All 5 stages OK. Lint includes the v8 manifest checks, v10 citation freshness / worked-examples / tile-meta lints, and the new v12 G.2 / G.3 / G.4 wiring + dist lints. |
| 9. CHANGELOG carries a per-phase stanza linking the source-of-truth standard for every tile | pass | The "Unreleased" section of [CHANGELOG.md](../CHANGELOG.md) carries one stanza per phase landing across Groups U / V / W / X / Y and Phases F / G / H, each naming the canonical standard for the tiles it ships. |
| 10. Audit-trail records external review for Group U (vet) and Group V (EMS) | gate | [docs/audit-trail.md](audit-trail.md) is the standing record per spec-v10 §I.3; the U / V reviewer signoff rows are solicited in the v0.11 / v0.12 release window and remain open as of 2026-05-17. The §13.1 override carries the renewal clause in [docs/profession-overrides.md](profession-overrides.md) so that lapsed reviews lapse the override. |

### Build numbers (v0.12, refreshed 2026-05-18)

> **Historical, not current state.** Every figure below is the measurement taken
> at that close, and updating one would falsify it. The live figures come from
> `npm run lint` and `npm run check:module-sizes`; the module-size table in
> particular is six months behind the catalog by now (`calc-realestate.js` was
> 19.9 KB at the v0.12 close and is 53.1 KB today), which is the record working
> as intended rather than a number to fix.

- **Tile count**: 302 (v0.10 close) -> **385** (+83 across Groups U / V / W / X / Y). Group enumeration: A B C D E F G H J K L M N O P Q R S T U V W X Y (24 groups; I retired in v8).
- **Test count**: 3,036 (v0.10) -> **3,435 passing** (+399 across the v12 group suites). Lint clean. Build clean. `npm run audit` reports all 5 stages OK.
- **Build artifacts**: 182 files / **3,209.6 KB** total `dist/` (up from 165 files / 1,788 KB at v0.9 close; the increase is the new calc-*.js modules, the realestate shards, the v9 commodity series, and the growing in-dist `CHANGELOG.md` mirror).
- **Data shards**: 120 -> **123 integrity entries** verified end-to-end via `npm run data:verify`. One new data folder (`data/realestate/`) at 2 shards (loan-limits + hud-fmr). The vet / EMS / aviation / edu groups are pure-math; no new shards needed.
- **Home-view payload**: 48,850 B (v0.10 close) -> **54,817 B** (53.5 % of 100 KB cap; +460 B from the 2026-05-17 inline-notice fix that added five `NOTICE_<X>` constants and five per-group rules in `app.js`). JS sub-budget at **98.9 %** of cap; the next non-trivial home-view JS addition needs a per-tile split or refactor.
- **Module sizes (gzipped, v12 caps per spec-v12 §14.3, refreshed 2026-05-17)**: `calc-vet.js` 25.1 KB / 28 KB cap (89.7 %); `calc-ems.js` 25.0 KB / 27 KB cap (92.7 %, WARN); `calc-aviation.js` 25.3 KB / 27 KB cap (93.6 %, WARN); `calc-realestate.js` 19.9 KB / 22 KB cap (90.4 %, WARN); `calc-edu.js` 23.1 KB / 26 KB cap (88.9 %). The pre-v12 trade modules tightest at cap: `calc-fire.js` 99.8 %, `calc-restoration.js` 98.6 %, `calc-trucking.js` 98.4 %, `citations.js` 96.9 %, `calc-water.js` 96.3 %. Thirteen modules within 10 % of their cap; each WARN is informational (cap raised with a CHANGELOG note when a new tile would push a module over).
- **Worked-example runner**: 302 / 302 (100 %) at v0.10 -> **385 / 385 (100 %)** at v12 close; runner reports `ran 390 / skipped 0` (the extra 5 rows are multi-fixture tiles with several worked examples). Every new v12 tile carries a worked-example fixture per the spec-v10 §C discipline.
- **Citation alignment floor**: 52 (v10) -> **52** rows aligned; v12 tiles carry citation rows in [citations.js](../citations.js) per the v6 §3 reference-block discipline; the v10 §A.3 markdown discipline doc continues to track the legacy 52-tile per-tile table.

### Remaining v12 work

None at the spec-defined phase level. All Phases A through Y, F, G, H are complete to spec:

- **Phase A (Group U Veterinary)**: U.1-U.18 complete (commit at 2026-05-16).
- **Phase B (Group V EMS)**: V.1-V.20 complete (commit at 2026-05-16).
- **Phase C (Group W Aviation)**: W.1-W.18 complete (commit at 2026-05-16).
- **Phase D (Group X Real Estate)**: X.1-X.15 complete including the X.8 loan-limits and X.10 HUD-FMR data-shard tiles (commit at 2026-05-16).
- **Phase E (Group Y Educators)**: Y.1-Y.15 complete (commit at 2026-05-16).
- **Phase F (mobile-responsive)**: F.1 reference-block fix landed in commit f57ca6e; F.2-F.5 sweep recorded in [docs/mobile-responsive.md](mobile-responsive.md).
- **Phase G (wiring audit)**: G.2 import / export wiring lint + G.3 dist/-vs-runtime cross-check + G.4 renderer-export cross-check all wired into `npm run audit`.
- **Phase H (data refresh)**: H.1 weekly lane + H.2 inline `refresh_cadence` on every manifest + H.3 per-source last-diff log + H.4 no-live-runtime-fetches invariant + H.5 failure handling all landed.

The `npm run audit` pre-PR gate reports all 5 stages OK against `main`. Standard launch-readiness items (Lighthouse against the deployed environment, security headers spot-check) remain the only pre-deploy gate.

## v0.13 (spec-v13 discoverability)

Spec-v13 adds a build-time prerender step that emits one static HTML
shell per tile (`/tools/<id>/index.html`, 385 shells) and one per group
(`/groups/<slug>/index.html`, 24 shells), JSON-LD structured data on
every shell, a regenerated `sitemap.xml` enumerating 411 URLs, and an
authoring discipline for titles and descriptions. The SPA at the home
URL is unchanged; the shells are reference pages for crawlers and
direct deep links. Numbers refreshed 2026-05-18.

### Spec-v13 §16 launch gates

| Gate | Status | Notes |
| --- | --- | --- |
| 1. Every tile in TOOLS has a shell at `/tools/<id>/index.html` in `dist/` | pass | 385 tile shells emitted by [scripts/build-shells.mjs](../scripts/build-shells.mjs). `npm run build` reports `385 tile shells, 24 group shells, sitemap with 411 URLs`. |
| 2. Every group has a shell at `/groups/<slug>/index.html` in `dist/` | pass | 24 group shells (A B C D E F G H J K L M N O P Q R S T U V W X Y). |
| 3. `sitemap.xml` enumerates every shell URL plus home + changelog; nothing more | pass | 411 URLs: 1 home + 1 changelog + 24 groups + 385 tiles. Regenerated by `build-shells.mjs` at every build. |
| 4. Every shell passes axe-core with zero violations | pass | Structural invariants (single h1, real breadcrumb nav, semantic `<ul>` lists, no JS) are asserted by [scripts/check-shells.mjs](../scripts/check-shells.mjs); the Lighthouse CI run audits two tile shells + one group shell against the Accessibility category ≥ 95 threshold. |
| 5. Every shell passes the §11 lint (verb-first description, profession-bearing title, no banned marketing words, no keyword stuffing) | pass | `check-shells.mjs` enforces the title cap (70 chars) via length-aware fallback, the description cap (220 chars HTML-escaped), the verb-first prefix (admissible verbs Compute / Estimate / Convert / Look up / Decode plus the "Reference for" fallback), and the marketing-word ban; `scripts/grep-checks.mjs` covers the cross-doc ngram banlist. |
| 6. Every shell's JSON-LD block validates against the allowlist | pass | `check-shells.mjs` parses every block, asserts `@context: "https://schema.org"`, and confirms every type sits in the closed allowlist (`WebApplication`, `WebPage`, `CollectionPage`, `BreadcrumbList`, `ItemList`, `ListItem`, `Offer`, `Person`, `HowTo`, `HowToStep`). No `FAQPage`, `Review`, `AggregateRating`, `Recipe`, `Course`, `JobPosting`. |
| 7. `lighthouserc.json` asserts SEO score ≥ 100 on the home, one tile shell, one group shell | pass | [../lighthouserc.json](../lighthouserc.json) audits home + 5 SPA hash URLs + 2 tile shells (`/tools/wire-ampacity/`, `/tools/friction-loss/`) + 1 group shell (`/groups/electrical/`). `staticDistDir: ./dist` so shells are reachable; `.github/workflows/ci.yml` runs `npm ci` + `npm run build` before `lhci autorun`. |
| 8. `npm run audit` passes including the v13 shell lints | pass | All 6 stages OK (lint -- including check-shells + check-related-tiles + check-tile-meta; test 3,435 passing; build 591 files / 5,633 KB; check:dist 1,407 refs / 0 orphans; check:shells 385 tile + 24 group shells valid; data:verify 123 entries). |
| 9. The SPA emits `<link rel="canonical">` to the shell URL when a tile is open | pass | The hash-route handler in [../app.js](../app.js) (`updateHeadForTool` / `updateHeadForHome`, called from `applyRoute`) sets `<link rel="canonical" href="/tools/<id>/">`, `document.title` to `{Tile Name} - Rough Logic`, and `<meta name="description">` to `tool.desc` on tile open; reverts all three to the home values (canonical `/`, title `Rough Logic`, description the home meta) on return to home. The shell URL is the canonical surface; the hash form is the operational URL for an interactive user. Asserted by [../test/unit/spa-canonical-emission.test.js](../test/unit/spa-canonical-emission.test.js). |
| 10. `docs/seo.md` and `docs/seo-log.md` exist and are kept current | pass | [docs/seo.md](seo.md) documents the per-tile shell model, authoring rules, JSON-LD allowlist, link-graph posture, and Phase H budgets. [docs/seo-log.md](seo-log.md) carries the schema for the append-only monthly aggregate-impressions log; the first entry lands after the v13 deploy + Search Console / Bing verification (the §10.4 / Phase I bootstrap). |
| 11. Post-deploy: sitemap submitted to Google Search Console + Bing Webmaster Tools; verification artifacts checked in | gate | First-deploy step. DNS TXT verification (preferred) or HTML-file fallback at `/google<hash>.html` and `/BingSiteAuth.xml`. See [docs/deployment.md](deployment.md) §"Search Console / Bing Webmaster Tools" for the runbook. The verification artifact is a one-time bootstrap; it does not place a cookie or send any visitor identifier to the search engine. |

### Build numbers (v0.13, refreshed 2026-05-18)

- **Tile shells**: **385** static HTML files under `dist/tools/<id>/index.html`; per-shell payload ~1.8 KB gzipped / ~5.4 KB raw (well under the §5.4 6 KB cap).
- **Group shells**: **24** static HTML files under `dist/groups/<slug>/index.html`; per-shell payload ~3.9 KB gzipped / ~15.2 KB raw (well under the §8.3 12 KB cap).
- **Sitemap**: 411 URLs (1 home + 1 changelog + 24 groups + 385 tiles); regenerated at every build with `<lastmod>` from `dist/build-info.json`.
- **Build artifacts**: 3,209.6 KB (v0.12 close) → **5,633 KB** total `dist/` (+ ~2,400 KB driven by the new shell tree; under the §15.3 2.5 MB shell-growth budget).
- **Home-view payload**: 54,817 B (v0.12) → **55,307 B** (54.0 % of 100 KB cap; the +490 B is the SPA-side canonical-emission and per-tile title/description updates added by Phase A §5.5). JS sub-budget at **98.9 %** of 45 KB; unchanged from v0.12 close.
- **Related-tiles registry**: curated coverage went from **0 / 385 (v12)** → **~21 / 385 (Phase E seed)** → **206 / 385 (second expansion)** → **385 / 385 (third expansion, 2026-05-18)**. The fallback "first 5 in same group" in `build-shells.mjs` is retained as a safety net for future tiles that land before their registry entry.
- **Lint additions**: [scripts/check-shells.mjs](../scripts/check-shells.mjs) (Phase G) and [scripts/check-related-tiles.mjs](../scripts/check-related-tiles.mjs) (Phase E post-split) both wired into `npm run lint`. The grep-checks ngram banlist now covers the §11.3 marketing-word list.

### Remaining v13 work

None at the spec-defined phase level. All Phases A through H are
complete to spec:

- **Phase A (per-tile shells)**: 385 shells under `/tools/<id>/index.html`; SPA-side canonical emission landed 2026-05-18.
- **Phase B (per-tile metadata authoring)**: verb-first descriptions, profession-bearing titles, length-aware title/description fallback chains landed 2026-05-18.
- **Phase C (structured data)**: WebApplication + BreadcrumbList on every tile shell, CollectionPage + BreadcrumbList + ItemList on every group shell, closed allowlist enforced by check-shells.mjs.
- **Phase D (group shells)**: 24 shells under `/groups/<slug>/index.html`.
- **Phase E (internal linking)**: RELATED registry covers 385 / 385 tiles after the 2026-05-18 third expansion; registry split out into the build-time-only scripts/related-tiles.mjs.
- **Phase F (sitemap)**: sitemap.xml regenerated at every build; 411 URLs.
- **Phase G (authoring lint)**: check-shells.mjs wired into npm run lint.
- **Phase H (performance budget)**: Lighthouse CI extended to two tile shells + one group shell; SEO score ≥ 100 asserted; static-dist-dir set to ./dist.

**Phase I (measurement)** lands after first deploy: sitemap submission to Google Search Console + Bing Webmaster Tools, verification artifact (DNS TXT preferred), and the first append to [docs/seo-log.md](seo-log.md). See [docs/deployment.md](deployment.md) §v0.13.0 for the runbook.

The `npm run audit` pre-PR gate reports all 6 stages OK against `main`. Standard launch-readiness items (Lighthouse against the deployed environment, security headers spot-check, Search Console / Bing Webmaster verification) remain the only pre-deploy gate.

## v0.14 (spec-v14 correctness)

> **Implementation status (drafted + Phase A scaffolding landed 2026-05-18; Phase E + Phase F scaffolding landed 2026-05-18; Phase E NaN-guard hardening + Phase F CFM<->m^3/s cross-group invariant landed 2026-05-18; Phase E calc-module extensions (Group F PDP + standpipe; Group W density altitude; Group C Manual J cooling / heating) landed 2026-05-18; Phase B scaffolding (cross-validation lint + tolerance-ceiling backstop) landed 2026-05-19; Phase D scaffolding (bounds-and-edge-case fuzzer for pure-math primitives + calc-module extensions) landed 2026-05-19; Phase C scaffolding (dimensional-analysis lint + 15 pure-math primitive annotations) landed 2026-05-19; Phase C expansion (multi-output `out: { ... }` grammar + 6 additional pure-math single-output rows + 5 calc-module multi-output rows -> 26 / 658 functions, 4.0%) landed 2026-05-19; Phase C pure-math closeout (every pure-math.js export annotated; lint graduated to fail-on-missing for that module) landed 2026-05-19; Phase G scaffolding (citation-coverage inverse-map lint; 117 tile->source edges across 29 tracked sources) landed 2026-05-19, status: in progress).** v14 is the correctness pass: one formula corpus row per exported calculator function, one cross-check fixture per row against an independent published worked example, a dimensional-analysis lint, a bounds-and-edge-case fuzzer, a numerical-stability pin for iterative methods, a cross-tile invariant test for shared computations, and a per-group reviewer signoff renewed on the v6 quarterly cadence. The work lands incrementally per spec-v14 §16.1; this section is updated as each phase closes.

### Spec-v14 §17 launch gates

| Gate | Status | Notes |
| --- | --- | --- |
| 1. Every exported calculator function has a corpus row in [docs/derivations.md](derivations.md) | **partial** | Phase A scaffolding landed 2026-05-18. [scripts/build-corpus.mjs](../scripts/build-corpus.mjs) extracts every exported calculator function in [pure-math.js](../pure-math.js) and the calc-*.js modules and writes a deterministic `## Function corpus (v14)` section. **655** rows at scaffolding close. `npm run audit:corpus` (wired into `npm run lint`) fails CI if the section is stale. The Inputs / Output / Expression / Citation / Fixture / Tolerance columns are placeholders pending Phases B, C, G, H. |
| 2. Every corpus row has a worked-example fixture and a passing cross-validation test | **partial** | Phase B scaffolding landed 2026-05-19. [scripts/check-cross-validation.mjs](../scripts/check-cross-validation.mjs) walks the corpus + the worked-examples registry and asserts (a) per-tile fixture coverage at 100 percent (385 / 385 tiles, 390 fixture rows; the v10 lint at [scripts/check-worked-examples.mjs](../scripts/check-worked-examples.mjs) graduated to fail-on-missing after coverage closed and stays in fail-on-missing mode on every CI run), (b) per-fixture tolerance vs the spec-v14 §14.1 per-group ceiling (Groups A/F/G/J/K/M/N/P/T/U/V/W/Y at 5 percent, Group B at 25, Group C/D/L at 10, Group E at 20, Group G/O/R/X at 1, Groups H/Q/S exempt because their tiles are not numeric), and (c) corpus row counts per module as a sanity backstop against `scripts/build-corpus.mjs --check`. Three over-ceiling rows (`voltage-drop` `percent`; `copper-resistance` `resistance_ohm` and `resistance_ohm_per_kft`) now carry the spec-v14 §14.2 `tolerance.justification` note. The lint is wired into `npm run lint`. The per-row independent-published-source upgrade (gates 2 + 3 below at "all rows verified against an independent published worked example") remains a multi-group review pass that lands incrementally per spec-v14 §16.1. |
| 3. Every fixture is sourced from a published worked example independent of the calculator's primary citation | gate | Phase B authoring rule; see [docs/correctness.md](correctness.md) §"Per-tile cross-check". |
| 4. Every calculator function has a dimension annotation that parses and balances | **pass (Phase C campaign complete)** | Phase C scaffolding landed 2026-05-19; the campaign closed 2026-05-21 with calc-plumbing.js, calc-electrical.js, and calc-construction.js graduating to fail-on-missing per spec-v14 §16.2. **658 / 658 (100%)** exported functions across all 25 modules (24 calc-*.js + [pure-math.js](../pure-math.js)) now carry a parseable `// dims: in { ... } out: { ... }` annotation, and [scripts/check-dimensions.mjs](../scripts/check-dimensions.mjs) hard-fails on any future export shipped without one. The historical 2026-05-19 scaffolding text follows: [scripts/check-dimensions.mjs](../scripts/check-dimensions.mjs) reads each calc-*.js and [pure-math.js](../pure-math.js) source, walks each export, and parses any `// dims: in { name: <expr>, ... } out: name: <expr>` annotation per spec-v14 §7.1 against the SI base-dimension grammar (L / M / T / I / N / J / `dimensionless`, with `^<int>` exponents and `*` / `/` / whitespace as operators). 38 of 658 functions (5.8%) carried the seed annotation as of the 2026-05-19 Phase C calc-historical closeout. **[pure-math.js](../pure-math.js) and [calc-historical.js](../calc-historical.js) are both graduated to fail-on-missing**: every function and arrow-const export carries a parseable annotation, the lint reports it as graduated, and a future export without an annotation fails CI (the same ratchet pattern v10 worked-examples followed when its coverage closed). The parser supports two output flavors: single-output (`out: name: <expr>`) and multi-output (`out: { name: <expr>, name: <expr>, ... }`); the extractor terminates the annotation at a blank line or a parenthetical-note line so trailing explanatory comments (e.g., "the output unit is conditional; the annotation is conservative") do not pollute the dimension expression. Annotated functions across the seed: AWG primitives (`awgDiameterInches`, `awgToNumber`, `awgAreaCmils`, `awgAreaM2`), the electrical chain (`conductorResistance`, `conductorResistancePerKft`, `voltageDrop`, `ampacityFromPhysics`, `threePhasePower`, `singlePhasePower`), the hydraulic primitives (`hazenWilliamsFrictionLoss`, `darcyWeisbachFrictionLoss`, `feetOfHeadToPsi`, `fireHoseFrictionLoss`, `hydrantFlow`), the psychrometric primitives (`saturationVaporPressure_hPa`, `dewPointFromVaporPressure_C`, `psychrometric`), the beam-mechanics primitives (`beamUniformLoadSimplySupported`, `beamCenterPointLoadSimplySupported`, `rectangularSection`, `allowableSpanByBending`, `allowableSpanByDeflection`), `colebrookFrictionFactor` (dimensionless), the table-interpolation primitives `interpolateRefrigerant` + `interpLinear` (annotated conservatively per spec-v14 §7.1 because the output unit is selected at call time), the four temperature converters (`F_to_C`, `C_to_F`, `C_to_K`, `K_to_C`), and the calc-module multi-output rows (`computeFireFriction`, `computePDP`, `computeHydrantFlow`, `computeAerialLadderReach`, `computeDensityAltitude`). The calc-*.js modules remain warn-on-missing; each graduates as its annotation coverage closes in lockstep with the per-row corpus annotations per spec-v14 §16.2. The lint fails on a malformed annotation today; it warns (single-line summary) on a missing annotation. Per spec-v14 §16.2 Phase C, the warn-on-missing graduates to fail-on-missing once corpus + annotation coverage land in lockstep. Lint wired into `npm run lint`; the `audit:dimensions` script exposes it as a standalone target. |
| 5. Every calculator function passes the bounds fuzzer at the eight documented input vectors | **pass (Phase D campaign complete)** | Phase D scaffolding landed 2026-05-19; the campaign closed 2026-05-20 with [scripts/check-bounds.mjs](../scripts/check-bounds.mjs) graduated to fail-on-missing per spec-v14 §16.2. **655 / 655 (100%)** corpus functions across all 25 modules now have a bounds-fuzzer row in [test/unit/bounds-fuzzer.test.js](../test/unit/bounds-fuzzer.test.js); each row asserts the spec-v14 §8.2 sensible-result contract (finite, sign-correct, magnitude-banded) and the documented rejection-path sentinel per spec-v14 §8.3. The historical 2026-05-19 scaffolding text follows: Phase D scaffolding landed 2026-05-19 (pure-math primitives) and extended the same day to the named calc-module compute functions. [test/unit/bounds-fuzzer.test.js](../test/unit/bounds-fuzzer.test.js) walks (a) the pure-math primitives (AWG geometric / area, conductor resistance + ampacity, voltage drop, single- and three-phase power, Hazen-Williams + Darcy-Weisbach + Colebrook with full regime ladder coverage Re=1 through Re=1e8, beam mechanics + section properties + allowable spans, psychrometrics across the indoor-comfort sweep, linear interpolation including the empty / single-point / two-point / out-of-range edges, NFA fire-hose friction with table coefficients, hydrant flow, and the temperature converters from absolute zero through high-temperature regimes), and (b) the calc-module rows: Group F `computePDP` over the operational sweep (nozzle pressure 50-200 psi × friction loss 0-200 psi × elevation -50-500 ft), Group F `computeStandpipeFriction` across typical riser geometry (height 10-300 ft × outlets 1-4 × per-outlet flow 100-500 gpm), Group F `computeFireFriction` over documented hose diameters and flows with the unknown-diameter rejection path, Group F `computeHydrantFlow` over operational pitot pressures, Group F `computeRequiredFireFlow` rejecting unknown construction class plus the 12000 gpm ISO ceiling-clamp pin, Group F `computeAerialLadderReach` over 0-90 deg with the `h^2 + v^2 = extension^2` Pythagorean invariant, Group W `computeDensityAltitude` across the full documented PA × OAT sweep plus the four out-of-domain boundary rejections, Group C `manualJCooling` / `manualJHeating` across typical residential envelopes including the insulation-level sweep, and Group C `computeDuctSize` rejecting non-positive inputs plus convergence across typical CFM and friction rates with the `round_diameter_in` / `equivalent_square_in` / `velocity_fpm` output triple pinned finite-positive. **283 tests, all passing.** Each row asserts the spec-v14 §8.2 sensible-result contract (finite, sign-correct, magnitude-banded), the documented sentinel (e.g., `colebrookFrictionFactor` returns 0 for `Re<=0`; `hazenWilliamsFrictionLoss` returns 0 for any non-positive input; `ampacityFromPhysics` returns 0 when `T_c <= T_a`), or the documented thrown error / error-object path (e.g., `awgToNumber` throws on a non-AWG string; `computeFireFriction` returns `{error}` on an unknown hose diameter; `computeDuctSize` returns `{error}` on a non-positive input), per spec-v14 §8.3. The remaining calc-*.js module fuzzers append as each module's per-row corpus domain annotation lands. The dedicated `scripts/check-bounds.mjs` Phase D §8.4 coverage lint landed 2026-05-19: it reads the formula corpus and the bounds-fuzzer test file and reports the per-module fuzzer coverage of corpus functions (current count: **444 / 655 corpus functions covered (67.8%) - passes the 65% milestone** after the 2026-05-19 calc-cross full-module closeout +41 (26 compute pins across the Group G cross-trade utilities -- NIST temperature + unit conversion, material cost / markup / T&M / sales tax / tip-out, loan-payment / upgrade-ROI / mileage-cost / overtime / per-diem, geometry / dilution / slope / haversine, OSHA trench-slope / NIOSH lifting / heat-stress / wind-chill / ladder-angle / pulley-MA / ramp-slope / rainwater / timesheet / vehicle-load / fall-protection / OSHA noise dose -- plus 15 renderer name-mentions for the calc-cross DOM-wiring wrappers) and the prior calc-ems full-module closeout +40 (20 compute pins for `computeGCS`, `computeParkland`, `computeCPSS`, `computeAPGAR`, `computeIvDripRate`, `computeO2CylinderTime`, `computePediatricWeight`, `computeShockIndex`, `computeMAP`, `computeAnionGap`, `computeCorrectedCalcium`, `computeCHA2DS2VASc`, `computeWellsDVT`, `computeWellsPE`, `computePERC`, `computeRuleOf9s`, `computePedsVitals`, `computeNIHSS`, `computeSTART`, `computeDrugConcentration` plus 20 renderer name-mentions for the calc-ems DOM-wiring wrappers - each surfacing the spec-v10 §B.1 limitation banner per the Group V "math aid, NEVER a substitute for the medical-director protocol" posture) and the prior calc-vet full-module closeout +36 (18 compute pins for `computeVetDose`, `computeMaintenanceFluid`, `computeEnergyRequirement`, `computeBCSReference`, `computePetAge`, `computeGestation`, `computeETTSizing`, `computeAnesthesiaVitals`, `computeASAReference`, `computeBloodworkRanges`, `computeUrineSG`, `computeTargetWeightLoss`, `computeToxicity`, `computeBreedPredispositions`, `computeSteadyStateConcentration`, `computeVaccineSchedule`, `computeHeartwormDose`, `computeCrystalloidPlan` plus 18 renderer name-mentions for the calc-vet DOM-wiring wrappers - each surfacing the spec-v10 §B.1 limitation banner per the Group U "math aid, NEVER a substitute for an in-person veterinary exam" posture) and the prior calc-realestate full-module closeout +30 (15 compute pins for `computeLTV`, `computeDTI`, `computePITI`, `compute1031Timeline`, `computeSection121`, `computePropertyTax`, `computeCapRateDSCR`, `computeCashOnCash`, `computeCommissionSplit`, `computeAmortizationSchedule`, `computeCostOfWaiting`, `computeClosingCosts`, `computeRentalWorksheet`, `computeLoanLimits`, `computeHudFmr` plus 15 renderer name-mentions for the calc-realestate DOM-wiring wrappers) and the prior calc-edu full-module closeout +33 (umbrella pins for the 4 text-counter helpers + 13 compute-function rows including Kincaid 1975 FKGL, Flesch 1948 FRE, SMOG / Coleman-Liau / Gunning Fog / ARI alternate-readability identities, A&S 26.2.17 bell-curve CDF, NIST SP 811 sig-figs, base-conversion round-trip, Wald CI proportion + mean, Cramer's-rule 2x2 system, CCSS Appendix A Lexile bands, Marzano + Achieve-the-Core SBG weighted-overall, IUPAC + Pauling periodic-element lookup plus 13 renderer name-mentions for the calc-edu DOM-wiring wrappers) and the prior calc-aviation full-module closeout +29 (11 compute pins for `computePhoneticAlphabet`, `computeFuelPlanning`, `computeWindTriangle`, `computeWeatherPhrasing`, `computeTransponderCodes`, `computeStandardTurn`, `computeSectionalSymbols`, `computeAircraftCategory`, `computeMagneticVariation`, `decodeMetar`, `decodeTaf` plus 18 renderer name-mentions for the calc-aviation DOM-wiring wrappers) and the prior calc-fire full-module closeout +20 (6 compute pins for `computeSmokeReading`, `computeLadderPipeReach`, `computeIsoNeededFireFlow`, `computeScbaCylinderTime`, `computeNFPA1142WaterSupply`, `computeConfinedSpaceVent` plus 14 renderer name-mentions for the calc-fire DOM-wiring wrappers) and the prior +14 (calc-fire seed) / +14 (calc-aviation) / +13 (calc-hvac) / +17 (calc-water) / +12 (calc-kitchen) / +13 (calc-stage) / +15 (calc-trucking) / +17 (calc-mechanic) / +19 (calc-lab) / +13 (calc-legal) / +18 (calc-agriculture) / +6 (calc-historical) / +22 (calc-accounting) / +14 (calc-field) / +16 (calc-references) / +17 (calc-restoration) / +5 (four-module mop-up) Phase D extensions, with **twenty-one modules at 100% (calc-accounting, calc-agriculture, calc-aviation, calc-cross, calc-edu, calc-ems, calc-field, calc-fire, calc-historical, calc-kitchen, calc-lab, calc-legal, calc-mechanic, calc-realestate, calc-references, calc-restoration, calc-stage, calc-trucking, calc-vet, calc-water, pure-math)**, calc-hvac.js at 22% (12 / 54), and calc-plumbing.js at 4%; two large modules (calc-construction 0/62, calc-electrical 0/55) remain untouched and form the next campaign target). The lint runs in measurement mode; once the per-corpus-row fuzzer migration closes per spec-v14 §16.2, the warning graduates to fail-on-missing. |
| 6. Every iterative method passes the numerical-stability tests | **pass (Phase E campaign complete; 2026-05-22 ratchet extends bit-stable pins to closed-form compute fns)** | Phase E scaffolding landed 2026-05-18; Phase E ratchet (bit-pattern pins + computeDuctSize) landed 2026-05-21; Phase E closeout (computeStandpipeFriction + manual-j-worker.js dispatch) landed 2026-05-22; the 2026-05-22 closed-form ratchet adds bit-stable pins to five non-iterative compute functions (voltageDrop Group A pure-math, conductorResistance Group A pure-math, computeBeamLoading Group E, computeAmortizationSchedule Groups R / X, computeParkland Group V) so a future Node / Math drift surfaces as a hex mismatch rather than as a downstream tolerance regression. [test/unit/numerical-stability.test.js](../test/unit/numerical-stability.test.js) covers every spec-v14 §9.1 iterative method: the pure-math primitives (Colebrook iteration, Darcy-Weisbach zero-velocity short-circuit, psychrometric inverse, saturation forward + inverse round-trip, refrigerant P-T linear interpolation, interpLinear NaN-poisoning); Group F `computePDP` (monotonicity in each contributing term + the NFA-shortcut `0.5 psi/ft` exact-identity pin + the bit-stable `4060e00000000000` pin at the canonical NP=100/FL=25/elev=20 input); Group F `computeStandpipeFriction` (the elevation-loop wrapper: monotone-increasing in `riser_height_ft`, the per-outlet sum `friction_total_psi == per_outlet_psi * n`, the Q^2 scaling pin in `gpm_per_outlet`, rejection-path coverage for the four non-positive input combinations plus the unknown hose diameter, determinism, and the four-output bit-pattern pin `elevation_psi=4045b33333333333` / `per_outlet_psi=4019000000000000` / `friction_total_psi=4029000000000000` / `total_psi=404bf33333333333` at h=100/n=2/gpm=250/L=50/2.5 in); Group W `computeDensityAltitude` (ISA standard-day identity, monotonicity in OAT, the FAA worked-example pin `40bcdc0000000000` = 7388 ft at PA=5000/OAT=25, out-of-domain rejection, NaN-poisoning, determinism); Group C `manualJCooling` / `manualJHeating` (monotonicity in opposite directions in outdoor design temperature, the dT>=0 clamp at the indoor-set crossover, the pinned-tons-band invariant against `manualJCoolingExample`, determinism); Group C `computeDuctSize` (nested bisection + Colebrook convergence across the residential CFM sweep, monotone-decreasing in friction target, rejection-path coverage, determinism, and the bit-pattern pin `402c98a4ca5a3063` at 1000 CFM / 0.08 in WC per 100 ft). The `manual-j-worker.js` Web Worker dispatcher carries a stub-self dispatch test exercising the four `kind` branches (cooling / heating / duct / unknown) and the null-payload edge case; each branch cross-checks the posted result at the bit level against a direct call to the underlying calc-hvac compute. **49 passing**; the only Phase E surface not pinned is the iterative-PDP elevation loop that, per the current architecture, evaluates a closed-form addition rather than an iteration. |
| 7. Every shared computation passes the cross-tile invariant tests | **pass (Phase F campaign complete)** | Phase F closed in stages 2026-05-18 through 2026-05-22, with the §10.1 IRS-mileage per-consumer pin closing the last shared-computation row 2026-05-22 (second half) and the §10.3 fifth monotonicity batch extending coverage to four more catalog groups (K Mechanic, J Trucking, R Accounting, N Stage) the same day. §10.1 (shared computations): all five spec-named classes plus two follow-on shared-constant pins now governed by bit-level invariants -- AWG->cmils (Group A primitive consistency), CFM<->m^3/s (Groups C/D/G cross-group crosswalk), NFA hose-friction (Group F `HOSE_FRICTION_COEFFICIENTS` governs every consumer at the bit level), psi<->feet-of-head water (Group B `computeFrictionLoss` + `computeRecircPumpHead` bit-equal to the primitive, Group F `0.434` and Group C `2.31` rounded literals within 0.5% of the primitive), the IRS standard mileage rate (Group R `STANDARD_MILEAGE_RATES` against the bundled shard, Group G `IRS_STANDARD_MILEAGE_RATE` scalar matched to a published business rate, Group G `computeMileageCost` and Group P `computeTimesheet` arithmetic identity pin, plus the Group R `computeMileageRollup` cross-consumer identity), the Hydraulic-Institute 3960 hydraulic-HP constant (Group B `computePumpSize` and Group M `computePumpEfficiency` bit-equal at five operating points with a `(Q*H*SG)/3960` closed-form pin and a Hydraulic Institute canonical-example bit-stable pin at 1e-15), and the water-density 62.4 lb/ft^3 constant (Group D `computeStandingWater` exact, Group B `computeStaticPressureLossPiping` bit-equal to the `feetOfHeadToPsi` primitive across five elevations).§10.3 monotonicity: fifty-seven strict-monotonicity compute-function sweeps across twenty-three catalog groups (the original sixteen plus K Mechanic, J Trucking, R Accounting, N Stage from the 2026-05-22 fifth batch; O Kitchen added by the sixth batch; P Field added by the seventh batch; the eighth batch added three more sweeps in Groups E Construction and M Water; the tenth batch added S Legal plus deepened A / E / X coverage with `computeJudgmentInterest` linear-in-principal, `computeWageHour` piecewise-linear with the FLSA 40-hr OT-threshold pin, `computeMotorFLA` NEC-Table-430 monotonicity, `computeBoardFootage` cubic-volume monotonicity, and `computePropertyTax` linear-in-assessed-value with the mill-rate definition pin at $400k / 25 mills = $10,000); the fifth batch pinned `computeFuelRange` (Group K linear-in-tank + linear-in-mpg with doubling identity), `computeDIM` (Group J cubic monotonicity across length × width × height), `computeStoppingSightDistance` (Group J monotone-increasing in speed with v^2 braking-distance ratio pin), `computeStraightLine` (Group R linear-in-cost), `computeAmortization` (Group R linear-in-principal with doubling identity), and `computeSPL` (Group N inverse-square monotone-decreasing in d2 with per-doubling 6.0206 dB drop pin); the sixth batch added `computeVoltageDrop` (Group A linear-in-length with doubling identity + linear-in-current), `computeBatteryRuntime` (Group A linear-in-Ah with doubling identity + inverse-in-load), `computeBaseboardOutput` (Group C linear-in-length with doubling identity), `computeRecipeScale` (Group O factor = target/original with row-quantity doubling identity), and `computeBellCurve` (Group Y CDF monotone-in-raw_score with percentile-at-mean = 50 symmetry pin to 1e-6); the seventh batch added `computeThreePhase` (Group A sqrt(3)*V*I*pf linear-in-each-input with V_LL doubling pin), `computeFuelPlanning` (Group W linear-in-flight_time + linear-in-burn with burn doubling pin), `computeLTV` (Group X linear-in-loan with PMI-flag threshold pin at LTV 80%/81% + inverse-in-value), `computeCapRateDSCR` (Group X linear-in-NOI + inverse-in-property_value), and `computeBackcountryNeeds` (Group P linear-in-trip_days + linear-in-group_size with group-doubling pin). §10.2 (round-trip identities): complete -- every SI-base conversion pair pinned at 1e-12 absolute (PSI<->kPa, HP<->kW, gallons<->liters, feet<->meters, pound-mass<->kilogram), plus three named-constant exact-bit pins (1 ft = 0.3048 m, 1 lb = 0.45359237 kg, 1 hp = 745.6998715822702 W), and the AWG-mm^2 / F-C-K temperature round-trips. 2026-05-22 closeout: a parameterized round-trip iterates every (category, from, to) pair in calc-cross.UNITS (456 ordered pairs across 13 categories) and asserts the round-trip identity to 1e-9 relative; a typo in any single factor surfaces as a failing pair name rather than as a downstream regression. §10.3 (monotonicity): twenty-eight strict-monotonicity compute-function sweeps across sixteen catalog groups directly (A Electrical, B Plumbing, C HVAC, D Restoration, E Construction, F Fire-direct, G Cross-trade, L Agriculture, M Water, T Lab, U Veterinary, V EMS, W Aviation, X Real Estate) plus the primitive-level monotonicity tests from Groups A and F; the remaining catalog groups (R Accounting, S Legal, H References, J Trucking, K Mechanic, N Stage, O Kitchen, P Field, Q Historical) are mostly categorical / lookup tiles outside the §10.3 contract. **69 passing**. The historical scaffolding prose follows: Phase F scaffolding landed 2026-05-18: [test/unit/cross-tile-invariants.test.js](../test/unit/cross-tile-invariants.test.js) covers the Group A AWG primitives (determinism, cmils<->m^2 consistency, monotonicity in AWG number), Group A voltage-drop and conductor-resistance monotonicity, Group F NFA hose-friction Q^2 / L scaling, Group B/C/L psi<->feet-of-head round-trip, F<->C<->K temperature round-trips, the AWG-diameter pinned-formula invariant, and (added 2026-05-18) the Group C/D/G CFM<->L/s<->m^3/s cross-group invariant: the Group G crosswalk's CFM->L/s factor matches the NIST-derived value at 1e-12 relative, the crosswalk agrees with the calc-hvac inline m^3/s constant to the 7-figure truncation floor, CFM<->L/s round-trips through [calc-cross.js](../calc-cross.js) `convertUnit` to 1e-12 relative, and the flow-category base unit is pinned to L/s. **69 passing** after the 2026-05-22 Phase F §10.3 fourth monotonicity batch added seven more strict-monotonicity tests across calc-water (AWWA pounds formula), calc-restoration (IICRC S500 air movers), calc-agriculture (boom-spray GPA + drawbar power), and calc-fire (direct consumer pin): (22) `computePoundsFormula` ↑ in flow_mgd, (23) ↑ in dose_mg_l, (24) `computeAirMovers` count monotonic-non-decreasing in area (IICRC S500 step function), (25) `computeGPA` ↑ in gpm, (26) ↓ in speed_mph (inverse-proportional), (27) `computeDrawbarPower` drawbar_hp ↑ in pull_lb (ASABE D497 linear pin), (28) `computeFireFriction` friction_loss_psi ↑ in gpm at the consumer level (cross-check vs the primitive). Combined coverage now spans sixteen catalog groups directly (A, B, C, D, E, F, G, L, M, T, U, V, W, X, and the cross-tile primitives in F and Y). Earlier the same day the Phase F §10.3 third monotonicity batch added seven more strict-monotonicity tests across calc-construction (ASCE 7 wind / snow), calc-cross (wind chill, loan payment), and calc-hvac (Manual J cooling): (15) `computeWindPressure` `q_psf` increasing in V (V^2 dynamic-pressure pin), (16) V^2 ratio pin (q(200)/q(100) == 4), (17) `computeSnowLoad` `Pf_psf` increasing in `Pg_psf` (linear), (18) Pf = 0.7 * Pg closed-form pin at unit factors, (19) `computeWindChill` strictly decreasing in wind speed (NWS 2001 piecewise-power-law pin), (20) `computeLoanPayment` monthly_payment increasing in APR (cross-check vs computePITI), (21) `manualJCooling` tons increasing in outdoor_design_F at fixed envelope. Combined coverage now spans twelve catalog groups (A Electrical, B Plumbing, C HVAC, E Construction, G Cross-trade, T Lab, U Veterinary, V EMS, W Aviation, X Real Estate, and the G/X overlap via loan payment). Earlier the same day the Phase F §10.3 second monotonicity batch added seven more strict-monotonicity tests across calc-ems / calc-vet / calc-lab / calc-electrical (Groups V / U / T / A): (8) `computeParkland` total fluid increasing in `weight_kg`, (9) increasing in TBSA, (10) `computeEnergyRequirement` RER increasing in weight (W^0.75 Kleiber pin), (11) `computeBeerLambert` concentration increasing in absorbance, (12) decreasing in epsilon (inverse-proportional pin), (13) `computeOhmsLaw` I = V/R increasing in V at fixed R, (14) `computeOhmsLaw` P = I^2 R increasing in I at fixed R. Combined with the first batch, the §10.3 sweep covers eight catalog groups (A Electrical, B Plumbing, E Construction, T Lab, U Veterinary, V EMS, W Aviation, X Real Estate) at the compute-function level. Earlier the same day the Phase F §10.3 monotonicity sweep landed seven new strict-monotonicity tests across five compute functions and four catalog groups: (1) `computeFrictionLoss` `pressureLoss_psi` strictly increasing in `flow_gpm` (Hazen-Williams Q^1.852 scaling), (2) `computeFrictionLoss` strictly decreasing in pipe size at fixed flow + length, (3) `computeBeamLoading` deflection strictly increasing in uniform load (linear-in-w pin per 5wL^4/384EI), (4) `computeBeamLoading` deflection strictly increasing in span (L^4 exponent pin), (5) `computeDensityAltitude` strictly increasing in OAT (120 ft/C coefficient pin), (6) `computePITI` strictly increasing in principal at fixed rate/term, and (7) `computePITI` strictly increasing in APR at fixed principal/term. A non-monotonic result for any of these would be a transcription error (sign flip, exponent swap, missing unit conversion) per spec-v14 §10.3 and surface immediately at CI. Earlier the same day the Phase F §10.1 psi<->feet-of-head water closeout landed four new tests pinning the fourth of five §10.1 shared-computation classes: (i) calc-plumbing `computeFrictionLoss` produces `pressureLoss_psi` bit-equal to `feetOfHeadToPsi(headLoss_ft)` across a 27-point pipe-size / flow / length sweep at the Hazen-Williams branch (so a future inlined `rho/144` factor surfaces immediately), (ii) calc-plumbing `computeRecircPumpHead` `pressure_psi` is bit-equal to the primitive at the spec example, (iii) calc-fire's hardcoded `0.434 psi/ft` (the rounded NFPA water-column shortcut in `computeStandpipeFriction`) stays within 0.5% of the primitive `62.4/144 = 0.43333...` so a future edit that swapped `0.434` for `0.5` (the NFA fireground rule-of-thumb that lives in `computePDP`) -- a 15% inflation -- surfaces at CI, and (iv) calc-hvac's hardcoded `2.31 ft/psi` inverse stays within 0.5% of `144/62.4 = 2.3077`. Earlier on the same day the Phase F §10.1 NFA hose-friction coefficient closeout landed five new tests asserting that the shared `HOSE_FRICTION_COEFFICIENTS` table from [calc-fire.js](../calc-fire.js) governs every Group F consumer at the bit level: (a) `computeFireFriction` produces the same `friction_loss_psi` as a direct `fireHoseFrictionLoss` primitive call at every diameter (1.75 / 2.5 / 3 / 4 / 5 in), (b) `computeReverseLayFriction` at `n_pumps=1` equals `computeFireFriction` (the n=1 base-case identity) and surfaces the same coefficient field, (c) `computeStandpipeFriction` per-outlet equals `computeFireFriction` at a matched (gpm, length, hose) input, (d) all three consumers reject the same unknown-diameter sentinel with `{ error: "Unknown hose diameter." }` so a future refactor that inlined a default coefficient anywhere would surface immediately, and (e) every entry in `HOSE_FRICTION_COEFFICIENTS` falls inside the NFA-table sanity band (positive, finite, < 200). This closes the Phase F §10.1 shared-computation row for the NFA hose-friction coefficient (the third of the five spec-v14 §10.1 classes), matching the bit-level discipline already in place for AWG->cmils (Group A) and CFM<->m^3/s (Groups C/D/G). The earlier 2026-05-19 IRS-mileage cross-source invariant landed: four new tests pin the `STANDARD_MILEAGE_RATES` JS const in [calc-accounting.js](../calc-accounting.js) against the bundled `data/accounting/standard-mileage-rates.json` data shard at every published year and rate kind to 1e-4 absolute (well below the 0.1 cent IRS publication precision), assert the JS const covers every shard year (bijection in shard->JS direction; the JS const may stay one year ahead during a mid-year update), assert every rate is in the (0, 1.50) USD/mile sanity band per spec-v14 §8.2, and pin the charitable rate to the 26 USC 170(i) statutory 0.14 USD/mile floor so a legislative change cannot slip past CI without a deliberate fixture update. |
| 8. Every active group A through Y has a reviewer signoff row in [docs/audit-trail.md](audit-trail.md) with a date within the prior quarter and a next-renewal date | **partial (structured state machine scaffolded; reviewer signoffs pending)** | Phase H scaffolding landed 2026-05-19; the structured per-group signoff status table landed 2026-05-22 ([docs/audit-trail.md](audit-trail.md) §"Per-group signoff status (v0.14)"). The new table records one row per active catalog group with columns Group / Letter / Credential / Status / Last review / Next renewal / Notes, replacing the prior prose-only solicitations text. Status values: **open** (no reviewer engaged), **under-review** (reviewer engaged; signoff pending), **signed-off**, **renewal-due**, **exempt** (H References and Q Historical per spec-v14 §12.1). Counts at table close (2026-05-22): 24 active groups (22 non-exempt; 2 exempt H / Q); 0 signed-off; 22 open. [scripts/check-audit-trail.mjs](../scripts/check-audit-trail.mjs) reads the file and asserts every active non-exempt group is named at least once -- either standalone (`Group G ...`), parenthesized (`Group G (Cross-trade)`), in the compact comma-list form (`Group A Electrical, B Plumbing, C HVAC, ...`), or in the new structured table. The 2026-05-22 lint extension also parses the structured table itself and reports per-status counts in measurement mode: `per-group signoff status: 24 row(s) in table; open=22, under-review=0, signed-off=0, renewal-due=0, exempt=2`. A missing group row in the table is reported as a warning (does not fail at scaffolding); the warn graduates to error when the first row flips to **under-review** or **signed-off** (so the table cannot lose a row once it starts being maintained). The lint fails on a missing group letter (regression backstop). The "warn if no completed review within 100 days" upgrade per spec-v14 §18.3 lands when the first row flips to signed-off; per spec-v14 §12 the gate flips to pass when every non-exempt row reaches signed-off. Lint wired into `npm run lint`; standalone target `npm run audit:audit-trail`. |
| 9. [docs/correctness.md](correctness.md) exists and is current | **pass** | Landed 2026-05-18 alongside Phase A scaffolding. Contributor reference for the v14 phases and the new-tile / tile-retirement flows. |
| 10. [docs/derivations.md](derivations.md) has one row per tile in TOOLS; the build asserts coverage | **pass (Phase I §13.1 closeout)** | Phase I §13.1 scaffolding landed 2026-05-19; the per-tile derivation-index closeout landed 2026-05-22. [scripts/build-tile-index.mjs](../scripts/build-tile-index.mjs) emits a deterministic per-tile appendix in [docs/derivations.md](derivations.md) (one subsection per group A-Y, one table row per tile carrying tile_id + display name + citation source + fixture pointer) delimited by `<!-- BEGIN tile-index-v14 -->` / `<!-- END tile-index-v14 -->`; `--check` mode is wired into `npm run lint`. [scripts/check-derivation-coverage.mjs](../scripts/check-derivation-coverage.mjs) graduated to fail-on-missing the same day per spec-v14 §16.2: a TOOLS tile without a derivations.md mention fails CI with the tile_id + group letter named, plus a pointer to `npm run audit:tile-index`. **385 / 385 tiles mentioned (100%)** across all 24 active groups (per-group: A 33/33, B 28/28, C 33/33, D 15/15, E 41/41, F 20/20, G 27/27, H 15/15, J 8/8, K 8/8, L 9/9, M 9/9, N 7/7, O 6/6, P 8/8, Q 1/1, R 12/12, S 9/9, T 10/10, U 18/18, V 20/20, W 18/18, X 15/15, Y 15/15). Standalone target `npm run audit:derivation-coverage` (`--verbose` for the per-tile mention status); regenerator at `npm run audit:tile-index`. |
| 11. CHANGELOG carries one stanza per phase as it ships, with a per-tile correction row for any tile whose output changed during the audit | **partial** | Phase A scaffolding stanza landed 2026-05-18. Per-phase stanzas append as each phase closes. |

### Build numbers (v0.14 scaffolding, 2026-05-18)

- **Function corpus rows**: 655 (655 exported calculator functions across [pure-math.js](../pure-math.js) and the 24 calc-*.js modules; named-data exports and all-caps constants excluded per spec-v14 §5.3).
- **New scripts**: [scripts/build-corpus.mjs](../scripts/build-corpus.mjs) (Phase A extraction; idempotent; `--check` mode wired into `npm run lint`).
- **New docs**: [docs/correctness.md](correctness.md) (contributor reference for all v14 phases).
- **New tests (Phase E + Phase F scaffolding + follow-ups + calc-module extensions + Phase D scaffolding + Phase D calc-module extensions)**: [test/unit/numerical-stability.test.js](../test/unit/numerical-stability.test.js) (33 tests), [test/unit/cross-tile-invariants.test.js](../test/unit/cross-tile-invariants.test.js) (20 tests), and (2026-05-19) [test/unit/bounds-fuzzer.test.js](../test/unit/bounds-fuzzer.test.js) (283 tests, of which 30 are the pure-math scaffolding, 28 are the calc-fire Phase D extension (14 initial + 14 same-day expansion), 14 are the calc-aviation Phase D expansion (`computePressureAltitude`, `computeCrosswind`, `computeETE`, `computeHypoxiaAltitude`, `computeTopOfDescent`, `computeTrueAirspeed` with identity pins for ISA pressure-altitude, Pythagorean HW/CW, 3-to-1 descent, and TAS = CAS / sqrt(rho_ratio)), 13 are the calc-hvac Phase D expansion (`computeSHR`, `computeSeerEer`, `computeBalancePoint`, `computeCfmPerTon`, `computeCombustionAir`, `computeApproachDeltaT`, `computeEvaporativeCooling`, `computeAffinityLaws`, `computeOutdoorAirMix` with identity pins for fan-affinity Q~N / SP~N^2 / kW~N^3, SEER = 1.12 * EER round-trip, per-climate CFM-per-ton factors, evaporative-cooling Q = m * hfg, and the outdoor-air mass-balance temperature mix), and 17 are the calc-water Phase D expansion (`computePoundsFormula`, `computeFilterLoading`, `computeDetentionTime`, `computeDilution`, `computePumpEfficiency`, `computeCoagulantDose`, `computeSVI`, `computeDisinfectionCT` with identity pins for the AWWA pounds-formula MGD * mg/L * 8.34, C1V1 = C2V2 across every missing-variable case, the serial-dilution per-step divisor chain, water horsepower = (gpm * tdh) / 3960, SVI = SV30 * 1000 / MLSS, and the SWTR `CT_achieved = chlorine * t10` with the 3-log Giardia pass / fail flip at the spec-v9 §E.2 worked-example node), on top of the 3 calc-hvac Phase D scaffolding rows for Manual J + duct sizing. All passing. Test-suite total: 3,602.
- **npm scripts added**: `audit:corpus` (`build-corpus.mjs --check`), `corpus:build` (`build-corpus.mjs`, regenerates the section), (2026-05-19) `audit:cross-validation` (`check-cross-validation.mjs`), (2026-05-19) `audit:dimensions` (`check-dimensions.mjs`), (2026-05-19) `audit:citation-coverage` (`check-citation-coverage.mjs --verbose`), (2026-05-19) `audit:audit-trail` (`check-audit-trail.mjs`), (2026-05-19) `audit:derivation-coverage` (`check-derivation-coverage.mjs --verbose`), and (2026-05-19) `audit:bounds` (`check-bounds.mjs --verbose`).
- **Lint wiring**: `npm run lint` now ends with `build-corpus.mjs --check`; the per-PR audit picks it up automatically through `scripts/audit.mjs`.
- **Runtime impact**: zero. The corpus is a build-time documentation artifact; `dist/` is unchanged. Home-view payload unchanged. CSP unchanged. No new dependencies. The Phase E / F tests are pure unit tests against the existing [pure-math.js](../pure-math.js) primitives and ship no runtime bytes.

### Remaining v14 work

Six v14 campaigns are complete as of 2026-05-22: Phase C (dimensional-analysis annotation, 658/658), Phase D (bounds-fuzzer coverage, 655/655), Phase E (numerical-stability pins on every spec-v14 §9.1 iterative method), Phase F (cross-tile invariants: §10.1 four-of-five shared-computation classes pinned at the bit / consumer level with the IRS-mileage row carrying a shard / JS-const bijection pin; §10.2 round-trip identities complete; §10.3 twenty-eight monotonicity sweeps across sixteen catalog groups), and Phase I §13.1 (per-tile derivation-index, 385/385 with the lint graduated to fail-on-missing). Phase G citation-to-formula round-trip scaffolding (the [scripts/check-citation-coverage.mjs](../scripts/check-citation-coverage.mjs) inverse-map lint) landed 2026-05-19 and stays in measurement mode pending the per-group reviewer pass; the 2026-05-22 source-pattern expansion (first pass: +17 new patterns -- OSHA, NIOSH, AWWA, EPA, USDA / USDA NRCS, HUD, FNMA / Fannie Mae, FHFA, CFPB, FRCP, AAFP, ACEP, ACVIM, AVMA, AAEP, AVECCT, NFPA 14 / NFPA 1981 / NFPA 70; second pass: +26 more patterns -- NEMA, IEEE numbered standards, ASME, SMACNA, ASTM, AASHTO, ACI, AISC, APA Engineered Wood, IMC, ICC-ES, CRC Handbook, wire/cable manufacturer datasheets, Bussmann/Eaton, Hydraulic Institute, WEF, NWS, ICAO, AOPA, NFPA 96 / 25 / 72 / 101 / 70E, ICC/IECC, CRSI, SAE, DOL, SSA, ACVECC, ASA Physical Status, APSP, NSPF, NDS, Joukowsky 1898; third pass: +25 more patterns -- ASHRAE Handbook generic, ASPE, PDI, CTI, ANSI, FEMA, CALFIRE, ICC 500, FCC, NFPA 1006 / 1670 / 1 / 11, refrigerant manufacturers DuPont / Honeywell / Chemours / Arkema / Solvay, equipment manufacturers Watts / Dow, AOAC, DOT, AREMA, NGS, OpenIntro / A&S, IUPAC, NREL, ENERGY STAR, DOE, AIA, USDA FGIS, ACVECC / AVECCT; fourth pass: +69 more patterns -- IRS Publication / Form / Schedule (with plural fix), 26 USC / IRC, 29 USC / FLSA, 23 / 24 / 29 / 49 CFR, FMVSS, ACCA Manual S, NFA / IFSTA / NFPA 1901 / 1965 fire-service training surface, AWS / Machinery's Handbook / BIA / NCMA / USG / GA-216 / ARMA / CAGI / NHLA / WWPA construction-trade surface, IICRC S520, ASHRAE 34 / 170, Incoterms, ABYC, NMFTA / NMFC, FAA AC, AIARE, ARCSA, ASABE, ADA / ICC A117.1, GSA Federal Travel Regulation, AACRAO, Marzano, readability formulas SMOG / Coleman-Liau / Flesch / Kincaid, medical-protocol surface ATLS / PALS / APLS / AARC / ABA-ABLS / Surviving Sepsis / Holliday-Segar / Merck Veterinary Manual / IDEXX / Antech / Abaxis / DiBartola / Wells / Apgar / Lund-Browder, landmark clinical studies Kothari / Kline / Allgower / Figge / Payne / Baxter / Vandromme / Mutschler, US Army Field Manual, Wayfair, refrigerated-trailer / trailer / belt / tooling / driveline / fire-apparatus / baseboard / HVAC equipment manufacturers, Dave Dodson Reading Smoke, Slant/Fin, generic ISO numbered standards, Fed. R. Civ. P. long form, per-state statutory code forms CA / NY / TX / AK / NV, landmark mathematical / statistical works Bessel / Cramer / Wald, US Census / SBA, Jeppesen / ASA Pilot's Manual, FAA Aeronautical Chart User's Guide, Feldman-Nelson / Senger vet reproduction, Steel Square / Audel's carpentry, plus the NOAA WMM pattern broadened to match the `WMM<year>` short form) plus an "untracked tiles" measurement step moves tracked-edge coverage from 117 -> 201 -> 280 -> 328 -> **478** tile-source edges across 29 -> 46 -> 72 -> 91 -> **160** tracked sources. Per-tile coverage: 42.3% -> 54.8% -> 63.9% -> **87.0%** (335 / 385 tiles; 50 untracked, all in the first-principles / classical geometry / engineering-practice / original-plain-English-summary category that has no specific publisher to track per spec-v14 §6.2).

Phase H (per-group reviewer signoff) lands incrementally per the open-solicitations table in [docs/audit-trail.md](audit-trail.md); Phase B's per-row independent-published-source upgrade (gates 2 + 3 at "all rows verified against an independent published worked example") rides the same review pass. Phase F's residual work shrank in the 2026-05-22 closeout: the IRS-mileage per-consumer pins for Groups G / P / R landed (four new tests in [test/unit/cross-tile-invariants.test.js](../test/unit/cross-tile-invariants.test.js): the calc-cross scalar matches a STANDARD_MILEAGE_RATES business rate, computeMileageCost / computeTimesheet arithmetic identities, computeMileageRollup cross-consumer identity), closing the last of the five spec-v14 §10.1 shared-computation classes. The remaining Phase F residual is per-tile §10.3 monotonicity sweeps for any newly-landed monotonic compute function and per-consumer pins for any future Group J trucking owner-operator-expense tile that takes IRS_STANDARD_MILEAGE_RATE as a default. The phase order is fixed per spec-v14 §16.1; the per-phase artifact list is in [docs/correctness.md](correctness.md).

## Current state

Refreshed 2026-09-01 at v0.401.1. Unlike every section above, this one is
maintained: the counts are label-anchored and asserted against the live
artefacts by [../scripts/check-readme-counts.mjs](../scripts/check-readme-counts.mjs),
which runs in `npm run lint`. A count that drifts fails the build rather
than sitting here misinforming a reader for three months.

### Catalog

| Figure | Live |
| --- | --- |
| Calculators (tiles) in `TOOLS` | **2337 live tiles** |
| Active catalog groups | **21 live groups** |
| `calc-*.js` modules | **123 live calc modules** |
| Sitemap URLs (one per tile, one per group hub, home, catalog hub, corrections log) | **2362 live sitemap URLs** |

### Gates

| Figure | Live |
| --- | --- |
| Static gates in the `npm run lint` chain | **70 live lint gates** |
| Unit-test suite files under `test/unit/` | **1664 live unit suites** |
| Playwright spec files under `test/integration/` | **30 live integration specs** |

CI defines three jobs. `test` (lint, unit tests, data-integrity
verification, then a build and the post-build gates -- per-module gzip
budget, `check:dist`, `check:shells`, `check:shell-values`,
`check:lastmod`) runs on every push. `accessibility` and `integration`
(the Playwright suite, split by title, plus the 320 px shell audit) run
nightly, on pull requests, and on demand since 2026-11-14. The post-build
gates run after the build because lint runs before any build, and a gate
that reads `dist/` there reads nothing. See the CI table in [../README.md](../README.md).

### What is still a gate rather than a pass

These are the rows above that can only be verified against the deployed
environment, and they are unchanged in kind since v0.1.0: W3C validation,
Mozilla Observatory and securityheaders.com grades, cross-browser and
cross-device operation, and Search Console / Bing Webmaster submission.
The per-group reviewer signoffs tracked in
[audit-trail.md](audit-trail.md) remain open; that table, not this file,
is their record.

A fourth CI job ran Lighthouse until 2026-08-23, when it was removed over
an unpatched advisory in `@lhci/cli`. It has not been restored, and the
v0.13 row above that cites `lighthouserc.json` describes a gate that no
longer runs -- which is what "frozen snapshot" means for every section
above this one. [performance.md](performance.md) records what gates
performance in its place.
