# Preserve navigation while input state is waiting to save

> **Status: LANDED.** Platform fix; covered by `test/unit/hash-state.test.js`.

## Behavior

Input changes wait 100 ms before updating the URL. If a reader navigates during
that delay, the old calculator's timer currently replaces the destination hash
with its own input state. The page and its bookmark can then disagree.

Only save a pending edit while its input region remains connected and the hash
still matches the one observed when the edit was scheduled. A changed route,
changed parameters on the same calculator, or a removed region cancels that
write. Edits on the current calculator keep the existing encoding and debounce.

## Verification

Use controlled timers to schedule an edit, then navigate home, to another
calculator, or to new parameters on the same calculator before flushing.
Assert that the destination survives. Also test a detached region with an
unchanged hash. Existing hash tests verify normal input-state writes.
Run lint, unit tests, and the site build before opening the PR.
