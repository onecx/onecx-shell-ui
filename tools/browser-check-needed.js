// Prints `false` if the pull request changes documentation only, otherwise `true`. Used by browser-check.yml.
const { execFileSync } = require('node:child_process')

const isDocumentation = (file) =>
  !/^(src|pre_loaders)\//.test(file) && (file.endsWith('.md') || /^docs\/.*\.(adoc|png|svg|yml)$/.test(file))

/** An empty list means that the changes are unknown: check. */
function browserCheckNeeded(changed) {
  return changed.length === 0 || !changed.every(isDocumentation)
}

if (require.main === module) {
  // A pull request is checked out as the merge of its base (the first parent) and its head.
  const base = process.argv[2] ?? 'HEAD^1'
  const diff = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, 'HEAD'], { encoding: 'utf8' })
  process.stdout.write(String(browserCheckNeeded(diff.split('\0').filter(Boolean))))
}

module.exports = { browserCheckNeeded }
