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

// The source each changed test file tests now. A test may be named after the former path of a moved source.
function changedTests(changes, exists) {
  const moved = new Map(changes.filter(({ before, after }) => before && after).map((c) => [c.before, c.after]))
  const known = (file) => exists(file) || moved.has(file)
  return changes.flatMap(({ before, after }) =>
    [...new Set([before, after])]
      .filter((test) => test && isTest(test))
      .map((test) => ({ test, existed: Boolean(before), source: testedSource(test, known) }))
      .map((entry) => ({ ...entry, source: moved.get(entry.source) ?? entry.source }))
  )
}

/**
 * The sources to mutate. `before` is the path in the merge base, if the source existed. `testsChanged` says that a test
 * that existed before was changed, moved or deleted, so it may notice less than before. `unmatched` lists the changed
 * test files without a source of that name.
 */
function mutationPlan(changes, exists) {
  const changed = changedSources(changes)
  const tests = changedTests(changes, exists)
  const weakened = new Set(tests.filter(({ existed }) => existed).map(({ source }) => source))
  const files = [...new Set([...changed.keys(), ...tests.map(({ source }) => source)])].filter(Boolean).sort()
  return {
    sources: files.map((file) => ({
      file,
      before: changed.has(file) ? changed.get(file) : file,
      testsChanged: weakened.has(file)
    })),
    unmatched: tests.filter(({ source }) => !source).map(({ test }) => test)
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
