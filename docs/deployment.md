# Deployment

roughlogic.com is a static site deployed via Cloudflare Pages. There is no server, no build environment beyond Node 20, and no runtime dependency.

## Cloudflare Pages

- Production: `main` branch -> https://roughlogic.com
- Preview: `develop` branch -> preview environment
- Build command: `npm run build`
- Build output directory: `dist`
- Node version: 20

The `_headers` file is copied into `dist/` and consumed by Cloudflare Pages to serve the section 7 security headers and the `Cache-Control` rules. **One rule sets a given header for any given path.** Cloudflare applies every matching rule and *concatenates* their values into a single header rather than letting the last one win, so a narrower rule listed later does not override a broader one -- it appends to it. Verified against production on 2026-09-09, where an exact-path override was producing `Cache-Control: public, max-age=0, must-revalidate, public, max-age=3600`, two conflicting `max-age` values in one header. `check-csp.mjs` now fails the build when two rules set the same header for paths that can overlap.

## Build

`npm run build` runs `scripts/build.mjs`, which:

1. Removes any prior `dist/`.
2. Copies the static shell (index.html, styles.css, app.js, sw.js, manual-j-worker.js, all 123 calc-* modules from calc-electrical.js through calc-water.js, including the spec-v1854 `calc-operations-finance.js`, spec-v1855 `calc-safety.js`, spec-v1856 `calc-openchannel.js`, spec-v1857 `calc-soilsettlement.js`, and spec-v1858 `calc-soilproperties.js`, and spec-v1859 `calc-farmproduction.js`, and spec-v1860 `calc-electricalfield.js`, and spec-v1861 `calc-steelpanelzone.js`, and spec-v1862 `calc-concreteplacement.js`, spec-v1863 `calc-stageproduction.js`, spec-v1864 `calc-steampressure.js`, spec-v1865 `calc-instrumentation.js`, and spec-v1866 `calc-riggingfield.js`, and spec-v1867 `calc-firewater.js`, and spec-v1868 `calc-solarfield.js`, and spec-v1869 `calc-hvacacoustics.js`, and spec-v1870 `calc-hvacairside.js`, and spec-v1871 `calc-specialtytrades.js`, spec-v1872 `calc-electricalreferences.js`, spec-v1873 `calc-marineaviation.js`, spec-v1874 `calc-truckingfield.js`, spec-v1875 `calc-educationassessment.js`, spec-v1876 `calc-labmolecular.js`, spec-v1877 `calc-contractorfinance.js`, spec-v1878 `calc-arboriculture.js`, and spec-v1993 `calc-accessibility.js`, and the 2026-10-24 cap-relief `calc-electricalanalysis.js` splits), the support libs citations.js / tile-meta.js / limitation-banner.js / search-discovery.js / hash-state.js / clipboard.js / v5-platform.js / theme.js, _headers, robots.txt, sitemap.xml, site.webmanifest, favicon.svg, the PNG app icons (apple-touch-icon.png, icon-192.png, icon-512.png, rendered from the favicon gear by `node scripts/build-icons.mjs` and committed), and LICENSE. CHANGELOG.md is not shipped: it left the build on 2026-06-25 (f1eae3b5) with the other internal notes, so roughlogic.com/CHANGELOG.md is a 404 by design. (The v2 `bundle.js` module was retired in commit 5734d28.)
3. Recursively copies `data/`.
4. Copies the optional favicon.ico if present.
5. Writes `dist/build-info.json` with the build timestamp.
6. Reports total file count and KB.

No bundler, no transpiler, no minifier. The shipped files are the source.

## Local development

`npm run dev` first builds `dist/`, then serves only that public tree on
`http://localhost:8080`. It binds to loopback, validates the Host header, and
refuses symlinks; repository metadata and local environment files are never in
its document root.

## Cloudflare configuration checklist

- HTTPS enforced (default on Pages).
- HSTS is preload-ready via `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`; the directive does not itself mean browsers have accepted the domain into their preload list. Submit only as a deliberate, long-lived commitment.
- `_headers` carries: CSP, X-Content-Type-Options nosniff, X-Frame-Options DENY, Referrer-Policy no-referrer, COOP/COEP/CORP same-origin, and Permissions-Policy disabling camera/microphone/geolocation/payment/USB/accelerometer/gyroscope/magnetometer.
- Custom domain `roughlogic.com` mapped to the Pages production environment.
- Preview deployments map to `*.pages.dev`.

## Verification after first deploy

1. https://observatory.mozilla.org returns A+.
2. https://securityheaders.com returns A+.
3. The CSP blocks third-party connections in the browser console.
4. The service worker registers and the page loads after going offline.
   Then, still offline, open a tile shell URL (`/tools/ohms-law/`): it must
   land on `/#ohms-law` with the calculator on screen and the stylesheet
   applied. No shell is precached -- **2360 static shells** is not a precache -- so that
   redirect is the whole offline story for a bookmarked page.
5. A path that matches no file (`/tools/not-a-tile/`) returns the site's own
   404 page -- wordmark, "Page not found", and links to `/tools/` and every
   trade hub -- with a 404 status, not Cloudflare's default. Pages serves
   `/404.html` automatically; nothing configures it.
