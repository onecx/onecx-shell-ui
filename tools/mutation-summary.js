// Prints a Markdown summary of a Stryker JSON report: the score and the mutants no test noticed.
const { readFileSync } = require('node:fs')

const DETECTED = ['Killed', 'Timeout']
const UNDETECTED = ['Survived', 'NoCoverage']

const describe = ({ file, location, mutatorName, status }) =>
  `- ${status}: ${file}:${location.start.line} ${mutatorName}`

const allMutants = (report) =>
  Object.entries(report.files).flatMap(([file, { mutants }]) => mutants.map((mutant) => ({ ...mutant, file })))

function mutationSummary(report) {
  const mutants = allMutants(report)
  const detected = mutants.filter(({ status }) => DETECTED.includes(status)).length
  const undetected = mutants.filter(({ status }) => UNDETECTED.includes(status))
  const valid = detected + undetected.length
  if (valid === 0) {
    return '## Mutation testing\n\nNo mutants to test.\n'
  }
  const score = `Score: **${((100 * detected) / valid).toFixed(1)} %** (${detected} of ${valid} mutants detected)`
  return `${['## Mutation testing', '', score, '', ...undetected.map(describe)].join('\n')}\n`
}

if (require.main === module) {
  process.stdout.write(mutationSummary(JSON.parse(readFileSync('reports/mutation/mutation.json', 'utf8'))))
}

module.exports = { mutationSummary }
