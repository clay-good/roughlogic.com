# Disclose the published IECC 2027 edition

> **Status: LANDED.** Citation maintenance; covered by `test/unit/verified-on-ledger.test.js`.

ICC's [Digital Codes catalog](https://codes.iccsafe.org/content/IECC2027V1.0)
now offers IECC 2027, version December 2026. The source ledger must name that
published edition instead of continuing to predict its release.

Keep the existing IECC 2024 calculations and 2021 options. Publication metadata
does not establish that the new edition's requirements are equivalent. Disclose
the 2027 edition and the unverified comparison on the lighting power density,
duct leakage, and blower-door tiles, and in the electrical data manifest.

Verify that the cycle record, ledger, manifest generator, and tile disclosures
agree. Regenerate citation shards and page dates, then run the existing lint,
unit, build, and PR checks. The separate Green Book verification remains pending.
