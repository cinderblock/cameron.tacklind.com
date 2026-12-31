# Issues

## Simulation tests fail intermittently with 12 Playwright workers

**Saw (2026-12-30):** On a 24-thread Linux host, with Playwright's default 12 workers, two of three full runs failed, each time in different tests: "Motor simulation › holds its speed under load, except in open loop" and "› stops while held, and carries on when let go" (`Timeout 15000ms exceeded while waiting on the predicate`; screenshots were being taken at the same time), then "Blower simulation › starts paused with reduced motion" (`element(s) not found`). With `--workers=6` all 39 passed.

**Reproduce:** `bun run test --project=chromium --project=hosting` a few times on a busy machine.

**Why it matters:** A red run doesn't mean a real break, so real failures are easier to dismiss.
