// Reads TypeScript and JavaScript files without running them, for `helm-values-expected.js`.
// Everything it cannot read is an error, so the check never passes on a guess.
const fs = require('node:fs')
const ts = require('typescript')

const parseFile = (file) => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)

function findAll(node, matches) {
  const found = matches(node) ? [node] : []
  ts.forEachChild(node, (child) => {
    found.push(...findAll(child, matches))
  })
  return found
}

function findOne(node, matches, description) {
  const found = findAll(node, matches)
  if (found.length !== 1) {
    throw new Error(`${node.fileName}: expected exactly one ${description}, found ${found.length}`)
  }
  return found[0]
}

/** `x as const` and `x satisfies T` stand for `x`. */
function unwrap(node) {
  return ts.isAsExpression(node) || ts.isSatisfiesExpression(node) ? unwrap(node.expression) : node
}

/** The properties of an object literal as a map from name to value node. */
function propertiesOf(wrapped) {
  const node = unwrap(wrapped)
  const file = node.getSourceFile().fileName
  if (!ts.isObjectLiteralExpression(node)) {
    throw new Error(`${file}: cannot read \`${node.getText()}\`. Accepted: an object literal in this place`)
  }
  return new Map(
    node.properties.map((property) => {
      if (ts.isShorthandPropertyAssignment(property)) return [property.name.text, property.name]
      if (ts.isPropertyAssignment(property) && 'text' in property.name)
        return [property.name.text, property.initializer]
      throw new Error(`${file}: cannot read \`${property.getText()}\`. Accepted: \`name: value\` entries only`)
    })
  )
}

/** The value of a string, boolean or object literal. */
function literalValue(wrapped) {
  const node = unwrap(wrapped)
  if (ts.isStringLiteralLike(node)) return node.text
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries([...propertiesOf(node)].map(([name, value]) => [name, literalValue(value)]))
  }
  const file = node.getSourceFile().fileName
  throw new Error(`${file}: cannot read \`${node.getText()}\`. Accepted: the literal value in this place, no constant`)
}

/** The value of a variable declared at the top level of a file. */
function variableValue(source, name) {
  const declarations = source.statements
    .filter(ts.isVariableStatement)
    .flatMap((node) => node.declarationList.declarations)
  const value = declarations.find((declaration) => declaration.name.getText() === name)?.initializer
  if (!value) throw new Error(`${source.fileName}: found no variable ${name}`)
  return value
}

/** The value a file exports as default. Anything that could change it before the export is an error. */
function defaultExport(source) {
  const isPlain = (node) => ts.isImportDeclaration(node) || ts.isVariableStatement(node) || ts.isExportAssignment(node)
  const other = source.statements.find((node) => !isPlain(node))
  if (other) {
    const accepted = 'imports, constants and `export default`'
    throw new Error(
      `${source.fileName}: cannot read \`${other.getText()}\`. Accepted: at the top level only ${accepted}`
    )
  }
  const { expression } = findOne(source, ts.isExportAssignment, '`export default`')
  return ts.isIdentifier(expression) ? variableValue(source, expression.text) : expression
}

const isAssignment = ({ operatorToken }) =>
  operatorToken.kind >= ts.SyntaxKind.FirstAssignment && operatorToken.kind <= ts.SyntaxKind.LastAssignment

/** The values a class gives to a property, `undefined` for one that cannot be read, such as an `@Input()`. */
function writtenValues(owner, name) {
  const declared = findAll(owner, (node) => ts.isPropertyDeclaration(node) && node.name.getText() === name)
  const assigned = findAll(
    owner,
    (node) => ts.isBinaryExpression(node) && isAssignment(node) && node.left.getText() === `this.${name}`
  )
  return [
    ...declared.filter((node) => ts.getDecorators(node)?.length).map(() => undefined),
    ...declared.flatMap(({ initializer }) => initializer ?? []),
    ...assigned.map(({ operatorToken, right }) =>
      operatorToken.kind === ts.SyntaxKind.EqualsToken ? right : undefined
    )
  ].map((value) => value && unwrap(value))
}

/** Whether the metadata of the component that `template` belongs to declares an input `name`, or may do so. */
function mayBeMetadataInput(template, name) {
  const metadata = template.parent.parent
  if (!ts.isObjectLiteralExpression(metadata)) return false
  const property = metadata.properties.find((candidate) => candidate.name?.getText() === 'inputs')
  if (!property) return false
  const inputs = property.initializer && unwrap(property.initializer)
  // compiled code has an object, source code a list, where `'property: alias'` renames an input
  const names =
    inputs?.properties?.map((input) => input.name?.text) ??
    inputs?.elements?.map((input) => (ts.isStringLiteralLike(input) ? input.text.split(':')[0].trim() : undefined))
  return !names || names.includes(undefined) || names.includes(name)
}

/** The string that the class around `template` gives to its property `name`, if it is always the same one. */
function classPropertyValue(template, name) {
  const owner = ts.findAncestor(template, ts.isClassLike)
  const values = owner && !mayBeMetadataInput(template, name) ? writtenValues(owner, name) : []
  const texts = new Set(values.map((value) => (value && ts.isStringLiteralLike(value) ? value.text : undefined)))
  if (texts.size !== 1 || texts.has(undefined)) {
    throw new Error(
      `${template.getSourceFile().fileName}: cannot determine the value of the property ${name}. ` +
        'Accepted: a property of the same class that is no input and is only set to one string literal'
    )
  }
  return [...texts][0]
}

const calls = (name) => (node) => ts.isCallExpression(node) && node.expression.getText() === name
const constructs = (name) => (node) => ts.isNewExpression(node) && node.expression.getText() === name
const isDynamicImport = (node) => ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword

const isInMetadataCopy = (node) =>
  Boolean(ts.findAncestor(node, (parent) => ts.isPropertyAssignment(parent) && parent.name.getText() === 'decorators'))

/** The string literals that match `pattern`. A string put together from parts that match is an error. */
function matchingStrings(source, pattern) {
  const joined = findAll(source, ts.isTemplateExpression).find((node) =>
    pattern.test([node.head, ...node.templateSpans.map(({ literal }) => literal)].map(({ text }) => text).join(''))
  )
  const literals = findAll(source, (node) => ts.isStringLiteralLike(node) && pattern.test(node.text))
  const part = joined ?? literals.find(({ parent }) => ts.isBinaryExpression(parent))
  if (part) {
    const accepted = 'one string without `${}` and `+`'
    throw new Error(`${source.fileName}: cannot read the template \`${part.getText()}\`. Accepted: ${accepted}`)
  }
  // compiled libraries repeat each template in the metadata of its decorator
  return literals.filter((node) => !isInMetadataCopy(node))
}

/** The first arguments of the calls of a function or method `name`. */
const firstArguments = (source, name) =>
  findAll(source, ts.isCallExpression)
    .filter(({ expression }) => (expression.name ?? expression).getText() === name)
    .flatMap((call) => call.arguments[0] ?? [])

const defaultImport = (source, name) =>
  findOne(source, (node) => ts.isImportDeclaration(node) && node.importClause?.name?.text === name, `import of ${name}`)
    .moduleSpecifier.text

module.exports = {
  calls,
  classPropertyValue,
  constructs,
  defaultExport,
  defaultImport,
  findOne,
  firstArguments,
  isDynamicImport,
  literalValue,
  matchingStrings,
  parseFile,
  propertiesOf,
  variableValue
}
