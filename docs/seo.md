# Discoverability and crawlable surface

This document captures the per-tile prerendered shell model spec-v13
introduced, the authoring rules the build-shells generator enforces,
the structured-data allowlist, the link-graph posture, and the no-
telemetry measurement stance. It is the operations-side companion to
[../specs/spec-v13.md](../specs/spec-v13.md).

## The model

The site is a single-page application with hash-based routing. The
home document at `https://roughlogic.com/` renders the SPA; per-tile
state is encoded in the URL hash. Crawlers (Googlebot, Bingbot,
DuckDuckBot, the AI-summary crawlers that respect robots.txt) fetch a
URL path and read the HTML the server returns; fragments are not
part of the canonicalization, and most non-Google crawlers do not
execute JavaScript at all. Without a per-tile path-based URL, the
full catalog's worth of cited, deterministic reference content is
invisible to general web search.

The fix, landed across spec-v13 Phases A through H, is one static
prerendered HTML shell per tile and one per group, each at a
path-based URL:

- `/tools/<id>/index.html` -- one per tile.
- `/groups/<slug>/index.html` -- one per active group.
- `/tools/index.html` -- the catalog hub, every tile listed under its group.

**Where the group hubs get their internal links.** The home document used to
carry a browse-by-trade strip linking all 21 hubs directly; spec-v1347 removed
it so the home page is the search box and nothing else. The hubs are now one
hop further out: every page on the site (home, tile shells, group shells)
footers to `/tools/`, and `/tools/` links all 21. All 21 also stay in
`sitemap.xml`. `/groups/construction/` is the top organic landing page, so if
its impressions move in Search Console, this is the change to look at first --
the strip is a one-block revert to `index.html`.

Shells are generated at build time by
[../scripts/build-shells.mjs](../scripts/build-shells.mjs) from the
TOOLS array in [../tools-data.js](../tools-data.js) (the source of truth;
the browser loads the generated `tools-lead.js`), the `GROUP_NAMES` map in
[../app.js](../app.js), and the spec-v13 Phase E per-tile `related`
registry in [../scripts/related-tiles.mjs](../scripts/related-tiles.mjs)
(moved out of `tile-meta.js` so the runtime no longer carries it).
The shells carry zero JavaScript.
The SPA at the home URL is unchanged; the shells link back to the
SPA via the existing hash route (`/#<id>`) on the "Run the
calculator" button.

## What each shell contains

Per spec-v13 §5.2.

`<head>`: charset, viewport, the same CSP `<meta http-equiv>` the home document
carries, `<title>` (per §6.1 authoring rules), `<meta name="description">`
(per §6.2), `<link rel="canonical">` to the shell's own URL, Open Graph +
Twitter Card meta, and a `<script type="application/ld+json">` block with a
`WebApplication` + `BreadcrumbList` (tile shells) or `CollectionPage` +
`BreadcrumbList` + `ItemList` (group shells).

The body. **Every marker in the right-hand column is asserted present in every
tile shell by `check-shells`**, and the gate reads this table -- so a part that
is removed from the page has to be removed here too. Until 2026-09-02 this list
named a "Tools index" link in the header, an Audience block and a Posture
block; all three were deleted in the 2026-08-16 presentation overhaul, and the
prose describing the page outlived the page by four months.

| Part | Marker |
| --- | --- |
| Header with the wordmark, linking home | `class="site-header"` |
| Breadcrumb (Home > Group > Tile) | `class="shell-breadcrumb"` |
| One `<h1>` with the tile name | `class="shell-h1"` |
| Lead paragraph with the tile description | `class="shell-lead"` |
| "Run the calculator" link into the SPA hash form | `class="shell-run-link"` |
| The cited formula (spec-v45) | `class="shell-formula"` |
| The source stamp behind it | `class="shell-source"` |
| One disclosure holding the details, formula and sources | `aria-label="Details, formula, and sources"` |
| Where the worked example comes from ([spec-v1965](../specs/spec-v1965.md)): the published sources it is checked against, or a plain statement that none is on file | `class="shell-checked"` |
| Related tiles | `class="shell-related"` |
| Footer with the inline disclaimer | `class="shell-disclaimer"` |

