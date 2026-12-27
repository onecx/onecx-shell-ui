// Prints a Markdown summary of a Stryker JSON report: the score and the mutants no test noticed.
const { readFileSync } = require('node:fs')

const DETECTED = ['Killed', 'Timeout']
const UNDETECTED = ['Survived', 'NoCoverage']

const describe = ({ file, location, mutatorName, status }) =>
  `- ${status}: ${file}:${location.start.line} ${mutatorName}`

const allMutants = (report) =>
  Object.entries(report.files).flatMap(([file, { mutants }]) => mutants.map((mutant) => ({ ...mutant, file })))

const isUndetected = ({ status }) => UNDETECTED.includes(status)
const isStatic = ({ status, statusReason = '' }) => status === 'Ignored' && statusReason.startsWith('Static mutant')

function mutationSummary(report) {
  const mutants = allMutants(report)
  const detected = mutants.filter(({ status }) => DETECTED.includes(status)).length
  const undetected = mutants.filter(isUndetected)
  const valid = detected + undetected.length
  const ignored = mutants.filter(isStatic).length
  const notes = ignored > 0 ? [`Static mutants ignored: ${ignored}. The nightly run tests them.`, ''] : []
  if (valid === 0) {
    return `${['## Mutation testing', '', 'No mutants to test.', ...notes.slice(0, 1)].join('\n')}\n`
  }
  const score = `Score: **${((100 * detected) / valid).toFixed(1)} %** (${detected} of ${valid} mutants detected)`
  return `${['## Mutation testing', '', score, '', ...notes, ...undetected.map(describe)].join('\n')}\n`
}

if (require.main === module) {
  process.stdout.write(mutationSummary(JSON.parse(readFileSync('reports/mutation/mutation.json', 'utf8'))))
}

module.exports = { mutationSummary, allMutants, describe, isStatic, isUndetected }
