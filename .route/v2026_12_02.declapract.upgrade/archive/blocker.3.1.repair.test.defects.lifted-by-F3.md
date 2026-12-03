# blocker: 3.1.repair.test.defects

## what blocks
the acceptance suite cannot run. its globalSetup (`jest.acceptance.prepare.ts`) sources keyrack in `strict` mode and halts before any test:

```
🔐 keyrack
   └─ ehmpathy.test.OPENROUTER_API_KEY
      ├─ status: absent 🫧
✋ some keys were not granted, yet are strictly required
```

cause: the upgrade bumps `rhachet-roles-ehmpathy` 1.35.14 → 1.46.0. the new mechanic role manifest declares `OPENROUTER_API_KEY` for `env.test`; the old one declared no `test` key. this host's keyrack has that key for `prep` only.

the stone's bar is "run tests until all pass". types, format, lint, unit (97), and integration (70 + the new 3-case clamp) pass. acceptance is unverified, and so is its snapshot `invoke.acceptance.test.ts.snap`.

## what i tried
- confirmed the halt three times, on the final tree; the same key each time.
- read both sides of main: main also sourced `strict` and also extended the mechanic manifest, so the role bump is the cause.
- `rhx keyrack status --owner ehmpath`: `ehmpathy.prep.OPENROUTER_API_KEY` present, no `test` entry.
- refused two levers as not mine to pull:
  - a fill of the credential: a secret value is human-owned.
  - a switch of acceptance to `lenient`: a workaround that quiets the gate while the cause stands. it edits a practice-owned file the next upgrade reverts. and it is the open half of fulcrum F3.
- no second opinion sought: a credential wall is foreman-only.
- closed all else while blocked: D1 and D2 fixed and clamped (proven red without the cures); H10's ci build step applied; 7/7 self-reviews promised; four reseed dreams caught.

## what i need
one of:

1. **(recommended, fulcrum F3 option a)** fill the key for `test`, likely the same value as `prep`:
   ```sh
   rhx keyrack set --owner ehmpath --key OPENROUTER_API_KEY --env test --vault <vault>
   ```
   and ensure ci can supply it: a github secret `OPENROUTER_API_KEY` on the repo or the `ehmpathy` org. then i rerun:
   ```sh
   rhx git.repo.test --what acceptance --against local --env test --mode apply
   ```

2. **(fulcrum F3 option b)** say "use lenient", and i set `useKeyrack({ env: access, mode: 'lenient' })` in `jest.acceptance.prepare.ts`. it unblocks with no secret, but the next declapract upgrade will restore `strict`.

## fulcrum
`.fulcrums/inventory.of=fulcrums.case=F3-openrouter-key-gates-acceptance.md`, 70%, clean rework.
