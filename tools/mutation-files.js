// Lists the sources to mutate for the changes since a base ref, comma separated for `stryker run --mutate`.
const { execFileSync } = require('node:child_process')
const { existsSync } = require('node:fs')

const isSource = (file) =>
  /^src\/(app|scope-polyfill)\/.+\.ts$/.test(file) &&
  !/\.(spec|harness|d)\.ts$/.test(file) &&
  !file.startsWith('src/app/shared/generated/')

// `a.b.spec.ts` and `a-b.spec.ts` test `a.b.ts`, `a-b.ts` or `a.ts`. The scope polyfill keeps its specs under `src/app`.
function testedSource(spec, exists) {
  const path = spec.slice(0, -'.spec.ts'.length)
  const paths = [path, path.replace('src/app/scope-polyfill/', 'src/scope-polyfill/')]
  let shortened = paths
  while (shortened.every((candidate) => /[^/]$/.test(candidate))) {
    const found = shortened.map((candidate) => `${candidate}.ts`).find(exists)
    if (found) {
      return found
    }
    const next = shortened.map((candidate) => candidate.replace(/[.-][^./-]*$/, ''))
    if (next[0] === shortened[0]) {
      return
    }
    shortened = next
  }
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

module.exports = { mutationFiles }
