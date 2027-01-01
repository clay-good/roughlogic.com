# Patch the WebSocket dependency behind both Dependabot alerts

> **Status: LANDED.** Development dependency fix; enforced by the existing dependency override gate.

## Behavior

Dependabot alerts #23 and #24 both reach `ws@8.23.1` through
`wrangler@4.177.0` → `miniflare@5.20261217.1`. These are the latest parent
releases, and Miniflare pins that exact vulnerable version. Override `ws` to
`8.23.4` and regenerate the lockfile so clean installs receive both upstream
parser fixes.

Sources: [uncaught TypeError advisory](https://github.com/websockets/ws/security/advisories/GHSA-w7p6-25gg-jppr)
and [event loop blocking advisory](https://github.com/websockets/ws/security/advisories/GHSA-25qv-j4h4-x525).

Keep the override only while upstream requires it. The existing
`check-dependency-overrides.mjs` gate rejects an unused override, a mismatched
locked version, or an override whose exact pin all parents already request.

## Verification

Before the fix, `npm audit` reports both advisories against `ws`. After a clean
install, verify that every installed copy is `8.23.4`, the dependency override
gate passes, and `npm audit` reports no vulnerabilities. Run lint, unit tests,
the site build, and the PR's integration and accessibility checks before merge.
