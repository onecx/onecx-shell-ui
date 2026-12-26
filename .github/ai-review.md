Review hints for onecx-shell-ui, taken from `.github/copilot-instructions.md`.

Tests (new or changed `*.spec.ts`):

- Test behavior a user or collaborator can observe: return values, emitted values, rendered DOM, contractual calls to injected collaborators. Not private state, internal call order or debounce timer arithmetic.
- Derive scenarios from intended behavior, not from the code; never name a test after a line or branch.
- Call only the public API: no `as any` or bracket access to private or protected members.
- Mock collaborators and external modules only, never the unit under test.
- Name tests `given <state>, when <action>, then <outcome>`; one scenario per test; no loops or conditionals in the test body.

Code:

- New files and functions: functions at most 25 code lines (50 in specs), files at most 250, cyclomatic complexity at most 10, nesting at most 3, at most 3 parameters, no boolean flag parameters, no new cycles or duplication.
- No suppression comments (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `jscpd:ignore`), and no baseline or guardrail configuration changes to make a check pass.
- Cleanups of existing code must be behavior-neutral and covered by tests.
- Preloaders in `pre_loaders/` share the webpack/module-federation configuration instead of copying a preloader folder.
