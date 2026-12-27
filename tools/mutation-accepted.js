// The mutants a person accepted as not testable, see docs/testing/mutation.md.
const FIELDS = ['file', 'mutator', 'original', 'mutated', 'reason']

const isText = (value) => typeof value === 'string'
const oneLine = (text) => text.trim().replace(/\s+/g, ' ')

/** Throws for a list with an incomplete entry, so a typo cannot accept more than intended. */
function parseAccepted(json) {
  const entries = JSON.parse(json)
  for (const entry of entries) {
    const missing = FIELDS.filter((field) => !isText(entry[field]) || (field !== 'mutated' && !entry[field].trim()))
    if (missing.length > 0) {
      throw new Error(`tools/mutation-accepted.json: ${missing.join(', ')} missing in ${JSON.stringify(entry)}`)
    }
  }
  return entries
}

const matches = (entry, mutant) =>
  entry.file === mutant.file &&
  entry.mutator === mutant.mutatorName &&
  oneLine(entry.original) === mutant.original &&
  oneLine(entry.mutated) === mutant.mutated

/**
 * Takes the accepted mutants out of the undetected ones. An entry accepts one mutant: a second equal one, for example
 * on a copied line, needs its own entry.
 */
function applyAccepted(undetected, entries) {
  const unused = [...entries]
  const accepted = undetected.filter((mutant) => {
    const index = unused.findIndex((entry) => matches(entry, mutant))
    return index >= 0 && unused.splice(index, 1).length > 0
  })
  return { accepted, open: undetected.filter((mutant) => !accepted.includes(mutant)), unused }
}

module.exports = { applyAccepted, oneLine, parseAccepted }
