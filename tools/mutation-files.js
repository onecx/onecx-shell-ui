// Lists the sources to mutate for the changes since a base ref, comma separated for `stryker run --mutate`.
const { execFileSync } = require('node:child_process')
const { existsSync } = require('node:fs')

// Sources are mutated, test code and generated clients are not. `stryker.config.mjs` uses the same lists.
const SOURCE_DIRECTORIES = ['src/app', 'src/scope-polyfill']
const NOT_MUTATED_SUFFIXES = ['spec', 'harness', 'fixtures', 'fake', 'd']
const GENERATED = 'src/app/shared/generated/'
// Also keeps names out that `--mutate` would split or read as a pattern.
const SOURCE_PATH = new RegExp(`^(${SOURCE_DIRECTORIES.join('|')})/[\\w./-]+\\.ts$`)
const NOT_MUTATED = new RegExp(`\\.(${NOT_MUTATED_SUFFIXES.join('|')})\\.ts$`)

const isSource = (file) => SOURCE_PATH.test(file) && !NOT_MUTATED.test(file) && !file.startsWith(GENERATED)

// The names a spec path can stand for: `a-b.c` gives `a-b.c`, `a-b` and `a`.
function stems(path) {
  const shorter = path.replace(/[.-][^./-]*$/, '')
  return shorter === path ? [path] : [path, ...stems(shorter)]
}

// `a.b.spec.ts` and `a-b.spec.ts` test `a.ts`, `a.component.ts` and the like. The scope polyfill keeps its specs
// under `src/app`.
function testedSource(spec, exists) {
  return stems(spec.slice(0, -'.spec.ts'.length))
    .flatMap((stem) => [stem, stem.replace('src/app/scope-polyfill/', 'src/scope-polyfill/')])
    .flatMap((stem) => ['', '.component', '.service', '.utils'].map((type) => `${stem}${type}.ts`))
    .find((candidate) => isSource(candidate) && exists(candidate))
}

/** A changed spec selects the source it tests, so a weakened test is noticed too. */
function mutationFiles(changed, exists) {
  const sources = changed.map((file) => (file.endsWith('.spec.ts') ? testedSource(file, exists) : file))
  return [...new Set(sources.filter((file) => file && isSource(file) && exists(file)))].sort()
}

if (require.main === module) {
  const base = process.argv[2] ?? 'origin/main'
  const diff = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', `${base}...HEAD`], {
    encoding: 'utf8'
  })
  process.stdout.write(mutationFiles(diff.split('\0').filter(Boolean), existsSync).join(','))
}

module.exports = { mutationFiles, SOURCE_DIRECTORIES, NOT_MUTATED_SUFFIXES, GENERATED }
