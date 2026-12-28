// Finds the slots that templates render, for `helm-values-expected.js`.
const fs = require('node:fs')
const path = require('node:path')
const {
  classPropertyValue,
  literalValue,
  parseFile,
  stringLiterals,
  variableValue
} = require('./helm-values-source.js')

const GROUP_TEMPLATE = 'src/app/shell/components/slot-group/slot-group.component.html'
const SLOT_MAPPER = 'src/app/shell/utils/slot-names-mapper.ts'
const SLOT_TAG = /<ocx-(shell-)?slot/
const TEST_CODE = /\.(spec|harness|fixtures|fake)\.ts$/

/** The `name` of every `<tag>` element: `{ text }` if it is static, `{ expression }` if it is bound. */
async function elementNames(template, file, tag) {
  const { parseTemplate, tmplAstVisitAll, TmplAstRecursiveVisitor } = await import('@angular/compiler')
  const { nodes, errors } = parseTemplate(template, file)
  if (errors?.length) throw new Error(`${file}: cannot parse the template: ${errors[0].msg}`)
  const names = []
  class ElementVisitor extends TmplAstRecursiveVisitor {
    visitElement(element) {
      if (element.name === tag) names.push(nameOf(element, file))
      super.visitElement(element)
    }
  }
  tmplAstVisitAll(new ElementVisitor(), nodes)
  return names
}

function nameOf(element, file) {
  const text = element.attributes.find(({ name }) => name === 'name')?.value
  const expression = element.inputs.find(({ name }) => name === 'name')?.value.source
  if (!text && !expression) throw new Error(`${file}: <${element.name}> has no name`)
  return { text, expression }
}

/** `name="{{ slotName }}"` and `[name]="slotName"` stand for a property of the class in the same file. */
function resolveName({ text, expression }, file, source) {
  if (text) return text
  const property = /^(?:\{\{\s*(\w+)\s*\}\}|(\w+))$/.exec(expression)
  if (!property || !source) throw new Error(`${file}: cannot determine the slot name \`${expression}\``)
  return classPropertyValue(source, property[1] ?? property[2])
}

/** The templates in a file: the file itself, or the strings in a script that contain a slot. */
function templatesIn(file) {
  if (file.endsWith('.html')) return { templates: [fs.readFileSync(file, 'utf8')] }
  if (!SLOT_TAG.test(fs.readFileSync(file, 'utf8'))) return { templates: [] }
  const source = parseFile(file)
  return { source, templates: stringLiterals(source).filter((text) => SLOT_TAG.test(text)) }
}

async function namesIn(files, tag) {
  const names = []
  for (const file of files) {
    const { source, templates } = templatesIn(file)
    for (const template of templates) {
      names.push(...(await elementNames(template, file, tag)).map((name) => resolveName(name, file, source)))
    }
  }
  return names
}

// A slot group renders one slot per region: `[name]="name() + '.start'"`.
async function groupSuffixes(file) {
  const names = await elementNames(fs.readFileSync(file, 'utf8'), file, 'ocx-slot')
  return names.map(({ expression }) => {
    const suffix = /^name\(\) \+ '([^']+)'$/.exec(expression)?.[1]
    if (!suffix) throw new Error(`${file}: cannot determine the slot name \`${expression}\``)
    return suffix
  })
}

function listFiles(directory, matches) {
  return fs
    .readdirSync(directory, { recursive: true })
    .map((name) => path.join(directory, name))
    .filter((file) => matches(file))
}

/** Slots in the shell's templates, those of its slot groups included. */
async function shellSlots(root) {
  const groupTemplate = path.join(root, GROUP_TEMPLATE)
  const files = listFiles(path.join(root, 'src'), (file) => /\.(html|ts)$/.test(file) && !TEST_CODE.test(file))
  const suffixes = await groupSuffixes(groupTemplate)
  const groups = await namesIn(files, 'ocx-shell-slot-group')
  const slots = await namesIn(
    files.filter((file) => file !== groupTemplate),
    'ocx-slot'
  )
  if (groups.length === 0 || slots.length === 0) throw new Error(`${root}/src: found no slots in the shell's templates`)
  return [...slots, ...groups.flatMap((group) => suffixes.map((suffix) => group + suffix))]
}

/** Slots in the components of the installed `@onecx` libraries the shell depends on. */
async function librarySlots(root) {
  const { dependencies } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const files = Object.keys(dependencies)
    .filter((name) => name.startsWith('@onecx/'))
    .flatMap((name) => listFiles(path.join(root, 'node_modules', name), (file) => file.endsWith('.mjs')))
  return namesIn(files, 'ocx-slot')
}

/** The old slot names the shell still accepts, each with the slot its content moves to. */
function readSlotMapping(root) {
  return literalValue(variableValue(parseFile(path.join(root, SLOT_MAPPER)), 'slotNamesMapping'))
}

/** Every slot the code uses, as a map from its name to where it is used. */
async function usedSlots(root) {
  return new Map([
    ...Object.values(readSlotMapping(root)).map((name) => [name, `slotNamesMapping in ${SLOT_MAPPER}`]),
    ...(await librarySlots(root)).map((name) => [name, 'a component of an installed @onecx library']),
    ...(await shellSlots(root)).map((name) => [name, "the shell's templates in src/"])
  ])
}

module.exports = { readSlotMapping, usedSlots }
