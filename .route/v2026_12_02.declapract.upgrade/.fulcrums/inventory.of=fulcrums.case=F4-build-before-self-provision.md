# F4-build-before-self-provision

## .the fork
the practice's `.declastruct.yml` dropped `npm run build` before plan and apply. that is right for a consumer repo: npm ships declastruct with `dist/`. this repo self-links (`"declastruct": "link:."`), so `bin/run` needs a local `dist/`. options:
- (a) restore `npm run build` before plan and apply in this repo's `.declastruct.yml`
- (b) change the self-link or the bin so the cli runs from `src/` via tsx
- (c) leave it; the PR's provision check stays red

## .taken
(a). smallest change; it restores the prior behavior, which worked. a later upgrade may drop it again, so the upstream practice owes a fix that admits a self-linked repo (a reseed dream).

## .rework
clean: two workflow steps.

## .confidence
80%. residual: the practice may reassert its file on the next upgrade, and (b) may be the better root cure.

## .where
`.github/workflows/.declastruct.yml`, plan and apply jobs, after the node-modules cache restore.

## .verdict
ruled by the director, 2026-12-02: kept as guessed.
