Make sure to change the directory to the repository root before running commands.

Before every commit and before opening or updating a pull request, follow
[.claude/skills/verification/SKILL.md](../.claude/skills/verification/SKILL.md).

## Clean Code Guardrail

After the work is done and **before every commit**, stage your changes (`git add <files>`) and run the OneCX guardrail on them. It is a deterministic Clean Code and architecture check (function and file size, complexity, nesting, parameters, boolean flags, fan-out, cycles, duplicates, suppressions). Any non-zero exit code means: do not commit (`1` = violations, `2` = tool error; fix the setup, do not skip the check). There is no workspace task for it; run the command below from the repository root. It needs Node 20+. Keep the `NODE_OPTIONS` part, or it runs out of memory.

```sh
NODE_OPTIONS=--max-old-space-size=6144 npx --prefer-offline -y @onecx/guardrail@0.0.6 --staged
```

Use exactly version `0.0.6`: the pull request check (`.github/workflows/guardrail.yml`) uses the same one. If `npx` cannot download it, run the command again. If it still fails, do not commit and report the error. Do not use another version or another source.

Rules:

- **New code must be compliant.** New files and new functions/methods must meet all thresholds: functions and methods at most 25 non-blank, non-comment lines (50 in `*.spec.ts` / `*.test.ts`); files at most 250; cyclomatic complexity at most 10; cognitive complexity at most 15; nesting depth at most 3; at most 5 `case` branches per `switch`; at most 3 parameters; no boolean flag parameters; at most 15 non-type imports per file; no new circular dependencies; no new copy-paste.
- **Old code follows the boy scout rule.** Existing violations may stay, but no metric that is already over its limit may grow and nothing may newly cross a limit (compared against `HEAD`, or against `.guardrail-baseline.json` if present). A legacy file that is over 250 lines fails on any net growth, so put new code into a new file. Every time you touch legacy code, also leave it better than you found it: split the function you change, replace boolean flags or long parameter lists with options objects, remove a dependency cycle you run into. Keep such cleanups behaviour-neutral and covered by tests.
- **Strict is the target.** The ratchet above is a stepping stone; the goal is that the whole repository passes plain `onecx-guardrail --strict` (no `HEAD` or baseline fallback), at which point ratchet mode is dropped. Every time you change a legacy file, move it towards that: run the guardrail with `--staged --strict` (the command above with `--strict` appended) on your changes before your edit and again after. It exits `1` for legacy debt, which is expected here and does not block the commit; compare the violations it reports for the files you touched instead. The count must go down, and every violation on the lines, functions or classes you changed must be fixed. You do not have to make a whole legacy file strict-clean in one change. Pure renames and moves and import-path-only edits are exempt, so a move stays reviewable as a move. Do the cleanup behaviour-neutral and covered by tests, and put it in the same PR as the change that touched the file.
- **Never hide violations.** Do not add suppression comments (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `jscpd:ignore`, `v8 ignore`, `c8 ignore`, `istanbul ignore`, `node:coverage`) and do not edit the guardrail configuration or a baseline to make the check pass. Fix the design instead, as described in the tool output (extract functions, guard clauses, parameter objects, strategy maps, smaller modules).
- After every fix, stage the changed files again and run the whole command above again, until it prints `[ONECX-GUARDRAIL PASSED]`, then commit.
- When adding a new preloader in `pre_loaders/`, share the common webpack/module-federation config instead of copying an existing preloader folder (copies fail the duplicate-code check).

## Testing rules

These rules apply to every new or changed `*.spec.ts` file and to every new or changed `*.harness.ts` file (helper functions and fakes for specs). The Clean Code Guardrail rules above apply to these files as well (functions up to 50 lines in `*.spec.ts` files and up to 25 lines in `*.harness.ts` files, files up to 250 lines: split by scenario, share setup through small factory functions).

`npm run lint` fails if a `*.spec.ts` or `*.harness.ts` file contains one of these:

- `any` as a type, for example `as any` or `const x: any`
- `service['member']`, if `member` is private or protected
- `service as unknown as { member: string }`, `service as unknown as Record<string, unknown>` or `service as never`, if `service` has private or protected members and the cast makes them accessible (allowed for a fake class that is declared in a `*.spec.ts` or `*.harness.ts` file and does not extend the real class, and for an object that replaces an injected collaborator, for example `{ load: vi.fn() } as unknown as OtherService`)
- `if`, `switch`, `? :`, `for`, `while` or `do` inside the callback of `it` or `test` (allowed in a helper function that is declared outside of that callback, in a `*.spec.ts` or `*.harness.ts` file)
- `only`, `skip`, `todo` or `fails` on `it`, `test` or `describe`, for example `it.skip(...)`
- `ctx.skip()` or `ctx.skip('reason')` inside the callback of `it` or `test`, also inside an `if`

Lint does not find every violation of the rules below. For example, it does not report these, but they break a rule:

- `forEach`, `&&`, `||` or `??` inside the callback of `it` or `test`, if it decides what the test does or checks
- `Reflect.get(service, 'member')` or `Object.assign(service, { member: 1 })`, if `member` is private or protected

After lint passes, check your test against each rule below. If the test breaks a rule, change the test and run `npm run lint` again.

- **Test behavior, not implementation.** Assert only what a user or a collaborator can observe: return values, emitted values, rendered DOM, and calls to injected collaborators that belong to the unit's contract. Do not assert private state, internal call order or call counts of internal steps, or timer arithmetic of an internal debounce.
- **Derive scenarios from intended behavior, not from the code.** Take them from the documentation, public types and JSDoc contracts, the OpenAPI contract, and how callers use the unit. Never write a test only to "cover" a line or branch, and never name a test after a line or branch (no "covers remaining branch-only paths"). If the intended behavior is unclear, ask instead of recording what the code happens to do. A test that exposes a bug must fail until the bug is fixed.
- **Call only public API of the unit under test.** No `as any`, bracket access (`['member']`) or other access to private or protected members. Do not write a subclass of the unit under test to reach its private or protected members. If a line is only reachable through a private member, it is dead code (remove it) or the design needs a public entry point.
- **Mock only other classes, never the unit itself.** Use `vi.spyOn` and mocks on injected collaborators and external modules only. Never spy on, stub or replace methods of the unit under test.
- **Name tests as scenarios** (`given <state>, when <action>, then <outcome>`), keep one scenario per test, and structure each test as arrange, act, assert without logic (no loops or conditionals) in the test body.
- **Coverage follows from behavior.** `npm run test:ci` fails below 100% statement, branch, function or line coverage. [docs/testing/vitest.md](../docs/testing/vitest.md#coverage) lists the few files that are not measured. Reach it by testing the scenarios above; remove unreachable code instead of testing it through private access.
