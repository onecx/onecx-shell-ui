/**
 * Fails when `helm/values.yaml` tells the platform something about the shell that the code does not do. Such a
 * mistake breaks deployed environments only, because nothing reads the file locally.
 *
 * Not compared, because the two need not agree:
 *   - `remoteName`: only used to load remotes of technology WEBCOMPONENTSCRIPT, which this check rejects.
 *   - `routing.path` and the Dockerfile: the chart passes the path to the container as APP_BASE_HREF, which replaces
 *     the Dockerfile's default.
 *
 * Usage: node tools/helm-values.js [directory]   (needs the root's node_modules)
 */
const fs = require('node:fs')
const path = require('node:path')
const { parse } = require('yaml')
const { readExpected, BUILD_CONFIG, FEDERATION_CONFIG } = require('./helm-values-expected.js')

const VALUES = 'helm/values.yaml'
const MICROFRONTEND = 'app.operator.microfrontend'
const SLOTS = 'app.operator.slot'
const EXPOSES = `exposes in ${FEDERATION_CONFIG}`

const show = (value) => (value === undefined || value === null ? 'nothing' : JSON.stringify(value))

const problem = (where, found, { expected, source }) =>
  `${where}: found ${show(found)}, expected ${expected} (${source})`

const compare = (where, found, { value, source }) =>
  found === value ? [] : [problem(where, found, { expected: show(value), source })]

const ENABLED = { value: true, source: 'without it the chart registers nothing' }
const ROUTED = { value: true, source: 'without it the chart creates no route and does not pass the path on' }
const TYPE = { value: 'COMPONENT', source: 'an exposed module calls bootstrapRemoteComponent' }
const NO_OWN_ADDRESS = { source: 'the chart builds the address from routing.path and entrySuffix' }
const TECHNOLOGY = { value: 'WEBCOMPONENTMODULE', source: `library type module in ${BUILD_CONFIG}` }

// like the chart, which falls back to the values under `spec`
const withDefaults = (spec, defaults) => ({
  exposedModule: spec?.exposedModule,
  remoteBaseUrl: spec?.remoteBaseUrl ?? undefined,
  remoteEntry: spec?.remoteEntry ?? undefined,
  shareScope: spec?.shareScope ?? defaults.shareScope,
  tagName: spec?.tagName ?? defaults.tagName,
  technology: spec?.technology ?? defaults.technology,
  type: spec?.type ?? defaults.type
})

function checkModule(where, component, exposed) {
  const tag = exposed.get(component.exposedModule)
  if (tag) return compare(`${where}.tagName`, component.tagName, tag)
  const expected = [...exposed.keys()].map(show).join(' or ')
  return [problem(`${where}.exposedModule`, component.exposedModule, { expected, source: EXPOSES })]
}

function checkComponent(where, component, { shareScope, exposed }) {
  return [
    ...compare(`${where}.shareScope`, component.shareScope, shareScope),
    ...compare(`${where}.technology`, component.technology, TECHNOLOGY),
    ...compare(`${where}.type`, component.type, TYPE),
    ...compare(`${where}.remoteBaseUrl`, component.remoteBaseUrl, NO_OWN_ADDRESS),
    ...compare(`${where}.remoteEntry`, component.remoteEntry, NO_OWN_ADDRESS),
    ...checkModule(where, component, exposed)
  ]
}

function checkMicrofrontend(microfrontend, expected) {
  const defaults = microfrontend?.spec ?? {}
  const components = Object.entries(microfrontend?.specs ?? {}).map(([name, spec]) => [
    `${MICROFRONTEND}.specs.${name}`,
    withDefaults(spec, defaults)
  ])
  const undeclared = [...expected.exposed.keys()].filter(
    (name) => !components.some(([, { exposedModule }]) => exposedModule === name)
  )
  return [
    ...compare(`${MICROFRONTEND}.enabled`, microfrontend?.enabled, ENABLED),
    ...compare(`${MICROFRONTEND}.entrySuffix`, microfrontend?.entrySuffix, expected.manifest),
    ...compare(`${MICROFRONTEND}.spec.shareScope`, defaults.shareScope, expected.shareScope),
    ...components.flatMap(([where, component]) => checkComponent(where, component, expected)),
    ...undeclared.map((name) =>
      problem(`${MICROFRONTEND}.specs`, undefined, {
        expected: `a component with exposedModule ${show(name)}`,
        source: EXPOSES
      })
    )
  ]
}

