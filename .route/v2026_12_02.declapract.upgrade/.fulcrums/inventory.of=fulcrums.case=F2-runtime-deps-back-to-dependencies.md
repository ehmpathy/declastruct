# F2-runtime-deps-back-to-dependencies

## .the fork
two practices moved runtime deps out of `dependencies`:
- `rhachet.bad-practice.prod-deps` → `rhachet-artifact-git` to devDependencies
- `tests-any.bad-practice.dev-tool-in-dependencies` → `tsx` out of dependencies

options:
- (a) accept — consumers who `npm install declastruct` lack both
- (b) return both to `dependencies`
- (c) `rhachet-artifact-git` as a `peerDependency` (+ devDependency), `tsx` back to `dependencies`

## .taken
(b). evidence: built `dist/contract/cli/apply.js` and `plan.js` call `require("rhachet-artifact-git")`; `bin/run` opens with `#!/usr/bin/env tsx`; the published `1.9.2` lists both in `dependencies`. (b) restores main's shape exactly.

## .rework
clean: package.json sections + lockfile. the clamp test accepts `peerDependencies` already, so (c) needs no test change.

## .confidence
75%. lowered from 90% after the practices were read:
- both practices will flag (b) and re-fire on the next upgrade. the clamp `src/contract/dependencies.integration.test.ts` goes red when they do, so the regression cannot ship silently, but each upgrade will need the cure again.
- (c) complies with `rhachet/prod-deps` (its premise names peer deps as fine), and npm ≥7 and pnpm auto-install peers. it changes the published contract for consumers on an old npm or yarn 1. `tsx` has no compliant form short of an upstream exemption.

## .where
package.json `dependencies`; clamp: `src/contract/dependencies.integration.test.ts`.

## .verdict
ruled by the director, 2026-12-02: kept as guessed.
