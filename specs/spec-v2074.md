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
unit, build, and PR checks.

For the Green Book publication metadata, use AASHTO's public Committee on
Design resources page instead of its store. Record precisely that the committee
still lists the 2018 seventh edition on January 1, 2027; do not claim a human
store check or a comparison of licensed requirements. Keep `next_expected: 2027-01` so the existing 92-day acknowledgement expires and requires rechecking.

The IRC picker integration test must use explicit dates: before South Carolina's
January 1, 2027 adoption it shows IRC 2021 and the upcoming 2024 edition; on
that date it shows IRC 2024 without a future-adoption message. Both cases keep
the unsigned-row warning. The test must not depend on the CI machine's date.
