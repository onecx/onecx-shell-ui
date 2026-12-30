// Lists the sources to mutate for the changes since a base ref, comma separated for `stryker run --mutate`.
const { existsSync } = require('node:fs')
const { mergeBase, readChanges } = require('./mutation-changes.js')

// Every `.ts` file under `src/` is mutated, except these. `stryker.config.mjs` uses the same lists.
const TEST_SUFFIXES = ['spec', 'harness', 'fixtures', 'fake']
const NOT_MUTATED_SUFFIXES = [...TEST_SUFFIXES, 'd']
const GENERATED = 'src/app/shared/generated/'
const START_FILES = ['src/main.ts', 'src/bootstrap.ts']
// vitest.config.mts does not measure the coverage of these either.
const TEST_SUPPORT = ['src/test-setup.ts', 'src/app/a11y/axe-helper.ts']
const NOT_MUTATED_FILES = [...START_FILES, ...TEST_SUPPORT]
// `--mutate` would split other names or read them as a pattern.
const SAFE_NAME = /^[\w./-]+$/
const NOT_MUTATED = new RegExp(`\\.(${NOT_MUTATED_SUFFIXES.join('|')})\\.ts$`)
// The names in mutated code. With them, a spec could fail because a mutant is active, whatever the mutant does.
const STRYKER_NAME = /__stryker|stry(MutAct|Cov|NS)_/i
const TEST = new RegExp(`\\.(${TEST_SUFFIXES.join('|')})\\.ts$`)

const isExcluded = (file) => NOT_MUTATED.test(file) || NOT_MUTATED_FILES.includes(file) || file.startsWith(GENERATED)
const isSource = (file) => /^src\/.+\.ts$/.test(file) && !isExcluded(file)
const isTest = (file) => file.startsWith('src/') && TEST.test(file)

// The names a spec path can stand for: `a-b.c` gives `a-b.c`, `a-b` and `a`.
function stems(path) {
  const shorter = path.replace(/[.-][^./-]*$/, '')
  return shorter === path ? [path] : [path, ...stems(shorter)]
}

// `a.b.spec.ts`, `a-b.spec.ts` and `a.harness.ts` test `a.ts`, `a.component.ts` and the like. A spec
// under `src/app` can also test a source outside of it: `src/app/lib/a.spec.ts` tests `src/lib/a.ts`.
function testedSource(test, exists) {
  return stems(test.replace(TEST, ''))
    .flatMap((stem) => [stem, stem.replace('src/app/', 'src/')])
    .flatMap((stem) => ['', '.component', '.service', '.utils'].map((type) => `${stem}${type}.ts`))
    .find((candidate) => isSource(candidate) && exists(candidate))
}

// The sources that changed, by path, with their path before the change if they were a source then.
function changedSources(changes) {
  const sources = changes.filter(({ after }) => after && isSource(after))
  const unsafe = sources.find(({ after }) => !SAFE_NAME.test(after))
  if (unsafe) {
    throw new Error(`Rename ${unsafe.after}: use only letters, digits, "_", "-" and "." in names of sources.`)
  }
  return new Map(sources.map(({ before, after }) => [after, before && isSource(before) ? before : undefined]))
}

// Whether a file existed in the merge base, at that path.
function existedBefore(changes, exists) {
  const old = new Set(changes.map(({ before }) => before))
  const added = new Set(changes.map(({ after }) => after))
  return (file) => old.has(file) || (exists(file) && !added.has(file))
}

// The sources each changed test file tests. A test that existed in the merge base is also matched with the sources of
// that time: they may have moved, or a new source may have a name that fits the test better.
function changedTests(changes, exists) {
  const existed = existedBefore(changes, exists)
  const moved = new Map(changes.filter(({ before }) => before).map(({ before, after }) => [before, after]))
  const nowAt = (source) => (moved.has(source) ? moved.get(source) : source)
  return changes
    .filter(({ before, after }) => [before, after].some((file) => file && isTest(file)))
    .map(({ before, after }) => {
      const tests = [...new Set([before, after])].filter((file) => file && isTest(file))
      const former = before && isTest(before) ? nowAt(testedSource(before, existed)) : undefined
      const sources = [former, ...tests.map((test) => testedSource(test, exists))].filter(
        (file) => file && isSource(file)
      )
      return { test: after ?? before, existed: Boolean(before), sources }
    })
}

/**
 * The sources to mutate. `before` is the path in the merge base, if the source existed. `testsChanged` says that a test
 * that existed before was changed, moved or deleted, so it may notice less than before. `unmatched` lists the changed
 * test files without a source of that name, `notMutated` the other changed files under `src/`.
 */
function mutationPlan(changes, exists) {
  const changed = changedSources(changes)
  const tests = changedTests(changes, exists)
  const weakened = new Set(tests.filter(({ existed }) => existed).flatMap(({ sources }) => sources))
  const files = [...new Set([...changed.keys(), ...tests.flatMap(({ sources }) => sources)])].sort()
  const paths = changes.map(({ before, after }) => after ?? before)
  return {
    sources: files.map((file) => ({
      file,
      before: changed.has(file) ? changed.get(file) : file,
      testsChanged: weakened.has(file)
    })),
    unmatched: tests.filter(({ sources }) => sources.length === 0).map(({ test }) => test),
    notMutated: paths.filter((file) => file.startsWith('src/') && !isTest(file) && !isSource(file))
  }
}

/** The changed files under `src/` that contain a name of Stryker. `read` returns the content of a file. */
const namesStryker = (changes, read) =>
  changes.map(({ after }) => after).filter((file) => file?.startsWith('src/') && STRYKER_NAME.test(read(file)))

if (require.main === module) {
  const changes = readChanges(mergeBase(process.argv[2] ?? 'origin/main'))
  process.stdout.write(
    mutationPlan(changes, existsSync)
      .sources.map(({ file }) => file)
      .join(',')
  )
}

module.exports = { mutationPlan, namesStryker, NOT_MUTATED_FILES, NOT_MUTATED_SUFFIXES, GENERATED }
