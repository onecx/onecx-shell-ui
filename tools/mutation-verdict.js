// Decides which mutants of a pull request run block it, see docs/testing/mutation.md.
const { existsSync } = require('node:fs')
const { applyAccepted, oneLine } = require('./mutation-accepted.js')
const { allMutants, describe, isStatic, isUndetected } = require('./mutation-summary.js')

// Only a Stryker comment or setting ignores a mutant that is not static.
const isHidden = (mutant) => mutant.status === 'Ignored' && !isStatic(mutant)

// The parser of Stryker ends a line at these characters, git does not: the line numbers of the two would differ.
const OTHER_LINE_BREAK = /\r(?!\n)|\u2028|\u2029/

// `original` is the text of the whole lines the mutant is on, `mutated` the same lines with the mutant.
function withText(report, mutant) {
  const { start, end } = mutant.location
  const { source } = report.files[mutant.file]
  if (OTHER_LINE_BREAK.test(source)) {
    throw new Error(`${mutant.file} contains a line break other than LF or CRLF, remove or escape it`)
  }
  const lines = source.split('\n').slice(start.line - 1, end.line)
  const text = lines.join('\n')
  const rest = lines.at(-1).slice(end.column - 1)
  const mutated = `${text.slice(0, start.column - 1)}${mutant.replacement}${rest}`
  return { ...mutant, original: oneLine(text), mutated: oneLine(mutated) }
}

/**
 * Sorts the undetected mutants of the pull request. `sources` maps each mutated file to its entry of the mutation plan
 * and its `lines`. `suspects` were not touched, but a test of their source was: they block if the merge base detects
 * them.
 */
function sortMutants(report, sources, entries) {
  const mutants = allMutants(report).map((mutant) => withText(report, mutant))
  const { accepted, open, unused } = applyAccepted(mutants.filter(isUndetected), entries)
  const isChanged = ({ file, location: { start, end } }) => sources.get(file).lines.touches(start.line, end.line)
  const untouched = open.filter((mutant) => !isChanged(mutant))
  return {
    hidden: mutants.filter(isHidden),
    changed: open.filter(isChanged),
    suspects: untouched.filter(({ file }) => sources.get(file).testsChanged),
    accepted,
    unused: unused.filter(({ file }) => sources.has(file) || !existsSync(file))
  }
}

const identity = (file, { location: { start, end }, mutatorName, replacement }, lineBefore) =>
  JSON.stringify([
    file,
    lineBefore(start.line),
    start.column,
    lineBefore(end.line),
    end.column,
    mutatorName,
    replacement
  ])

/** The suspects that are not undetected in the merge base too. Lines are matched through the diff. */
function newlyUndetected(suspects, baseReport, sources) {
  const known = allMutants(baseReport).filter(isUndetected)
  const before = new Set(known.map((mutant) => identity(mutant.file, mutant, (line) => line)))
  return suspects.filter((mutant) => {
    const source = sources.get(mutant.file)
    return !before.has(identity(source.before, mutant, source.lines.before))
  })
}

const listed = (mutant) => `${describe(mutant)}: \`${mutant.original}\` became \`${mutant.mutated}\``

const section = (title, lines) => (lines.length > 0 ? [title, '', ...lines, ''] : [])

const files = (paths) => paths.map((path) => `- ${path}`)

/** The result of the check, as a flag and as Markdown. */
function verdict({ hidden = [], changed = [], weakened = [], accepted = [], unused = [], unmatched, notMutated }) {
  const failed = hidden.length + changed.length + weakened.length > 0
  const lines = [
    `## Mutation check: ${failed ? 'failed' : 'passed'}`,
    '',
    ...section('No test notices these mutants on lines this pull request adds or changes:', changed.map(listed)),
    ...section(
      'The tests noticed these mutants before this pull request changed the tests, and do not any more:',
      weakened.map(listed)
    ),
    ...section('A Stryker comment or setting hides these mutants. Remove it:', hidden.map(listed)),
    ...section('Accepted in tools/mutation-accepted.json:', accepted.map(listed)),
    ...section(
      'Entries of tools/mutation-accepted.json that match no undetected mutant. A person should remove them:',
      unused.map(
        ({ file, mutator, original, mutated }) => `- ${file} ${mutator}: \`${original}\` became \`${mutated}\``
      )
    ),
    ...section('Changed test files without a source of that name, not checked:', files(unmatched)),
    ...section('Changed files this check cannot judge:', files(notMutated))
  ]
  return { failed, text: lines.join('\n') }
}

module.exports = { newlyUndetected, sortMutants, verdict }