function checkSlots(slot, { slots, slotMapping }) {
  const targets = Object.values(slotMapping.value).map((name) => [name, slotMapping.source])
  // like the chart, which falls back to the key of the entry
  const declared = Object.entries(slot?.specs ?? {}).map(([key, spec]) => ({ key, name: spec?.name ?? key }))
  const names = declared.map(({ name }) => name)
  const missing = [...new Map([...targets, ...slots])].filter(([name]) => !names.includes(name))
  const repeated = declared.filter(({ key, name }) => key !== name && names.indexOf(name) !== names.lastIndexOf(name))
  const unused = declared.filter(({ name }) => !slots.has(name) && !(name in slotMapping.value))
  const inUse = { expected: 'the name of a slot in use', source: 'no template of the shell or its libraries has it' }
  const unique = { expected: 'a name that no other slot entry has', source: 'each slot is declared once' }
  return [
    ...compare(`${SLOTS}.enabled`, slot?.enabled, ENABLED),
    ...missing.map(([name, user]) =>
      problem(`${SLOTS}.specs`, undefined, { expected: `a slot named ${show(name)}`, source: `used by ${user}` })
    ),
    ...repeated.map(({ key, name }) => problem(`${SLOTS}.specs.${key}`, name, unique)),
    ...unused.map(({ key, name }) => problem(`${SLOTS}.specs.${key}`, name, inUse))
  ]
}

// nginx/locations.conf and the chart put file names directly behind the path
function checkRouting(routing) {
  const enabled = compare('app.routing.enabled', routing?.enabled, ROUTED)
  const found = routing?.path
  if (/^\/(.*\/)?$/.test(found)) return enabled
  const source = 'nginx/locations.conf appends to it'
  return [...enabled, problem('app.routing.path', found, { expected: 'a path that starts and ends with "/"', source })]
}

// Helm merges the values below `<<`. This check does not, so a wrong value in it would go unnoticed.
function rejectMergeKey(key, value) {
  if (key !== '<<') return value
  throw new Error(`${VALUES}: cannot read the merge key \`<<\`. Accepted: every value written out in its place`)
}

// Without these options the parser merges `!!merge <<` and every `<<` of a `%YAML 1.1` file before `rejectMergeKey`.
const KEEP_MERGE_KEYS = { schema: 'core', resolveKnownTags: false }

function readValues(root) {
  try {
    return parse(fs.readFileSync(path.join(root, VALUES), 'utf8'), rejectMergeKey, KEEP_MERGE_KEYS)?.app
  } catch (error) {
    if (error.name !== 'YAMLParseError') throw error
    throw new Error(`${VALUES} is not valid YAML: ${error.message}`)
  }
}

/** The mismatches between the values and the code in `root`. Rejects if the code cannot be read. */
async function findProblems(root) {
  const app = readValues(root)
  const expected = await readExpected(root)
  return [
    ...compare(`${BUILD_CONFIG} shareScope`, expected.shareScope.value, expected.angularScope),
    ...checkRouting(app?.routing),
    ...checkMicrofrontend(app?.operator?.microfrontend, expected),
    ...checkSlots(app?.operator?.slot, expected)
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
    console.error(
      `FAILED: the check could not read what it compares\n- ${error.name === 'Error' ? error.message : error.stack}`
    )
    process.exitCode = 1
  })
}

module.exports = { findProblems }
