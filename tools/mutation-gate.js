// Fails when a change leaves mutants undetected: on its own lines, or because it weakens a test. Compares HEAD with its
// merge base with a base ref: `node tools/mutation-gate.js origin/main`. See docs/testing/mutation.md.
const { appendFileSync, existsSync, readFileSync } = require('node:fs')
const { parseAccepted } = require('./mutation-accepted.js')
const { mergeBase, readChanges, readLines } = require('./mutation-changes.js')
const { mutationPlan } = require('./mutation-files.js')
const { runStryker, runStrykerAt } = require('./mutation-run.js')
const { mutationSummary } = require('./mutation-summary.js')
const { newlyUndetected, sortMutants, verdictText } = require('./mutation-verdict.js')

const unique = (values) => [...new Set(values)]

/**
 * `mutate` and `mutateBase` run Stryker on a list of files, in HEAD and in the merge base, and return its report. The
 * merge base is only mutated for sources whose tests changed and that have undetected mutants on untouched lines.
 */
function check({ plan, entries, linesOf, mutate, mutateBase }) {
  if (plan.sources.length === 0) {
    const nothing = { hidden: [], changed: [], weakened: [], accepted: [], unused: [], unmatched: plan.unmatched }
    return { failed: false, text: `${verdictText(nothing)}\nNo source to mutate.\n` }
  }
  const sources = new Map(plan.sources.map((source) => [source.file, { ...source, lines: linesOf(source) }]))
  const report = mutate([...sources.keys()])
  const sorted = sortMutants(report, sources, entries)
  const baseFiles = unique(sorted.suspects.map(({ file }) => sources.get(file).before))
  const weakened = baseFiles.length > 0 ? newlyUndetected(sorted.suspects, mutateBase(baseFiles), sources) : []
  return {
    failed: sorted.hidden.length + sorted.changed.length + weakened.length > 0,
    text: `${verdictText({ ...sorted, weakened, unmatched: plan.unmatched })}\n${mutationSummary(report)}`
  }
}

// An entry for a deleted or moved file cannot match, whatever is mutated.
const orphaned = (entries) => entries.filter(({ file }) => !existsSync(file)).map(({ file }) => `- ${file}\n`)

function run(base) {
  const from = mergeBase(base)
  const entries = parseAccepted(readFileSync('tools/mutation-accepted.json', 'utf8'))
  const { failed, text } = check({
    plan: mutationPlan(readChanges(from), existsSync),
    entries,
    linesOf: (source) => readLines(from, source),
    mutate: (files) => runStryker('.', files),
    mutateBase: (files) => runStrykerAt(from, files)
  })
  const orphans = orphaned(entries)
  const note =
    orphans.length > 0 ? `\nEntries of tools/mutation-accepted.json without a file:\n\n${orphans.join('')}` : ''
  return { failed, text: text + note }
}

function runSafely(base) {
  try {
    return run(base)
  } catch (error) {
    return { failed: true, text: `## Mutation check: failed\n\nIt could not run: ${error.message}\n` }
  }
}

if (require.main === module) {
  const { failed, text } = runSafely(process.argv[2] ?? 'origin/main')
  process.stdout.write(text)
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, text)
  }
  process.exitCode = failed ? 1 : 0
}

module.exports = { check }