Two parts are conditional and so are not in the table. The **worked example**
is on every tile that takes inputs. The **reference block** replaces it on the
20 tiles that take none (OSHA Top-10, the knot and hand-signal references,
Lockout/Tagout Steps, the GFCI/AFCI table): their whole value is the table
itself, and until 2026-08-31 none of it reached the static page. The builder
renders what the tile computes on no inputs -- the same call `run_calculator`
makes, so the page and the agent door cannot disagree about what the reference
says. `check-shells` fails a page that has no worked example and prints no
reference rows, so an unrecognised result shape has to be handled rather than
silently rendering the old stub.

The spec-v45 formula and source block prerenders the actual reference content
-- the math and its authority -- into the static shell, so what a crawler and
an offline reader get is more than the tile name. Every tile has a `CITATIONS`
entry (the v19/v22 coverage gate), so every tile shell carries it.

The related-tiles block is curated per the Phase E registry, filled out by
ranking the tile's name against its group siblings, then balanced by the
catalog-wide inbound pass below.

### The two surfaces one tile has

The `<title>` and `<meta name="description">` are built by
[shell-meta.js](../shell-meta.js), which lives in the repo root rather than in
the build script because **two** surfaces show a tile at the same canonical
URL: this shell, and the SPA route `/#<id>`, whose head `app.js` rewrites on
every navigation. Those were separate implementations until 2026-09-01 and
disagreed on 1,396 of 1,804 titles and 1,685 of 1,804 descriptions -- the SPA
wrote `name + " - Rough Logic"` and the raw `desc`, skipping the §11.2
profession noun, the reference tail and both caps, under a comment claiming it
matched the shell. There is now one implementation; `check-shells` asserts the
built shell equals what that module returns, and
`test/integration/spa-head-parity.test.js` loads both surfaces in a browser and
compares the rendered head.

Since 2026-12-15 the title's middle term is the tile's **category** -- the
group label the breadcrumb, the BreadcrumbList JSON-LD and the group hub
print (`GROUP_LABEL`, held equal to `GROUP_NAMES` in `app.js` by
`shell-meta.test.js`). It had been the profession noun, so a page titled
"... - Carpentry - Rough Logic" sat under a breadcrumb reading "Carpentry and
Construction" on most of the catalog. The longer label fits the 70-character
cap on fewer titles than the noun did; the rest drop the middle term as
before, so no title names the category one way and the breadcrumb another.

The §11.2 profession noun still names the AUDIENCE in the description tail
("reference for electricians"). It comes from the first entry of the tile's
`trades` array through that module's `PROFESSION_NOUN` map. An unmapped slug falls back
silently to "Trades", which is a real noun for the `reference` trade and so
reads as deliberate everywhere else: 48 slugs were missing on 2026-09-01 and
485 shells were titled "... - Trades - Rough Logic", including 64 tiles whose
trade the map spelled `realestate` / `edu` while every tile spelled it
`real-estate` / `education`. `test/unit/shell-meta.test.js` now sweeps the map
in both directions -- no tile without a noun, no key without a tile.

Every hash a shell emits is checked by `check-shells` against the route it
claims. A same-document anchor must match an id in that document; a
cross-document hash (`../../#<id>`) is a link into the SPA, so its fragment
must be `""`, `home`, or a live tile id -- what `parseHashRoute` actually
routes. The rule exists because all 21 group hubs carried "Open the live group
view" pointing at `../../#group=<letter>` after the SPA's group view was
retired, and `check-dist` cannot see that: it resolves the href to `/`, which
exists.

## Authoring rules (Phase B)

