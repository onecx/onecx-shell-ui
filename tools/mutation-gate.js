// Fails when a change leaves mutants undetected: on its own lines, or because it weakens a test. Compares HEAD with its
// merge base with a base ref: `node tools/mutation-gate.js origin/main`. See docs/testing/mutation.md.
const { appendFileSync, existsSync, readFileSync } = require('node:fs')
const { parseAccepted } = require('./mutation-accepted.js')
const { mergeBase, readChanges, readLines } = require('./mutation-changes.js')
const { mutationPlan } = require('./mutation-files.js')
const { runStryker, runStrykerAt } = require('./mutation-run.js')
const { mutationSummary } = require('./mutation-summary.js')
const { newlyUndetected, sortMutants, verdict } = require('./mutation-verdict.js')

const unique = (values) => [...new Set(values)]

/**
 * `mutate` and `mutateBase` run Stryker on a list of files, in HEAD and in the merge base, and return its report. The
 * merge base is only mutated for sources whose tests changed and that have undetected mutants on untouched lines.
 */
function check({ plan, entries, linesOf, mutate, mutateBase }) {
  if (plan.sources.length === 0) {
    const { failed, text } = verdict(plan)
    return { failed, text: `${text}\nNo source to mutate.\n` }
  }
  const sources = new Map(plan.sources.map((source) => [source.file, { ...source, lines: linesOf(source) }]))
  const report = mutate([...sources.keys()])
  const sorted = sortMutants(report, sources, entries)
  const baseFiles = unique(sorted.suspects.map(({ file }) => sources.get(file).before))
  const weakened = baseFiles.length > 0 ? newlyUndetected(sorted.suspects, mutateBase(baseFiles), sources) : []
  const { failed, text } = verdict({ ...plan, ...sorted, weakened })
  return { failed, text: `${text}\n${mutationSummary(report)}` }
}

function run(base) {
  const from = mergeBase(base)
  return check({
    plan: mutationPlan(readChanges(from), existsSync),
    entries: parseAccepted(readFileSync('tools/mutation-accepted.json', 'utf8')),
    linesOf: (source) => readLines(from, source),
    mutate: (files) => runStryker('.', files),
    mutateBase: (files) => runStrykerAt(from, files)
  })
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
