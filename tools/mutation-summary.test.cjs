const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mutationSummary } = require('./mutation-summary.js')

const mutant = (status, line) => ({ status, mutatorName: 'StringLiteral', location: { start: { line } } })
const report = (...mutants) => ({ files: { 'src/app/a.ts': { mutants } } })

test('given detected and undetected mutants, when summarised, then the score and the survivors are shown', () => {
  const summary = mutationSummary(report(mutant('Killed', 1), mutant('Survived', 2), mutant('Ignored', 3)))

  assert.match(summary, /Score: \*\*50\.0 %\*\* \(1 of 2 mutants detected\)/)
  assert.match(summary, /- Survived: src\/app\/a\.ts:2 StringLiteral\n$/)
})

test('given no valid mutant, when summarised, then that is said', () => {
  assert.equal(mutationSummary(report()), '## Mutation testing\n\nNo mutants in these files.\n')
})

test('given more survivors than are listed, when summarised, then the rest is counted', () => {
  const survivors = Array.from({ length: 52 }, (_, line) => mutant('Survived', line))

  assert.match(mutationSummary(report(...survivors)), /- and 2 more, see the report artifact\n$/)
})