Title format: `{Tile Name} - {Category} - Rough Logic`. Cap
70 characters; the generator falls back to `{Name} - Rough Logic`
then to a truncated name as needed, preserving the brand suffix.

Truncation rule (2026-09-01), matching the description's. The cut
backs off first to a word boundary, then to before an unclosed `(`,
so a title never trails a parenthetical it does not finish. Before
this, 86 of the 133 truncated titles ended mid-word -- "ASCE 7 ASD
Load Combinations: Governing Demand and Ne...", "Compressor
Volumetric Efficiency (Clearance Re-Expans..." -- in the blue link
text of a search result and on the browser tab. Each back-off is
skipped where it would eat so much of the name that a reader could
no longer tell which calculator it is; three titles keep an unclosed
bracket for that reason, trading a typographic wart for the standard
reference a reader scans for. `check-shells` cross-checks each
truncated title against the tile's name in `TOOLS`;
`test/unit/shell-title-truncation.test.js` pins both back-offs.

Description format: two to three sentences. The first sentence names
the calculation and the inputs. Cap 220 characters measured against
the HTML-escaped string.

The description is the tile's own `desc`, **unedited** (2026-09-01).
Until then, a `desc` that did not open with one of two dozen
allowlisted verbs got "Reference for " glued on and its first letter
lowercased, per an earlier reading of the §11.1 verb-first rule. That
fired on 1,786 of 1,804 tiles -- the descs were rewritten into complete
sentences in the 2026-08-17 maintainer-voice pass, and a complete
sentence does not open with an allowlisted verb -- and it produced
ungrammatical snippets at scale: "Reference for a stair that satisfies
the building code can fail the ADA", "Reference for sizes the power
supply and standby battery". It never delivered the rule either:
"Reference for" is a noun, so the snippet led with a verb on the 18
tiles the prefix skipped and on none of the rest. Verb-first is now an
authoring rule for `desc` itself, not something the build imposes;
`check-shells` asserts every rendered description opens with the tile's
`desc` verbatim, so nothing can get between the maintainer's words and
the reader again.

Overflow rule (2026-09-01). A tile description is the tile's opening
sentence plus a closing "Client-side, ad-free, account-free reference
for {profession}." When the pair overruns the cap the closing sentence
is dropped whole rather than clipped, so the reader gets a complete
first sentence; only when that sentence alone overruns is it cut, and
the cut backs off to a word boundary before the ellipsis. A group hub
follows the same rule with its own closing sentence. Before this,
the cap loop shaved four characters at a time and planted the ellipsis
wherever it landed: 734 of 1,804 tile pages ended mid-word
("...flags expec...") in the search snippet, in `og:description`, in
`twitter:description` and in the JSON-LD `description`, and the only
description gate was the length cap, which a mid-word cut passes.
`check-shells` now cross-checks each truncated description back
against the tile's own `desc` and fails if the ellipsis fell inside a
word; `test/unit/shell-description-cap.test.js` pins the helper.

No marketing language. The
[../scripts/check-shells.mjs](../scripts/check-shells.mjs) lint
screens unambiguously-marketing words; the §11.3 list also names
"best" / "easy" / "simple" / "fast" / "ultimate" / "powerful" but
those have legitimate uses in trade math content the tile descs
carry and are exempted.

The home page (2026-09-01). Its `<meta name="description">`,
`og:description` and `twitter:description` were all the literal string
"Rough Logic" -- the brand name, three times, on the site's front door
and in every link preview anyone ever shared of it. The JSON-LD on the
same page carried a real sentence the whole time. All three now carry
the home lede, which is the sentence the page itself opens with and
already pinned by `check-readme-counts`: "2,336 free calculators for
the trades. Type the job the way you'd say it, and you get the number,
the inputs, and the source."

The SPA carried a second copy. `app.js` rewrites the description on every
route change, and its `HOME_DESC` was still the literal `"Rough Logic"`,
so the home route wrote it straight back over the corrected tag: right in
the file a crawler reads, wrong on the page a person is looking at. Both
now carry the same sentence, and `check-readme-counts` asserts the two
strings are identical -- which also keeps the tile count inside the
`app.js` copy honest, since the file copy is already pinned. Found by
opening the built page in a browser rather than by reading either file.

It happened because `check-shells` visits every generated shell and
never visited `dist/index.html`. It could not run its full lint there --
the home page is the SPA, so it carries executable script and no CSP
meta, both of which that lint forbids -- so the page was simply left
out, and the head no gate reads is the head that rots. There is now a
narrow home-head lint beside it: description present, within the cap,
more than a handful of words, not the page title repeated, and matching
`og:description` and `twitter:description` exactly, since a link preview
reads those and not the meta description.

## Structured data (Phase C)

Closed allowlist of schema.org types: `WebApplication`, `WebPage`,
`CollectionPage`, `BreadcrumbList`, `ItemList`, `ListItem`, `Offer`,
`Person`, `HowTo`, `HowToStep`. No `FAQPage`, no `Review`, no
`AggregateRating`, no `Recipe`, no `Course`, no `JobPosting`.

`HowTo` is reserved for a future Phase E follow-up that surfaces
per-tile inputs out of tile-meta.js; the Phase C shells emit
`WebApplication` only for the tile pages.

The JSON-LD generator escapes `<`, `>`, and `&` to their `\u` form
so a tile name or description cannot smuggle a `</script>` close.
The lint validates every block parses, has
`@context: "https://schema.org"`, and only uses types on the
allowlist.

## Internal link graph (Phase E)

Every tile shell links:

- Up to the group shell (breadcrumb).
- Up to the home (wordmark).
- Sideways to 3-6 related tiles via the curated `RELATED` registry
  in [../scripts/related-tiles.mjs](../scripts/related-tiles.mjs)
  (a build-time-only module the SPA never sees; lifted out of
  tile-meta.js on 2026-05-18 so the runtime tile-meta.js stops
  growing with the editorial map). The registry covers 2,112 of the
  2,336 tiles; the catalog outgrew the Phase E expansion that once
  covered it entirely. The remaining 224, and the 186 curated
  entries that hold fewer than three links, are filled out at build
  time by ranking the tile's own name against its group siblings
  through the same `rankTools` the search box uses. Until
  2026-08-30 the fallback was "the first 5 in the same group", which
  handed every uncurated tile in a group the same five links and
  left 482 tiles receiving no related link from any tile page; the
  ranked fallback brought that to 269, and the heaviest receiver
  dropped from 50 links to 30.
- Sideways *into* every tile, which the per-tile lists alone do not
  guarantee. `relatedGraph` in the shell builder runs one pass over
  the whole catalog after the per-tile lists are built: each tile
  that received no link is appended to the list of the one group
  sibling that ranks it highest and still has room under the cap of
  six. 314 of the 315 find a host; `historical-pricing` cannot,
  being the only tile in group Q. The graph now carries 8,214 edges
  across 2,336 tiles, a mean of 3.5 inbound links per tile, and the
  heaviest receiver is unchanged at 30.
- Sideways from the SPA's hash-route view by way of the canonical
  link.
- Hub to hub. Until 2026-08-31 the group hubs cross-linked only by SPA
  hash (`../../#group=E`), which is a fragment and not a crawlable URL,
  so hub-to-hub link equity did not flow at all --
  [../specs/scope-one-box.md](../specs/scope-one-box.md) records that
  as one of three measured facts constraining the navigation. Each hub
  now carries an "Other trades" section linking the other 20 as real
  URLs with their live counts. Addition, which the charter names as the
  safe half; the home nav is untouched. `check-shells` fails a hub that
  drops a sibling.

The curated registry seeded the highest-traffic semantic edges
first (the spec.md §10 / spec-v3 §HVAC / v6 §F worked-example
sequences the citation graph already records) and filled in the
long tail in the Phase E third expansion. The
[../scripts/check-related-tiles.mjs](../scripts/check-related-tiles.mjs)
lint validates every curated entry (real TOOLS id, no self-
reference, no duplicates, cap 6 per §9.1); it says nothing about
coverage, which is what
[../test/unit/related-tiles-fallback.test.js](../test/unit/related-tiles-fallback.test.js)
now holds -- including the assertion that uncurated tiles in a group
must not all end up with the same list, and that every tile but
`historical-pricing` receives at least one inbound link.

## Not-found page

[../scripts/build-shells.mjs](../scripts/build-shells.mjs) emits
`dist/404.html`. Cloudflare Pages serves it, with a 404 status, for any
path that matches no file -- a retired tile id, a mistyped URL, a stale
external link into a catalog that has renumbered twice. The site
shipped none until 2026-08-31, so those readers got the platform's
default: no wordmark, no search, no way back into 2,336 calculators.

Every path on the page is **root-absolute**. It is served AT THE MISSED
URL, so a relative `styles.css` would resolve to `/tools/typo/styles.css`
and 404 alongside it -- an unstyled page in the moment a reader is
already lost. It carries `noindex,follow`: a 404 that invites indexing
is a 404 in the index. It is not in the sitemap and nothing links to it,
which is why [../scripts/check-dist.mjs](../scripts/check-dist.mjs)
exempts it from the orphan check -- a 404 page reached by a link is a
broken link.

`check-shells` lints it under the group cap and additionally fails on
any relative path, a missing noindex, or a missing link to `/tools/`.

## Sitemap (Phase F)

[../sitemap.xml](../sitemap.xml) is regenerated at build time by
the shell builder. It enumerates:

- The home URL (`/`).
- One URL per group shell.
- One URL per tile shell.

Each URL carries `<changefreq>` of `weekly` for home and `monthly`
for groups and tiles, and `<priority>` of 1.0 home /
0.8 group / 0.7 tile. (The changelog page that earlier carried its
own sitemap entry was retired in the search-first home refactor.)

`<lastmod>` per URL (2026-09-01). It used to be the build timestamp
from `dist/build-info.json`, on every URL. The site rebuilds on every
push, so a crawler saw all 1,827 pages claiming to have changed today,
every day, whatever had actually changed -- next to a `<changefreq>` of
`monthly` on the same URL. A lastmod that demonstrably does not track
content is worse than none: the signal gets dropped for the whole
sitemap, and the pages that really did change lose the one hint saying
so.

The date now comes from [../scripts/page-lastmod.json](../scripts/page-lastmod.json),
a committed ledger holding, for each URL, a hash of the bytes that URL
serves and the date that hash was last stamped. A page whose bytes have
not moved keeps its date. The home entry hashes `index.html` together
with `tools-data.js`, because the frame alone never changes when a tile
is added and the home page visibly does.

Re-stamp with `npm run stamp:lastmod` after a build and commit the
result. `npm run check:lastmod` runs in the integration job, after the
build, and fails if `dist/` has drifted from the ledger -- naming the
URLs -- so a changed page cannot ship with a stale date. It is in the
integration job and not the lint job for the reason
[performance.md](performance.md) gives about the per-module budget: the
lint job runs before any build, and a gate that reads `dist/` there
reads nothing. The first stamp dated all 1,827 URLs to the day the
ledger was created, which is all that was knowable then; every URL that
has not changed since keeps that date, and the ledger converges on the
truth from there.

`check-shells` matches the sitemap against `dist/` in both
directions: every `<loc>` must have a page behind it, and every
built tile, group and the catalog hub must appear in the sitemap.
The two are generated from the same TOOLS list one after the
other, which is the same "generated together" reasoning that once
let a tampered data shard through -- generated together is not
checked together. A dangling `<loc>` is a 404 handed to a crawler;
a shell missing from the sitemap is a page no crawler is told
about.

[../robots.txt](../robots.txt) is unchanged from pre-v13: it allows
all crawlers and points at the sitemap. No `Disallow` directive,
no crawl delay, no AI-specific opinion.

## Performance budgets (Phase H)

Per-shell targets:

- LCP < 0.8 s on simulated 4G (Cloudflare edge serves < 6 KB
  gzipped HTML with one CSS load).
- FCP < 0.6 s.
- TBT 0 ms (shells carry no JavaScript).
- CLS < 0.01.

Payload caps enforced by the
[../scripts/check-shells.mjs](../scripts/check-shells.mjs) lint:

- Tile shell: 6 KB gzipped.
- Group shell: 12 KB gzipped.

Live measurements at Phase H close: tile shells ~1.8 KB gzipped /
5.4 KB raw; group shells ~3.9 KB gzipped / 15.2 KB raw. The home
view's 100 KB-after-gzip budget is unchanged; shells are separate
documents.

[../lighthouserc.json](../lighthouserc.json) audits the home URL,
five SPA hash URLs (one tile per representative group), two tile
shells (`wire-ampacity`, `friction-loss`), and one group shell
(`electrical`). The Lighthouse CI workflow in
[../.github/workflows/ci.yml](../.github/workflows/ci.yml) runs
`npm ci` + `npm run build` before `lhci autorun` so `dist/`
exists at audit time.

## Measurement (Phase I)

The site does not change its no-telemetry posture. Measurement is
source-side only:

- **Cloudflare edge metrics**: zero-cookie, aggregated. Existing
  pre-v13.
- **Google Search Console** (maintainer-side): aggregate
  impressions, click-throughs, and search-query strings for the
  site. Verified via the DNS TXT record (preferred) or the HTML
  file fallback. The verification artifact is a one-time
  bootstrap; no runtime instrumentation reaches the visitor.
- **Bing Webmaster Tools** (maintainer-side): same posture.

Monthly aggregate impressions and click-through counts are recorded
in [seo-log.md](seo-log.md) per release cycle. The log is the same
shape as the v6 §6 recheck log: date, observed value, note. No
analytics SDK, no event tracking, no pageview beacons, no
remarketing tags, no conversion pixels, no A/B testing of title or
description copy.

## What v13 does not do

- No server-side rendering at request time. Shells are static at
  build time.
- No prerendering framework (Next, Astro, Eleventy, Hugo). The
  shell generator is a small Node script using only built-ins.
- No AMP, no PWA install prompts.
- No `hreflang` (US-only per spec.md / spec-v12 §2).
- No author bylines, no review microdata.
- No backlink solicitation, no guest posting, no link exchange.
- No paid placement, ever.

## Where to look in the code

- [../scripts/build-shells.mjs](../scripts/build-shells.mjs) -- the
  generator; reads TOOLS, GROUP_NAMES, and TILE_META.
- [../scripts/check-shells.mjs](../scripts/check-shells.mjs) -- the
  Phase G lint; runs in `npm run audit`.
- [../tile-meta.js](../tile-meta.js) -- the per-tile runtime
  meta registry (group, simplified flag, field-meter flag,
  a11y verification date). Build-time only; not imported by the
  SPA today.
- [../scripts/related-tiles.mjs](../scripts/related-tiles.mjs) --
  the Phase E `RELATED` map. Build-time only; consumed by
  scripts/build-shells.mjs and validated by
  scripts/check-related-tiles.mjs.
- [../sitemap.xml](../sitemap.xml) -- generated; do not edit by
  hand (the build overwrites it).
- [../lighthouserc.json](../lighthouserc.json) -- Phase H budgets
  + shell URLs.
- [../specs/spec-v13.md](../specs/spec-v13.md) -- the source-of-
  truth spec.