6. The `test` CI job passes on every push, and the two Playwright jobs (`accessibility`, `integration`) pass on the latest nightly run; start one from the Actions tab before a deploy that touches the UI. (A Lighthouse job stood here until 2026-08-23; it was removed over an unpatched advisory in `@lhci/cli`. See [performance.md](performance.md) for what gates performance now.)

## v0.2.0 release notes

The v2 expansion is a content + UX expansion only. No infrastructure
changes are required:

- `_headers` CSP unchanged. The Project Bundle Download (utility 121) uses a same-origin Blob URL, which `default-src 'self'` already permits, and the file download is not subject to `connect-src`.
- Service worker shell precache extended to include the new v2 modules `calc-references.js` and `bundle.js` so offline navigation to a Group H tool or use of the Project Bundle affordances still hits the cache. The cache name remains keyed by build hash; the new shell list takes effect on the next deploy.
- Home-view payload remains under the 100 KB after-gzip budget. `npm run lint` runs `scripts/check-home-payload.mjs` to enforce this on every build.
- Lighthouse CI thresholds (>= 95 across performance / accessibility / best practices / SEO) unchanged.

Pending items remain the same first-deploy gates listed in
`docs/launch-checklist.md`.

## v0.12.0 release notes

The v12 expansion (Groups U Veterinary, V EMS / Pre-hospital, W
Pilots / Aviation, X Real Estate, Y Educators; Phases F mobile-
responsive, G wiring audit, H tiered data refresh) is a content +
build-pipeline expansion only. No Cloudflare or runtime
infrastructure changes are required:

- `_headers` CSP unchanged. Every new v12 module is dynamic-imported
  on first tool open from the same origin, which `default-src
  'self'` already permits. No new third-party origins, no new
  `connect-src` entries, no new `worker-src` entries.
- The service-worker shell precache in [`sw.js`](../sw.js) is
  extended to include the five new calculator modules
  (`calc-vet.js`, `calc-ems.js`, `calc-aviation.js`,
  `calc-realestate.js`, `calc-edu.js`) so offline navigation to a
  v12-group tile still hits the cache. (A v12-era note: the
  Veterinary, EMS and Aviation benches were retired in spec-v107
  and the first three of those modules no longer exist. The live
  precache list is whatever `scripts/check-sw-precache.mjs`
  asserts.) The cache
  name remains keyed by build hash; the new shell list takes
  effect on the next deploy. `scripts/check-dist.mjs` (Phase G.3)
  asserts every precached path exists in `dist/`.
- Home-view payload remains under the 100 KB after-gzip budget
  (54,625 B / 53.3% of cap at 2026-10-15; the JS sub-budget is the
  tightest at 77.4% of 40 KB). `npm run check:home-payload` continues to
  enforce this on every build.
- Phase H (tiered data refresh) adds one new GitHub Actions
  workflow,
  [`.github/workflows/data-refresh-weekly.yml`](../.github/workflows/data-refresh-weekly.yml)
  (cron `0 12 * * 1`), alongside the existing monthly
  [`data-refresh.yml`](../.github/workflows/data-refresh.yml)
  (`0 12 1 * *`). Both run `npm ci`, `npm run data:refresh`, `npm
  run data:verify`, the unit tests, **`npm run lint` (all 57
  static gates) and the base-TIP `npm run check:data-stamps`**,
  append a one-line summary to
  [`scripts/sources.md`](../scripts/sources.md) via
  [`scripts/append-source-diff-log.mjs`](../scripts/append-source-diff-log.mjs),
  and open a PR for review when the integrity hashes shift. No
  workflow auto-merges; the maintainer triages every diff. No
  runtime fetches are introduced (spec-v12 §H.4).
- Each lane pushes to a **fixed** branch (`data-refresh`,
  `data-refresh-weekly`), force-updated from the current `main`
  every run, so there is exactly one open refresh PR per lane.
  Branch names keyed to the run id used to leave the previous
  one behind, and an abandoned refresh branch is a snapshot of
  an older `main`: merging it reverts whatever landed after it
  was cut. `npm run check:data-stamps` is the backstop -- it
  fails any branch whose `verified_on` / `fetched` / `asOf` /
  manifest `version` stamps sit behind the base tip, which is
  what a stale refresh always looks like. It has to run **inside
  the scheduled job**, and until 2026-09-04 it did not: a pull
  request opened by a workflow using `GITHUB_TOKEN` triggers no
  further workflow runs, so every refresh PR carried a CI run
  stuck at `action_required` with a 0s duration, and the backstop
  named here had never once executed on the branch it was written
  for. `check-ci-claims` now fails if either refresh lane drops
  `npm ci`, `npm run lint`, or `check:data-stamps`.
- New data folder `data/realestate/` (FHFA conforming loan
  limits, HUD Fair Market Rents) shipped with `manifest.json`
  carrying the spec-v12 §H.2 `refresh_cadence` field. Total
  integrity entries 120 -> 123 verified end-to-end by
  `npm run data:verify`.
