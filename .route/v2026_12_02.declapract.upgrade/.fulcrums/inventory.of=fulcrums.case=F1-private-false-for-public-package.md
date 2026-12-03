# F1-private-false-for-public-package

## .the fork
the upgrade backfilled `"private": true` (practice `provision-github/bad-practices/implicit-package-privacy`, which fails closed on an absent key). options:
- (a) keep `true` — the repo goes private on the next provision apply; `npm publish` refuses
- (b) set `"private": false` — explicit public

## .taken
(b). evidence: `gh repo view` → `PUBLIC`; `npm view declastruct version` → `1.9.2`. the practice accepts any explicit boolean, so `false` stays stable across future upgrades.

## .rework
clean: one key in package.json.

## .confidence
97%. residual: whether the owner wants declastruct private from here on. no signal says so.

## .where
package.json; read by provision/github.repo/resources.ts (`visibility`) and npm publish.

## .verdict
ruled by the director, 2026-12-02: kept as guessed.
