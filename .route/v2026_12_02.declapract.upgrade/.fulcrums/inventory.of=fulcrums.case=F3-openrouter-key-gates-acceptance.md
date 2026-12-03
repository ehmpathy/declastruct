# F3-openrouter-key-gates-acceptance

## .the fork
`rhachet-roles-ehmpathy@1.46.0` mechanic declares `OPENROUTER_API_KEY` for `env.test`; the repo keyrack extends that manifest. `jest.acceptance.prepare.ts` (stamped by practice `tests-node`) calls `useKeyrack({ env: access, mode: 'strict' })`, so acceptance halts in globalSetup on the absent key. no test of this repo reads it: 0 `OPENROUTER` refs in `src/` and on origin/main.

options:
- (a) a human fills the key for `test`
- (b) drop the explicit `mode: 'strict'`; `useKeyrack` derives the mode
- (c) source keyrack with a hardcoded `mode: 'lenient'`
- (d) narrow the repo keyrack `extends` to cut role manifests

## .verdict
the director ruled (a) out: no key comes, and the fleet asks no human for a live-brain key. the outcome owed is acceptance green with no `OPENROUTER_API_KEY`; the how is the driver's. on 2026-12-02 the director read the how below and kept it.

## .taken
(b): `useKeyrack({ env: access })`.

## .why
- `useKeyrack` already owns the rule: `mode = requiresAwsAuth ? 'strict' : (input?.mode ?? 'lenient')`. strict exists so an absent aws credential fails loud; declastruct declares no aws auth.
- the explicit `strict` only overrode that rule, and so turned every role key into a hard gate on the product suite.
- (b) keeps the guard where it has a purpose: a repo that declares aws auth stays strict, with no edit here.
- (c) would hardcode `lenient` and silence that aws guard too.
- (d) would strip keys the roles need for their own skills.
- the integration prepare already calls `useKeyrack` with no mode; (b) makes acceptance match it.

## .proof
- before: `rhx git.repo.test --what acceptance --against local --env test --mode apply` halted 3 times in globalSetup (`OPENROUTER_API_KEY status: absent`).
- after: same command → 7 passed, 0 failed, 0 skipped. no snapshot written or changed.
- types, format, lint green.
- no unit clamp: the prepare calls real setup leaves with no injection seam. the clamp grain is the acceptance suite itself on a host without the key, which is this host.

## .rework
clean: one line in `jest.acceptance.prepare.ts`.

## .confidence
90%. residual: the next upgrade re-stamps `strict` until upstream fixes the practice. pushed: ehmpathy/declapract-typescript-ehmpathy#912.

## .where
`jest.acceptance.prepare.ts`.