- Lighthouse CI thresholds (>= 95 across performance /
  accessibility / best practices / SEO) unchanged. The
  `lighthouserc.json` invariants and the axe-core parameterized
  loop (spec-v10 §E.3) pick up every new v12 tile_id
  automatically; no test-config edits required.

Ready to deploy v0.12.0 once the gate items above pass against
the deployed environment. The v12-specific gates are enumerated
under "v0.11 / v0.12 (spec-v12 expansion)" in
[`launch-checklist.md`](launch-checklist.md).

## v0.13.0 release notes

The v13 expansion (spec-v13: Search Discoverability and Crawlable
Surface) adds a build-time prerender step that emits one static HTML
shell per tile (`/tools/<id>/index.html`, 385 shells) and one per
group (`/groups/<slug>/index.html`, 24 shells), plus a regenerated
`sitemap.xml` enumerating all 411 URLs (home + changelog + 24 groups
+ 385 tiles). No Cloudflare or runtime infrastructure changes are
required:

- `_headers` CSP unchanged. The shells are static HTML served from
  the same origin; they carry the same `<meta http-equiv>` CSP tag
  the home document carries. Each shell loads `styles.css` from the
  same origin (cached after first SPA load) and no other asset.
- **Zero JavaScript on shells.** Every shell ships with a single
  inline `<script type="application/ld+json">` data block (not
  executable) and no runtime JS. The "Run the calculator" link is a
  plain `<a href="/#<id>">` anchor to the SPA hash route.
- **Build output grows.** `dist/` increases by roughly 2.5 MB
  uncompressed (385 tile shells at ~5 KB each + 24 group shells at
  ~15 KB each + sitemap expansion). At v13 close `dist/` ships 591
  files / ~5,633 KB. Cloudflare Pages serves the shells gzipped at
  edge. The v13-close figures above are a frozen snapshot; the live
  caps are **6144 B** per tile shell and **69632 B** per group hub
  (§5.4 / §8.3), and the group cap has been raised nine times as the
  catalog grew, most recently *down* from 116 KB to 68 KB on
  2026-08-16 when the hubs stopped printing each tile's full
  description. `check-readme-counts` pins both numbers here so they
  cannot drift from `check-shells.mjs` again: this line read "6 KB /
  12 KB" until 2026-09-01, and the largest group hub had been over
  12 KB since 2026-06-24.
- **Service-worker precache unchanged.** The shells are not added to
  `sw.js` `SHELL_FILES`; they are reached by crawlers and by direct
  navigation, not by SPA route changes. The SPA does not navigate
  to shell URLs; it emits a `<link rel="canonical">` pointing at
  the shell URL when a tile opens (spec-v13 §5.5).
- **Sitemap regeneration.** [../sitemap.xml](../sitemap.xml) is
  regenerated by `scripts/build-shells.mjs` at every build. The
  `<lastmod>` is the build timestamp from `dist/build-info.json`.
- **Lighthouse CI extended.** `lighthouserc.json` now audits two
  representative tile shells (`/tools/wire-ampacity/`,
  `/tools/friction-loss/`) and one group shell
  (`/groups/electrical/`) alongside the existing home + SPA hash
  URLs. `staticDistDir` is set to `./dist` so the prerendered
  shells are reachable; `.github/workflows/ci.yml` runs `npm ci`
  + `npm run build` before `lhci autorun` so `dist/` exists at
  audit time. SEO score asserted ≥ 100 on the shell URLs per
  §12.3.

### Search Console / Bing Webmaster Tools (spec-v13 §10.4 / Phase I)

After the first v13 production deploy, the maintainer submits the
sitemap to Google Search Console and Bing Webmaster Tools, and
verifies site ownership.

- **Verification method**: DNS TXT record (preferred) or the
  HTML-file fallback at `/google<hash>.html` and
  `/BingSiteAuth.xml`. The verification artifact is a one-time
  bootstrap; it is not runtime instrumentation, does not place a
  cookie on the visitor, and does not send any visitor identifier
  to the search engine. Per spec-v13 §13.1 it observes the search
  engine, not the user.
- **Sitemap submission**: `https://roughlogic.com/sitemap.xml` is
  submitted in each console. The maintainer does not request
  per-URL indexing manually; the consoles rediscover via the
  sitemap on their own cadence.
- **Monthly review**: per spec-v13 §13.1 and §17.3 the maintainer
  reads both consoles monthly and appends one stanza to
  [seo-log.md](seo-log.md) with aggregate impressions, clicks, and
  any manual-action notice. The log entries are aggregate only; no
  per-visitor data is recorded.
- **Robots.txt** is unchanged from pre-v13: allow-all, no
  crawl-delay, no AI-specific opinion, sitemap line points at
  `https://roughlogic.com/sitemap.xml`.

Ready to deploy v0.13.0 once the existing gate items pass against
the deployed environment. The v13-specific gates are enumerated
under "v0.13 (spec-v13 discoverability)" in
[`launch-checklist.md`](launch-checklist.md).
