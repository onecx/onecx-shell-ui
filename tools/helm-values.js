/**
 * Fails when `helm/values.yaml` tells the platform something about the shell that the code does not do. Such a
 * mistake breaks deployed environments only, because nothing reads the file locally.
 *
 * Not compared, because the two need not agree:
 *   - `remoteName`: only used to load remotes of technology WEBCOMPONENTSCRIPT, the shell's is a module.
 *   - `routing.path`: the chart passes it to the container as APP_BASE_HREF, which replaces the Dockerfile's default.
 *
 * Usage: node tools/helm-values.js [directory]   (needs the root's node_modules)
 */
const fs = require('node:fs')
const path = require('node:path')
const { parse } = require('yaml')
const { readExpected, BUILD_CONFIG, FEDERATION_CONFIG } = require('./helm-values-expected.js')

const VALUES = 'helm/values.yaml'
const MICROFRONTEND = 'app.operator.microfrontend'
const SLOTS = 'app.operator.slot.specs'
const EXPOSES = `exposes in ${FEDERATION_CONFIG}`

const show = (value) => (value === undefined || value === null ? 'nothing' : JSON.stringify(value))

const problem = (where, found, { expected, source }) =>
  `${where}: found ${show(found)}, expected ${expected} (${source})`

const compare = (where, found, { value, source }) =>
  found === value ? [] : [problem(where, found, { expected: show(value), source })]

// like the chart, which falls back to the values under `spec`
const withDefaults = (spec, defaults) => ({
  exposedModule: spec?.exposedModule,
  shareScope: spec?.shareScope ?? defaults.shareScope,
  tagName: spec?.tagName ?? defaults.tagName
})

function checkComponent(where, component, { shareScope, exposed }) {
  const scope = compare(`${where}.shareScope`, component.shareScope, shareScope)
  const tag = exposed.get(component.exposedModule)
  if (!tag) {
    const expected = [...exposed.keys()].map(show).join(' or ')
    return [...scope, problem(`${where}.exposedModule`, component.exposedModule, { expected, source: EXPOSES })]
  }
  return [...scope, ...compare(`${where}.tagName`, component.tagName, tag)]
}

function checkComponents(specs, defaults, expected) {
  const components = Object.entries(specs ?? {})
  if (components.length === 0) {
    return [problem(`${MICROFRONTEND}.specs`, undefined, { expected: 'the exposed modules', source: EXPOSES })]
  }
  return components.flatMap(([name, spec]) =>
    checkComponent(`${MICROFRONTEND}.specs.${name}`, withDefaults(spec, defaults), expected)
  )
}

function checkMicrofrontend(microfrontend, expected) {
  const defaults = microfrontend?.spec ?? {}
  return [
    ...compare(`${MICROFRONTEND}.entrySuffix`, microfrontend?.entrySuffix, expected.manifest),
    ...compare(`${MICROFRONTEND}.spec.shareScope`, defaults.shareScope, expected.shareScope),
    ...checkComponents(microfrontend?.specs, defaults, expected)
  ]
}

function checkSlots(specs, used, old) {
  // like the chart, which falls back to the key of the entry
  const declared = new Map(Object.entries(specs ?? {}).map(([key, spec]) => [spec?.name ?? key, key]))
  const missing = [...used].filter(([name]) => !declared.has(name))
  const unused = [...declared].filter(([name]) => !used.has(name) && !old.includes(name))
  const inUse = {
    expected: 'the name of a slot in use',
    source: 'no template of the shell or its libraries has it'
  }
  return [
    ...missing.map(([name, user]) =>
      problem(SLOTS, undefined, { expected: `a slot named ${show(name)}`, source: `used by ${user}` })
    ),
    ...unused.map(([name, key]) => problem(`${SLOTS}.${key}`, name, inUse))
  ]
}

/** The mismatches between the values and the code in `root`. Rejects if the code cannot be read. */
async function findProblems(root) {
  const operator = parse(fs.readFileSync(path.join(root, VALUES), 'utf8'))?.app?.operator
  const expected = await readExpected(root)
  return [
    ...compare(`${BUILD_CONFIG} shareScope`, expected.shareScope.value, expected.angularScope),
    ...checkMicrofrontend(operator?.microfrontend, expected),
    ...checkSlots(operator?.slot?.specs, expected.slots, expected.oldSlots)
  ]
}

async function main(root) {
  const problems = await findProblems(root)
  if (problems.length === 0) {
    console.log(`PASSED: ${VALUES} matches the code`)
    return
  }
  console.error(`FAILED: ${VALUES} does not match the code\n${problems.map((line) => `- ${line}`).join('\n')}`)
  process.exitCode = 1
}

if (require.main === module) {
  main(path.resolve(process.argv[2] ?? '.')).catch((error) => {
    console.error(`FAILED: the check could not read what it compares\n${error.stack}`)
    process.exitCode = 1
  })
}

module.exports = { findProblems }
