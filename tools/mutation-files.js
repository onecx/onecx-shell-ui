// Lists the sources to mutate for the changes since a base ref, comma separated for `stryker run --mutate`.
const { existsSync } = require('node:fs')
const { mergeBase, readChanges } = require('./mutation-changes.js')

// Sources are mutated, test code and generated clients are not. `stryker.config.mjs` uses the same lists.
const SOURCE_DIRECTORIES = ['src/app', 'src/scope-polyfill']
const TEST_SUFFIXES = ['spec', 'harness', 'fixtures', 'fake']
const NOT_MUTATED_SUFFIXES = [...TEST_SUFFIXES, 'd']
const GENERATED = 'src/app/shared/generated/'
const SOURCE_PATH = new RegExp(`^(${SOURCE_DIRECTORIES.join('|')})/.+\\.ts$`)
// `--mutate` would split other names or read them as a pattern.
const SAFE_NAME = /^[\w./-]+$/
const NOT_MUTATED = new RegExp(`\\.(${NOT_MUTATED_SUFFIXES.join('|')})\\.ts$`)
const TEST = new RegExp(`\\.(${TEST_SUFFIXES.join('|')})\\.ts$`)

const isSource = (file) => SOURCE_PATH.test(file) && !NOT_MUTATED.test(file) && !file.startsWith(GENERATED)
const isTest = (file) => file.startsWith('src/') && TEST.test(file)

// The names a spec path can stand for: `a-b.c` gives `a-b.c`, `a-b` and `a`.
function stems(path) {
  const shorter = path.replace(/[.-][^./-]*$/, '')
  return shorter === path ? [path] : [path, ...stems(shorter)]
}

// `a.b.spec.ts`, `a-b.spec.ts` and `a.harness.ts` test `a.ts`, `a.component.ts` and the like. The scope polyfill keeps
// its specs under `src/app`.
function testedSource(test, exists) {
  return stems(test.replace(TEST, ''))
    .flatMap((stem) => [stem, stem.replace('src/app/scope-polyfill/', 'src/scope-polyfill/')])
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

if (require.main === module) {
  const changes = readChanges(mergeBase(process.argv[2] ?? 'origin/main'))
  process.stdout.write(
    mutationPlan(changes, existsSync)
      .sources.map(({ file }) => file)
      .join(',')
  )
}

module.exports = { mutationPlan, SOURCE_DIRECTORIES, NOT_MUTATED_SUFFIXES, GENERATED }
