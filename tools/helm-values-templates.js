// Finds the names that the slot elements in templates have, for `helm-values-slots.js`.
const fs = require('node:fs')
const { classPropertyValue, firstArguments, matchingStrings, parseFile } = require('./helm-values-source.js')

const SLOT_TAG = /<ocx-(shell-)?slot/
const SLOT_ELEMENT = /^ocx-(shell-)?slot/
const SLOT_COMPONENT = /^Slot(Group)?Component$/
const MAY_USE_SLOTS = /ocx-(shell-)?slot|Slot(Group)?Component/

/** The `name` of every `<tag>` element: `{ text }` if it is static, `{ expression }` if it is bound. */
async function elementNames(template, file, tag) {
  const { BindingType, parseTemplate, tmplAstVisitAll, TmplAstRecursiveVisitor } = await import('@angular/compiler')
  const { nodes, errors } = parseTemplate(template, file)
  if (errors?.length) throw new Error(`${file}: cannot parse the template: ${errors[0].msg}`)
  const names = []
  class ElementVisitor extends TmplAstRecursiveVisitor {
    visitElement(element) {
      if (element.name === tag) names.push(nameOf(element, file, BindingType.Property))
      super.visitElement(element)
    }
  }
  tmplAstVisitAll(new ElementVisitor(), nodes)
  return names
}

function nameOf(element, file, propertyBinding) {
  const text = element.attributes.find(({ name }) => name === 'name')?.value
  const expression = element.inputs.find(({ name, type }) => name === 'name' && type === propertyBinding)?.value.source
  if (text && expression) throw new Error(`${file}: <${element.name}> has two names. Accepted: name="slot" alone`)
  if (text || expression) return { text, expression }
  throw new Error(
    `${file}: <${element.name}> has no name. Accepted: name="slot"; in a text that is no template, leave out the "<"`
  )
}

/** The slot name in `name="slot"`, `[name]="'slot'"`, `[name]="property"` or `name="{{ property }}"`. */
function resolveName({ text, expression }, { file, node }) {
  if (text) return text
  const literal = /^(['"])([^'"]+)\1$/.exec(expression)
  if (literal) return literal[2]
  const property = /^(?:\{\{\s*(\w+)\s*\}\}|(\w+))$/.exec(expression)
  if (property && node) return classPropertyValue(node, property[1] ?? property[2])
  const accepted = 'name="slot" or [name]="\'slot\'", in an inline template also [name]="property"'
  throw new Error(`${file}: cannot determine the slot name \`${expression}\`. Accepted: ${accepted}`)
}

function rejectCreatedSlots(source) {
  const created = [
    ...firstArguments(source, 'createElement').filter((node) => SLOT_ELEMENT.test(node.text)),
    ...firstArguments(source, 'createComponent').filter((node) => SLOT_COMPONENT.test(node.getText()))
  ]
  if (created.length === 0) return
  const call = created[0].parent.getText()
  throw new Error(`${source.fileName}: cannot read the slot \`${call}\` creates. Accepted: a slot in a template`)
}

/** The templates in a file: the file itself, or the strings in a script that contain a slot. */
function templatesIn(file) {
  const content = fs.readFileSync(file, 'utf8')
  if (file.endsWith('.html')) return [{ file, text: content }]
  if (!MAY_USE_SLOTS.test(content)) return []
  const source = parseFile(file)
  rejectCreatedSlots(source)
  return matchingStrings(source, SLOT_TAG).map((node) => ({ file, node, text: node.text }))
}

/** The names of all `<tag>` elements in the templates of `files`. */
async function namesIn(files, tag) {
  const names = []
  for (const template of files.flatMap((file) => templatesIn(file))) {
    const found = await elementNames(template.text, template.file, tag)
    names.push(...found.map((name) => resolveName(name, template)))
  }
  return names
}

module.exports = { elementNames, namesIn }
